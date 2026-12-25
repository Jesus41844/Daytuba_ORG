import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

const searchTasks = vi.fn();
let pathname = "/dashboard";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => pathname,
}));
vi.mock("@/features/tasks/queries", () => ({ searchTasks }));

const { SidebarSearch } = await import("@/components/layout/sidebar-search");

const task = (title: string) => ({ id: title, title, status: "pending" });
const type = (value: string) =>
  fireEvent.change(screen.getByRole("searchbox"), { target: { value } });
const wait = () => act(() => vi.advanceTimersByTimeAsync(250));

function deferred() {
  let resolve!: (value: unknown) => void;
  const promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
}

describe("SidebarSearch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    searchTasks.mockReset();
    pathname = "/dashboard";
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("muestra resultados al pegar una palabra de una vez", async () => {
    searchTasks.mockResolvedValue([task("Informe final")]);
    render(<SidebarSearch />);
    type("informe");
    await wait();
    expect(screen.getByText("Informe final")).toBeInTheDocument();
  });

  it("una respuesta vieja no pisa a la nueva ni apaga 'Buscando'", async () => {
    const old = deferred();
    const recent = deferred();
    searchTasks.mockReturnValueOnce(old.promise).mockReturnValueOnce(recent.promise);
    render(<SidebarSearch />);
    type("a");
    await wait();
    type("ab");
    await wait();

    await act(async () => old.resolve([task("Vieja")]));
    expect(screen.getByText("Buscando…")).toBeInTheDocument();

    await act(async () => recent.resolve([task("Nueva")]));
    expect(screen.getByText("Nueva")).toBeInTheDocument();
    expect(screen.queryByText("Vieja")).not.toBeInTheDocument();
  });

  it("descarta la respuesta pendiente al vaciar el campo o cambiar de ruta", async () => {
    for (const reset of ["vaciar", "ruta"]) {
      const pending = deferred();
      searchTasks.mockReturnValueOnce(pending.promise).mockReturnValue(new Promise(() => {}));
      const view = render(<SidebarSearch />);
      type("a");
      await wait();
      if (reset === "vaciar") {
        type("");
      } else {
        pathname = "/dashboard/tasks";
        view.rerender(<SidebarSearch />);
      }
      await act(async () => pending.resolve([task("Vieja")]));
      type("b");
      expect(screen.queryByText("Vieja")).not.toBeInTheDocument();
      await wait();
      expect(screen.queryByText("Vieja")).not.toBeInTheDocument();
      cleanup();
    }
  });
});
