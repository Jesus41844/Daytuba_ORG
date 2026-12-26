import { unstable_rethrow } from "next/navigation";

import type { ActionResult } from "@/lib/errors";

/**
 * Espera una server action desde el cliente. Si se corta la red, la promesa
 * se rechaza y React cambiaría la pantalla por la de error, con lo que se
 * perdería lo escrito: aquí el corte es un resultado fallido más.
 */
export async function attempt<T>(
  action: Promise<ActionResult<T>>
): Promise<ActionResult<T>> {
  try {
    const result = await action;
    if (!result.success && result.code === "UNAUTHORIZED") {
      return {
        ...result,
        error:
          "Tu sesión caducó. Entra en otra pestaña y vuelve a intentarlo aquí.",
      };
    }
    return result;
  } catch (error) {
    unstable_rethrow(error); // redirect() y notFound() siguen su curso.
    return {
      success: false,
      error:
        "No hubo respuesta del servidor. Revisa tu conexión e intenta de nuevo.",
    };
  }
}
