import { render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PushProvider } from "@/components/providers/push-provider";
import { forgetDevice } from "@/lib/push-client";

// La cola sin conexión importa las acciones, que piden base de datos.
vi.mock("@/features/tasks/actions", () => ({ updateTaskStatus: vi.fn() }));

const requestPermission = vi.fn();
const fetchMock = vi.fn(async () => ({ ok: true }));

function stubBrowser(permission: NotificationPermission) {
  const subscription = {
    endpoint: "https://push.example/abc",
    toJSON: () => ({
      endpoint: "https://push.example/abc",
      keys: { p256dh: "clave", auth: "secreto" },
    }),
    unsubscribe: vi.fn(async () => true),
  };
  const registration = {
    pushManager: { getSubscription: async () => subscription },
  };
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "clave-publica");
  vi.stubGlobal("Notification", { permission, requestPermission });
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("caches", { keys: async () => [], delete: vi.fn() });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: {
      register: async () => registration,
      ready: Promise.resolve(registration),
      getRegistration: async () => registration,
    },
  });
  return subscription;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  Reflect.deleteProperty(navigator, "serviceWorker");
});

describe("PushProvider", () => {
  it("no pide permiso ni se suscribe sin permiso previo", async () => {
    stubBrowser("default");
    render(<PushProvider />);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(requestPermission).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("con permiso concedido registra la suscripción en cada montaje", async () => {
    stubBrowser("granted");
    render(<PushProvider />).unmount();
    render(<PushProvider />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(requestPermission).not.toHaveBeenCalled();
  });
});

describe("forgetDevice", () => {
  it("se da de baja en el navegador y no espera a un servidor colgado", async () => {
    const subscription = stubBrowser("granted");
    fetchMock.mockImplementationOnce(() => new Promise(() => {}));
    await forgetDevice(20);
    expect(subscription.unsubscribe).toHaveBeenCalled();
  });
});
