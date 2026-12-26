import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { DateField, DateTimeField } from "@/components/ui/date-field";

it("muestra la fecha en español y devuelve YYYY-MM-DD al elegir un día", async () => {
  const onChange = vi.fn();
  render(<DateField label="Vence" value="2026-12-28" onChange={onChange} />);

  fireEvent.click(screen.getByRole("button", { name: /^Vence: 28 dic\.? 2026$/ }));
  expect(await screen.findByText(/^Diciembre de 2026$/)).toBeInTheDocument();
  const day = (n: number) =>
    screen.getByRole("button", { name: new RegExp(`${n} de diciembre`) });
  await waitFor(() => expect(day(28)).toHaveFocus());
  fireEvent.keyDown(day(28), { key: "ArrowRight" });
  expect(day(29)).toHaveFocus();
  fireEvent.click(day(31));
  expect(onChange).toHaveBeenCalledWith("2026-12-31");
});

it("conserva la hora al cambiar el día y la quita con la fecha", async () => {
  const onChange = vi.fn();
  render(
    <DateTimeField label="Aviso" value="2026-12-28T15:30" onChange={onChange} />
  );
  const open = () =>
    fireEvent.click(screen.getByRole("button", { name: /^Aviso: 28/ }));

  open();
  fireEvent.click(await screen.findByRole("button", { name: /31 de diciembre/ }));
  expect(onChange).toHaveBeenLastCalledWith("2026-12-31T15:30");
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Quitar" }));
  expect(onChange).toHaveBeenLastCalledWith("");
});
