import { NextResponse, type NextRequest } from "next/server";

import { sessionCookie } from "@/lib/auth/session-cookie";

export function GET(request: NextRequest) {
  const response = NextResponse.redirect(new URL("/login", request.url));
  response.cookies.set(sessionCookie(""));
  return response;
}
