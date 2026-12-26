import { redirect } from "next/navigation";
import { describe, expect, it } from "vitest";

import { attempt } from "@/lib/attempt";

describe("attempt", () => {
  it("convierte un corte de red en un resultado fallido", async () => {
    const result = await attempt(
      Promise.reject(new TypeError("Failed to fetch"))
    );
    expect(result).toMatchObject({ success: false });
  });

  it("deja pasar las redirecciones", async () => {
    await expect(attempt((async () => redirect("/login"))())).rejects.toThrow(
      "NEXT_REDIRECT"
    );
  });
});
