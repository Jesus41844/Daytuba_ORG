import { z } from "zod";

import { AppError, type ActionResult } from "@/lib/errors";

export function validationResult(error: z.ZodError): ActionResult<never> {
  return {
    success: false,
    error: "Error de validación",
    errors: z.flattenError(error).fieldErrors as Record<string, string[]>,
  };
}

/** Solo los errores propios llegan al usuario; el resto se registra. */
export function toActionError(error: unknown): ActionResult<never> {
  if (error instanceof AppError) {
    return { success: false, error: error.message, code: error.code };
  }
  if (error instanceof z.ZodError) return validationResult(error);
  console.error(error);
  return { success: false, error: "Ocurrió un error inesperado" };
}
