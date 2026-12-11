import { useMutation } from "@tanstack/react-query";
import type { AddInvitationRequest } from "@project/shared";
import { api } from "@/shared/api/api";

export function useAddInvitation(slug: string | undefined) {
  return useMutation({
    mutationFn: (data: AddInvitationRequest) =>
      api.post(`/tenant/${encodeURIComponent(slug!)}/invitations`, data),
  });
}
