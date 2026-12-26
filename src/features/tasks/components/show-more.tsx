"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function useVisibleCount(step: number) {
  const [count, setCount] = useState(step);
  return [count, () => setCount((n) => n + step)] as const;
}

export function ShowMoreButton({
  shown,
  total,
  onClick,
}: {
  shown: number;
  total: number;
  onClick: () => void;
}) {
  if (shown >= total) return null;
  return (
    <div className="flex flex-col items-center gap-1">
      <Button variant="outline" size="sm" onClick={onClick}>
        Mostrar más ({total - shown} restantes)
      </Button>
      <span className="text-xs text-muted-foreground">
        {shown} de {total}
      </span>
    </div>
  );
}
