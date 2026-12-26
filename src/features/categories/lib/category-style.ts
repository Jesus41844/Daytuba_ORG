import type { CSSProperties } from "react";

/** Tono de la categoría, legible en ambos temas aunque el color sea muy claro. */
export function categoryStyle(color: string): CSSProperties {
  return {
    backgroundColor: `${color}25`,
    borderColor: `${color}80`,
    color: `color-mix(in oklab, ${color} 40%, var(--foreground))`,
  };
}
