import { Box, Stack } from "@mui/material";
import { CreateTenantForm } from "./createTenant/CreateTenantForm";
import { MembershipList } from "./MembershipList";

export const HomePage = () => {
  return (
    <Box sx={{ display: "flex", justifyContent: "center", p: 3 }}>
      <Stack spacing={4} sx={{ width: "100%", alignItems: "center" }}>
        <CreateTenantForm />
        <MembershipList />
      </Stack>
    </Box>
  );
};
