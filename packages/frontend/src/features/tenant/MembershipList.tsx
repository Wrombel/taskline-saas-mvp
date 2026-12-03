import { Alert, Button, Card, CardContent, Chip, CircularProgress, Stack, Typography } from "@mui/material";
import { Link as RouterLink } from "react-router";

import { useUserMemberships } from "./api/useUserMemberships";

const formatInvitationExpiry = (date: Date) =>
  new Intl.DateTimeFormat("pl-PL", { dateStyle: "medium" }).format(new Date(date));

export function MembershipList() {
  const { data: memberships, isPending, isError } = useUserMemberships();

  if (isPending) return <CircularProgress aria-label="Ładowanie członkostw" />;
  if (isError) return <Alert severity="error">Nie udało się pobrać listy organizacji.</Alert>;
  if (!memberships.length) {
    return <Typography color="text.secondary">Nie należysz jeszcze do żadnej organizacji.</Typography>;
  }

  return (
    <Stack spacing={1.5} sx={{ width: "100%", maxWidth: 480 }}>
      <Typography variant="h5" component="h2">
        Twoje organizacje
      </Typography>
      {memberships.map((membership) => {
        const isInvitation = membership.membershipStatus === "Invited";

        return (
          <Card key={membership.membershipId} variant="outlined">
            <CardContent>
              <Stack spacing={1}>
                <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", gap: 1 }}>
                  <Typography variant="h6" component="h3">
                    {membership.tenantName}
                  </Typography>
                  <Chip
                    size="small"
                    color={isInvitation ? "warning" : "primary"}
                    label={isInvitation ? "Zaproszenie" : membership.membershipStatus}
                  />
                </Stack>
                <Typography color="text.secondary">/{membership.tenantSlug}</Typography>
                <Typography variant="body2">Rola: {membership.tenantRole}</Typography>
                {isInvitation && membership.invitationExpiresAt && (
                  <Typography variant="body2" color="text.secondary">
                    Zaproszenie ważne do {formatInvitationExpiry(membership.invitationExpiresAt)}
                  </Typography>
                )}
                {!isInvitation && (
                  <Button
                    component={RouterLink}
                    to={`/tenant/${encodeURIComponent(membership.tenantSlug)}`}
                    variant="contained"
                    size="small"
                    sx={{ alignSelf: "flex-start" }}
                  >
                    Wejdź
                  </Button>
                )}
              </Stack>
            </CardContent>
          </Card>
        );
      })}
    </Stack>
  );
}
