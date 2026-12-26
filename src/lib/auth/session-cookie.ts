export const SESSION_COOKIE_NAME = "__session";

/** La sesión caduca tras 7 días sin usar la app. */
export const SESSION_DURATION_MS = 60 * 60 * 24 * 7 * 1000;

/** Con un token vacío, borra la cookie. */
export function sessionCookie(token: string) {
  return {
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: token ? SESSION_DURATION_MS / 1000 : 0,
  };
}
