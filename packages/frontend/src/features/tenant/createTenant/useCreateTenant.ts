import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CreateTenantRequest } from "@project/shared";

import { api } from "@/shared/api/api";
import { userMembershipsQueryKey } from "../api/useUserMemberships";

export function useCreateTenant() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateTenantRequest) => api.post("/tenant", data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: userMembershipsQueryKey }),
  });
}
