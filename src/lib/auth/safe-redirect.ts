/** El destino viene de la URL: solo se aceptan páginas de la propia app. */
export function safeRedirect(path: string | null | undefined): string {
  return path && /^\/dashboard(?:[/?]|$)/.test(path) ? path : "/dashboard";
}
