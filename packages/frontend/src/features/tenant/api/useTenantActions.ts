import { useQuery } from "@tanstack/react-query";
import { GetTenantActionsSchema } from "@project/shared";
import { api } from "@/shared/api/api";

export function useTenantActions(slug: string | undefined) {
  return useQuery({
    queryKey: ["tenant", slug, "me"],
    enabled: Boolean(slug),
    queryFn: async () => {
      const response = await api.get(`/tenant/${encodeURIComponent(slug!)}/me`);
      return GetTenantActionsSchema.parse(response.data);
    },
  });
}
