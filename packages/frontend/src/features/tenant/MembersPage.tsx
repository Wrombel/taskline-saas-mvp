import { zodResolver } from "@hookform/resolvers/zod";
import { AddInvitationRequestSchema } from "@project/shared";
import type { AddInvitationRequest } from "@project/shared";
import { isAxiosError } from "axios";
import { useSnackbar } from "notistack";
import { useForm } from "react-hook-form";
import { Box, Button, Paper, Stack, Typography } from "@mui/material";
import { useParams } from "react-router";
import { FormTextField } from "@/shared/ui/forms/FormTextField";
import { useAddInvitation } from "./api/useAddInvitation";

export function MembersPage() {
  const { slug } = useParams();
  const { enqueueSnackbar } = useSnackbar();
  const { mutate, isPending } = useAddInvitation(slug);
  const { control, handleSubmit, reset } = useForm<typeof AddInvitationRequestSchema["_input"], unknown, AddInvitationRequest>({
    resolver: zodResolver(AddInvitationRequestSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = handleSubmit((values) => {
    mutate(values, {
      onSuccess: () => {
        reset();
        enqueueSnackbar("Invitation sent.", { variant: "success" });
      },
      onError: (error) => {
        if (isAxiosError(error) && error.response?.status === 404) {
          enqueueSnackbar("No user was found with that email.", { variant: "error" });
          return;
        }
        if (isAxiosError(error) && error.response?.status === 403) {
          enqueueSnackbar("The member limit for this plan has been reached.", { variant: "error" });
          return;
        }
        if (isAxiosError(error) && error.response?.status === 409) {
          enqueueSnackbar("This user is already a member or has a pending invitation.", { variant: "error" });
          return;
        }
        enqueueSnackbar("Could not send the invitation. Please try again.", { variant: "error" });
      },
    });
  });

  return (
    <Stack spacing={2} sx={{ p: 3 }}>
      <Typography variant="h4">Members</Typography>
      <Paper sx={{ width: "100%", maxWidth: 480, p: 3 }}>
        <Typography variant="h6" component="h2" gutterBottom>
          Invite a member
        </Typography>
        <Box component="form" onSubmit={onSubmit} noValidate>
          <Stack spacing={2}>
            <FormTextField control={control} name="email" label="Email" autoComplete="email" />
            <Button type="submit" variant="contained" loading={isPending} disabled={!slug}>
              Send invitation
            </Button>
          </Stack>
        </Box>
      </Paper>
    </Stack>
  );
}
