import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const { createApiKey } = vi.hoisted(() => ({ createApiKey: vi.fn() }));
vi.mock("@/features/api-keys/actions", () => ({
  createApiKey,
  revokeApiKey: vi.fn(),
}));

import { ApiKeysSettings } from "@/features/api-keys/components/api-keys-settings";

beforeEach(() => {
  createApiKey.mockReset();
  createApiKey.mockResolvedValue({
    success: true,
    data: { key: "dtb_secreta" },
  });
});

function openDialog() {
  render(<ApiKeysSettings keys={[]} />);
  fireEvent.change(screen.getByLabelText("Nombre de la clave"), {
    target: { value: "Portátil" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Elige tu IA" }));
}

it("no crea la clave hasta elegir la IA", async () => {
  openDialog();
  await screen.findByRole("button", { name: "Codex" });
  expect(createApiKey).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(createApiKey).not.toHaveBeenCalled();
});

it.each([
  ["Claude", "claude mcp add", "mcp_servers"],
  ["Codex", "mcp_servers", "claude mcp add"],
  ["Otro", "mcpServers", "claude mcp add"],
])("con %s muestra solo su configuración", async (name, shown, hidden) => {
  openDialog();
  fireEvent.click(await screen.findByRole("button", { name }));
  await screen.findByText("dtb_secreta");
  expect(document.body.textContent).toContain(shown);
  expect(document.body.textContent).not.toContain(hidden);
});

it("la clave solo desaparece con el botón, y ya no vuelve", async () => {
  openDialog();
  fireEvent.click(await screen.findByRole("button", { name: "Claude" }));
  await screen.findByText("dtb_secreta");
  expect(screen.getByRole("alert").textContent).toContain(
    "no podrás volver a ver la clave"
  );

  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  expect(screen.getByText("dtb_secreta")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Ya la copié, cerrar" }));
  expect(document.body.textContent).not.toContain("dtb_secreta");
});
