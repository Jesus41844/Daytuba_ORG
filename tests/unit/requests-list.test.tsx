import { describe, expect, it, vi } from "vitest";

import { describeChange } from "@/features/collaboration/components/requests-list";

vi.mock("@/features/collaboration/actions", () => ({}));
vi.mock("@/features/collaboration/queries", () => ({}));

describe("describeChange", () => {
  const base = { targetName: "Beto", role: null, name: null };

  it("redacta cada tipo de solicitud", () => {
    expect(describeChange({ ...base, action: "invite", role: "member" })).toBe(
      "invitar a Beto como Miembro"
    );
    expect(describeChange({ ...base, action: "member_role", role: "viewer" })).toBe(
      "cambiar a Beto a Lector"
    );
    expect(describeChange({ ...base, action: "member_remove" })).toBe(
      "quitar a Beto"
    );
    expect(describeChange({ ...base, action: "project_update", name: "X" })).toBe(
      'cambiar el proyecto a "X"'
    );
    expect(describeChange({ ...base, action: "project_delete" })).toBe(
      "eliminar el proyecto"
    );
  });
});
