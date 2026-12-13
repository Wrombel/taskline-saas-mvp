import { Router } from "express";
import type { RequestHandler } from "express";
import type { Redis } from "ioredis";
import type { Agenda } from "agenda";
import type { Db, MongoClient } from "mongodb";
import { generateId, makeRunTransaction } from "#infrastructure";
import { createUserRepository } from "../identity/_repo/mongo-user-repository.js";
import type { UserDb } from "../identity/_persistence/user.db.js";
import { createTenantFactory } from "./_domain/tenant/tenant.js";
import { createMembershipFactory } from "./_domain/membership/membership.js";
import { OWNED_TENANT_LIMITS } from "./_domain/tenant/tenant-limits.js";
import { makeEnsureTenantIndexes } from "./_infra/mongo/tenant-indexes.js";
import { createTenantStore } from "./_infra/redis/createTenantStore.js";
import { createMembershipStore } from "./_infra/redis/createMembershipStore.js";
import { createTenantRepository } from "./_repo/mongo-tenant-repository.js";
import { createMembershipRepository } from "./_repo/mongo-membership-repository.js";
import { createTenantMembershipQueryRepository } from "./_repo/mongo-tenantMembershipQuery-repository.js";
import { createAddTenantHandler } from "./addTenant/handler.js";
import type { AddTenantHandler } from "./addTenant/handler.js";
import { createAddTenantController } from "./addTenant/controller.js";
import { createAddInvitationHandler } from "./addInvitation/handler.js";
import { createAddInvitationController } from "./addInvitation/controller.js";
import { createGetUserMembershipsHandler } from "./getMemberships/handler.js";
import { createGetUserMembershipsController } from "./getMemberships/controller.js";
import { createTenantContextUseCase } from "./authorization/tenantContextUseCase.js";
import { createFreshTenantContextUseCase } from "./authorization/freshTenantContextUseCase.js";
import { createAuthorizationUseCase } from "./authorization/authorizationUseCase.js";
import { createTenantGuard } from "../../http/guards/tenant.guard.js";
import { createUserStateGuard } from "../../http/guards/userState.guard.js";
import type { TenantDb } from "./_persistence/tenant.db.js";
import type { MembershipDb } from "./_persistence/membership.db.js";
import { Action } from "@project/shared";
import { createGetTenantActionsHandler } from "./getTenantActions/handler.js";
import { createGetTenantActionsController } from "./getTenantActions/controller.js";

type Dependencies = {
  mongoClient: MongoClient;
  redisClient: Redis;
  authGuard: RequestHandler;
  agenda: Agenda;
};

export type TenantModule = {
  router: Router;
  initDatabase: () => Promise<void>;
  userStateGuard: (action: Action) => RequestHandler;
  tenantGuard: (action: Action) => RequestHandler;
  freshTenantGuard: (action: Action) => RequestHandler;
};

export const createTenantModule = ({ mongoClient, redisClient, authGuard, agenda }: Dependencies): TenantModule => {
  const router = Router();
  router.use(authGuard);
  const db: Db = mongoClient.db();
  const tenantsCollection = db.collection<TenantDb>("tenants");
  const membershipsCollection = db.collection<MembershipDb>("memberships");
  const usersCollection = db.collection<UserDb>("users");
  const initDatabase = makeEnsureTenantIndexes(tenantsCollection, membershipsCollection);
  const runTransaction = makeRunTransaction(mongoClient);
  const userRepository = createUserRepository({ usersCollection });
  const tenantRepository = createTenantRepository({ tenantsCollection });
  const membershipRepository = createMembershipRepository({ membershipsCollection });
  const tenantMembershipQueryRepository = createTenantMembershipQueryRepository({
    membershipsCollection,
    tenantsCollection,
  });
  const tenantStore = createTenantStore(redisClient);
  const membershipStore = createMembershipStore(redisClient);
  const getTenantContext = createTenantContextUseCase({
    tenantStore,
    membershipStore,
    tenantRepository,
    membershipRepository,
  });
  const authorize = createAuthorizationUseCase();
  const userStateGuard = createUserStateGuard;
  const tenantGuard = (action: Action) => createTenantGuard({ getTenantContext, authorize }, action);
  const getFreshTenantContext = createFreshTenantContextUseCase(tenantMembershipQueryRepository);
  const freshTenantGuard = (action: Action) =>
    createTenantGuard({ getTenantContext: getFreshTenantContext, authorize }, action);
  const tenantFactory = createTenantFactory(generateId.tenant);
  const membershipFactory = createMembershipFactory(generateId.Membership);

  const addTenantHandler = createAddTenantHandler({
    existsBySlug: tenantRepository.existsBySlug,
    reserveOwnedTenantSlot: userRepository.reserveOwnedTenantSlot,
    createTenant: tenantRepository.createTenant,
    createMembership: membershipRepository.createMembership,
    setTenantCache: tenantStore.set,
    setMembershipCache: membershipStore.set,
    prepareTenant: tenantFactory.prepareTenant,
    prepareMembership: membershipFactory.prepareMembership,
    runTransaction,
    tenantLimit: OWNED_TENANT_LIMITS,
  });
  const addTenantController = createAddTenantController({ addTenantHandler });
  const addInvitationHandler = createAddInvitationHandler({
    findByEmail: userRepository.findByEmail,
    countTenantMembers: membershipRepository.countTenantMembers,
    createMembership: membershipRepository.createMembership,
    prepareMembership: membershipFactory.prepareMembership,
    agenda,
  });
  const addInvitationController = createAddInvitationController({ addInvitationHandler });
  const getUserMembershipsHandler = createGetUserMembershipsHandler({
    findByUserId: tenantMembershipQueryRepository.findByUserId,
  });
  const getUserMembershipsController = createGetUserMembershipsController({ getUserMembershipsHandler });
  const getTenantActionsHandler = createGetTenantActionsHandler();
  const getTenantActionsController = createGetTenantActionsController({ getTenantActionsHandler });

  router.post("/", addTenantController);
  router.post("/:slug/invitations", tenantGuard(Action.InvitationCreate), addInvitationController);
  router.get("/memberships", getUserMembershipsController);
  router.get("/:slug/me", tenantGuard(Action.TenantRead), getTenantActionsController);

  return { router, initDatabase, userStateGuard, tenantGuard, freshTenantGuard };
};
