import { createMcpHandler } from "@modelcontextprotocol/server";

import { authenticateApiKey } from "@/lib/api-keys";
import { runAs } from "@/lib/auth/identity";
import { createDaytubaMcpServer } from "@/lib/mcp-server";
import { hitRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const auth = await authenticateApiKey(request);
  if (!auth) {
    return Response.json(
      { error: "Clave de acceso inválida o ausente" },
      { status: 401, headers: { "WWW-Authenticate": "Bearer" } }
    );
  }

  if (await hitRateLimit(`mcp:${auth.keyId}`, 120, 60_000)) {
    return Response.json(
      { error: "Demasiadas peticiones. Espera un minuto." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

  // Sin suscripciones: un stream abierto indefinidamente no cabe en serverless.
  const handler = createMcpHandler(
    () => createDaytubaMcpServer({ canWrite: auth.canWrite }),
    { maxSubscriptions: 0 }
  );
  return runAs(auth.user, () => handler.fetch(request));
}
