import { zodResolver } from "@hookform/resolvers/zod";
import { CreateTenantRequestSchema } from "@project/shared";
import { isAxiosError } from "axios";
import { useSnackbar } from "notistack";
import { useForm } from "react-hook-form";
import { Box, Button, Paper, Stack, Typography } from "@mui/material";

import type { CreateTenantRequest } from "@project/shared";
import { FormTextField } from "@/shared/ui/forms/FormTextField";
import { useCreateTenant } from "./useCreateTenant";

type CreateTenantFormInput = typeof CreateTenantRequestSchema["_input"];

export function CreateTenantForm() {
  const { enqueueSnackbar } = useSnackbar();
  const { mutate, isPending } = useCreateTenant();
  const { control, handleSubmit, reset, setError } = useForm<CreateTenantFormInput, unknown, CreateTenantRequest>({
    resolver: zodResolver(CreateTenantRequestSchema),
    defaultValues: { slug: "", name: "" },
  });

  const onSubmit = handleSubmit((values) => {
    mutate(values, {
      onSuccess: () => {
        reset();
        enqueueSnackbar("Tenant został dodany.", { variant: "success" });
      },
      onError: (error) => {
        if (isAxiosError(error) && error.response?.status === 409) {
          setError("slug", { message: "Ten slug jest już zajęty." });
          return;
        }
        if (isAxiosError(error) && error.response?.status === 403) {
          enqueueSnackbar("Osiągnięto limit tenantów.", { variant: "error" });
          return;
        }
        enqueueSnackbar("Nie udało się dodać tenanta. Spróbuj ponownie.", { variant: "error" });
      },
    });
  });

  return (
    <Paper sx={{ width: "100%", maxWidth: 480, p: 3 }}>
      <Typography variant="h5" component="h1" gutterBottom>
        Dodaj tenant
      </Typography>
      <Box component="form" onSubmit={onSubmit} noValidate>
        <Stack spacing={2}>
          <FormTextField control={control} name="name" label="Nazwa" autoComplete="organization" />
          <FormTextField control={control} name="slug" label="Slug" autoComplete="off" />
          <Button type="submit" variant="contained" loading={isPending}>
            Dodaj
          </Button>
        </Stack>
      </Box>
    </Paper>
  );
}
