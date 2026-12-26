"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/providers/theme-provider";
import { Button } from "@/components/ui/button";

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();

  function cycle() {
    const order: Array<"light" | "dark" | "system"> = ["light", "dark", "system"];
    const nextIndex = (order.indexOf(theme) + 1) % order.length;
    setTheme(order[nextIndex]!);
  }

  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  const label =
    theme === "light"
      ? "Modo claro (actual)"
      : theme === "dark"
        ? "Modo oscuro (actual)"
        : "Detectar sistema (actual)";

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={cycle}
      aria-label={label}
      title={label}
      className={className}
    >
      {/* La clave reinicia la animación al cambiar de tema. */}
      <Icon key={theme} className="motion-safe:animate-in motion-safe:spin-in-90 motion-safe:fade-in motion-safe:duration-300" />
    </Button>
  );
}

const THEMES = [
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Oscuro", icon: Moon },
  { value: "system", label: "Sistema", icon: Monitor },
] as const;

export function ThemeSelector() {
  const { theme, setTheme } = useTheme();

  return (
    <div role="group" aria-label="Tema" className="flex flex-wrap gap-2">
      {THEMES.map(({ value, label, icon: Icon }) => (
        <Button
          key={value}
          variant={theme === value ? "default" : "outline"}
          aria-pressed={theme === value}
          onClick={() => setTheme(value)}
        >
          <Icon /> {label}
        </Button>
      ))}
    </div>
  );
}
