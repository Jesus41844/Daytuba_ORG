"use client";

import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** En móvil los filtros van plegados: abiertos tapan las tareas. */
export function FiltersPanel({
  activeCount,
  children,
}: {
  activeCount: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="outline"
        size="sm"
        className="self-start sm:hidden"
        aria-expanded={open}
        aria-controls="task-filters"
        onClick={() => setOpen(!open)}
      >
        <SlidersHorizontal data-icon="inline-start" />
        {activeCount > 0 ? `Filtros (${activeCount})` : "Filtros"}
      </Button>
      <div
        id="task-filters"
        className={cn(
          "flex-col gap-3 rounded-2xl bg-muted/40 p-3 sm:flex sm:p-4",
          open ? "flex" : "hidden"
        )}
      >
        {children}
      </div>
    </div>
  );
}
