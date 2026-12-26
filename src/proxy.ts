import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { SESSION_COOKIE_NAME, sessionCookie } from "@/lib/auth/session-cookie";

const AUTH_PATHS = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/api/auth",
];
const PUBLIC_ASSETS = ["/manifest.webmanifest", "/sw.js", "/offline.html"];

function matchesPath(pathname: string, paths: string[]): boolean {
  return paths.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;

  const isAuthPath = matchesPath(pathname, AUTH_PATHS);
  const isPublicAsset = PUBLIC_ASSETS.includes(pathname);

  // Las server actions comprueban la sesión ellas mismas: redirigirlas haría
  // que el formulario viera un corte de red en vez de "Debes iniciar sesión".
  const isAction = request.headers.has("next-action");

  if (!token && !isAuthPath && !isPublicAsset && !isAction) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname + search);
    return NextResponse.redirect(loginUrl);
  }

  // /reset-password se abre desde un correo: redirigir perdería el token.
  if (token && isAuthPath && pathname !== "/reset-password") {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  const response = NextResponse.next();
  // Cada visita alarga la cookie. Las actions no: cerrar sesión es una, y
  // aquí se volvería a poner la cookie que ella borra.
  if (token && !isAction) {
    response.cookies.set(sessionCookie(token));
  }
  return response;
}

export const config = {
  matcher: [
    // `api/cron` queda fuera: esas rutas se autentican con el header
    // Authorization (CRON_SECRET), no con cookie de sesión. Si el proxy las
    // ve, las redirige a /login con un 307 y el handler nunca corre — que es
    // lo que le pasaba al barrido diario de recordatorios en Vercel.
    // `api/mcp` igual: se autentica con una clave Bearer.
    "/((?!_next/static|_next/image|favicon.ico|api/auth|api/cron|api/mcp(?:/|$)|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
