import type { ProjectRole } from "@/types";

// Aparte del diálogo de compartir para no arrastrarlo a quien solo quiere el texto.
export const ROLE_LABELS: Record<ProjectRole, string> = {
  owner: "Owner",
  co_owner: "Co-owner",
  member: "Miembro",
  viewer: "Lector",
};
