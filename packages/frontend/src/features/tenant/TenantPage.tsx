import { Alert, Box, Chip, CircularProgress, Stack, Typography } from "@mui/material";
import { useParams } from "react-router";
import { useTenantActions } from "./api/useTenantActions";

export function TenantPage() {
  const { slug } = useParams();
  const { data, isPending, isError } = useTenantActions(slug);

  if (isPending)
    return (
      <Box sx={{ display: "flex", justifyContent: "center", p: 4 }}>
        <CircularProgress />
      </Box>
    );
  if (isError) return <Alert severity="error">Nie udało się pobrać danych tenanta.</Alert>;
  if (!data) return null;

  return (
    <Stack spacing={2} sx={{ p: 3 }}>
      <Typography variant="h4">{data.tenant.name}</Typography>
      <Typography>Stan: {data.tenant.state}</Typography>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
        {data.actions.map((action) => (
          <Chip key={action} label={action} />
        ))}
      </Stack>
    </Stack>
  );
}
