import { errAsync, okAsync, ResultAsync } from "neverthrow";
import { PLAN_LIMITS, TENANT_ROLE } from "@project/shared";
import type { AddInvitationRequest, Membership, UserId } from "@project/shared";
import type { TenantAuthzContext } from "../authorization/tenantAuthzContext.js";
import { createDatabaseError } from "#infrastructure";
import type { DatabaseError, MappingError } from "#infrastructure";
import type { UserRepository } from "../../identity/_repo/user-repository.js";
import type { MembershipFactory } from "../_domain/membership/membership.js";
import type { MembershipRepository } from "../_repo/membership-repository.js";
import type { Agenda } from "agenda";
import { AGENDA_JOB_NAME } from "#infrastructure";
import { createUserNotFoundError } from "../_domain/user/user.errors.js";
import type { MembershipAlreadyExistsError } from "../_domain/membership/membership.errors.js";

type Dependencies = {
  findByEmail: UserRepository["findByEmail"];
  countTenantMembers: MembershipRepository["countTenantMembers"];
  createMembership: MembershipRepository["createMembership"];
  prepareMembership: MembershipFactory["prepareMembership"];
  agenda: Agenda;
};

export type AddInvitationError =
  | DatabaseError
  | MappingError
  | DatabaseError
  | MembershipAlreadyExistsError
  | ReturnType<typeof createUserNotFoundError>
  | {
      readonly _tag: "TenantMemberLimitReachedError";
      readonly limit: number;
      readonly message: string;
    };
export type AddInvitationHandler = (
  tenant: TenantAuthzContext,
  inviterId: UserId,
  request: AddInvitationRequest,
) => ResultAsync<void, AddInvitationError>;

export const createAddInvitationHandler =
  ({
    findByEmail,
    countTenantMembers,
    createMembership,
    prepareMembership,
    agenda,
  }: Dependencies): AddInvitationHandler =>
  (tenant, inviterId, request) =>
    findByEmail(request.email).andThen((user) => {
      if (!user) return errAsync(createUserNotFoundError(request.email));
      const limit = PLAN_LIMITS[tenant.plan].MAX_USERS;
      return countTenantMembers(tenant.tenantId).andThen((count) => {
        if (count >= limit)
          return errAsync({
            _tag: "TenantMemberLimitReachedError" as const,
            limit,
            message: `Tenant member limit (${limit}) has been reached.`,
          });
        const prepared = prepareMembership({
          userId: user.id,
          tenantId: tenant.tenantId,
          tenantRole: TENANT_ROLE.MEMBER,
          teamAccesses: [],
          invitedBy: inviterId,
        });
        const membership: Membership = { ...prepared, expiresAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000) };
        return createMembership(membership).andThen(() =>
          ResultAsync.fromPromise(
            agenda.schedule(membership.expiresAt!, AGENDA_JOB_NAME.INVITATION_TTL_REACHED, {
              membershipId: membership.id,
            }),
            createDatabaseError,
          ).map(() => undefined),
        );
      });
    });
