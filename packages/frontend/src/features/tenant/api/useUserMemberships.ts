import { useQuery } from "@tanstack/react-query";
import type { GetUserMemberships } from "@project/shared";

import { api } from "@/shared/api/api";

export const userMembershipsQueryKey = ["tenant", "memberships"] as const;

export function useUserMemberships() {
  return useQuery({
    queryKey: userMembershipsQueryKey,
    queryFn: async () => {
      const response = await api.get<GetUserMemberships>("/tenant/memberships");
      return response.data;
    },
  });
}
