import { Box, List, ListItemButton, ListItemText, Paper, Stack, Typography } from "@mui/material";
import { NavLink, Outlet, useParams } from "react-router";

export function TenantLayout() {
  const { slug } = useParams();
  const basePath = `/tenant/${encodeURIComponent(slug ?? "")}`;

  return (
    <Stack direction="row" sx={{ minHeight: "calc(100vh - 64px)" }}>
      <Paper square variant="outlined" sx={{ width: 240, flexShrink: 0, borderTop: 0, borderBottom: 0, p: 2 }}>
        <Typography variant="overline" color="text.secondary" sx={{ px: 2 }}>
          Workspace
        </Typography>
        <List>
          <ListItemButton component={NavLink} to={basePath} end sx={{ borderRadius: 1, "&[aria-current=page]": { bgcolor: "action.selected", color: "primary.main" } }}>
            <ListItemText primary="Overview" />
          </ListItemButton>
          <ListItemButton component={NavLink} to={`${basePath}/members`} sx={{ borderRadius: 1, "&[aria-current=page]": { bgcolor: "action.selected", color: "primary.main" } }}>
            <ListItemText primary="Members" />
          </ListItemButton>
        </List>
      </Paper>
      <Box component="main" sx={{ flex: 1, minWidth: 0 }}>
        <Outlet />
      </Box>
    </Stack>
  );
}
