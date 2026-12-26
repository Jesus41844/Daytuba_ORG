"use client";

import { attempt } from "@/lib/attempt";
import * as React from "react";
import { Copy, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { formatDate } from "@/lib/dates";
import { createApiKey, revokeApiKey } from "../actions";
import type { ApiKeySummary } from "../queries";

const PERMISSIONS = [
  { value: "read", label: "Solo leer" },
  { value: "write", label: "Leer y escribir" },
];

type Created = { key: string; url: string };

// En los tres la clave ya va dentro: basta con pegar.
const ASSISTANTS: {
  name: string;
  hint: string;
  config: (created: Created) => string;
}[] = [
  {
    name: "Claude",
    hint: "Ejecuta este comando en la terminal, con Claude Code instalado.",
    config: ({ key, url }) =>
      `claude mcp add --transport http daytuba ${url} --header "Authorization: Bearer ${key}"`,
  },
  {
    name: "Codex",
    hint: "Pega esto al final del archivo ~/.codex/config.toml.",
    config: ({ key, url }) =>
      `[mcp_servers.daytuba]\nurl = "${url}"\nhttp_headers = { Authorization = "Bearer ${key}" }`,
  },
  {
    name: "Otro",
    hint: "Usa estos datos en la configuración MCP de tu asistente. El formato puede variar.",
    config: ({ key, url }) =>
      JSON.stringify(
        {
          mcpServers: {
            daytuba: {
              type: "http",
              url,
              headers: { Authorization: `Bearer ${key}` },
            },
          },
        },
        null,
        2
      ),
  },
];

function showError(description: string) {
  toast.add({ type: "error", title: "Error", description });
}

function CopyBlock({ label, text }: { label: string; text: string }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.add({ type: "success", title: "Copiado" });
    } catch {
      showError("No se pudo copiar. Selecciona el texto y cópialo a mano.");
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium">{label}</span>
        <Button
          variant="outline"
          size="xs"
          onClick={copy}
          aria-label={`Copiar: ${label}`}
        >
          <Copy /> Copiar
        </Button>
      </div>
      <pre className="rounded-xl bg-muted p-3 text-xs break-all whitespace-pre-wrap">
        <code>{text}</code>
      </pre>
    </div>
  );
}

export function ApiKeysSettings({ keys }: { keys: ApiKeySummary[] }) {
  const [name, setName] = React.useState("");
  const [permission, setPermission] = React.useState("read");
  const [isOpen, setIsOpen] = React.useState(false);
  const [isPending, setIsPending] = React.useState(false);
  // La clave solo vive aquí mientras el recuadro está abierto.
  const [created, setCreated] = React.useState<
    (Created & { assistant: (typeof ASSISTANTS)[number] }) | null
  >(null);

  async function choose(assistant: (typeof ASSISTANTS)[number]) {
    setIsPending(true);
    try {
      const result = await createApiKey({
        name,
        canWrite: permission === "write",
      });
      if (!result.success) {
        setIsOpen(false);
        return showError(result.error);
      }
      setCreated({
        key: result.data.key,
        url: `${window.location.origin}/api/mcp`,
        assistant,
      });
      setName("");
    } catch {
      setIsOpen(false);
      showError("No se pudo crear la clave. Inténtalo de nuevo.");
    } finally {
      setIsPending(false);
    }
  }

  function close() {
    setIsOpen(false);
    setCreated(null);
  }

  async function revoke(key: ApiKeySummary) {
    if (
      !window.confirm(
        `¿Revocar la clave "${key.name}"? Lo que la use dejará de funcionar.`
      )
    ) {
      return;
    }
    const result = await attempt(revokeApiKey(key.id));
    if (!result.success) return showError(result.error);
  }

  return (
    <div className="flex flex-col gap-4">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setIsOpen(true);
        }}
        className="flex flex-wrap items-end gap-3"
      >
        <div className="flex min-w-48 flex-1 flex-col gap-2">
          <Label htmlFor="api-key-name">Nombre de la clave</Label>
          <Input
            id="api-key-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Mi portátil"
            maxLength={60}
            required
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="api-key-permission">Permiso</Label>
          <Select
            items={PERMISSIONS}
            value={permission}
            onValueChange={(value) => setPermission(value ?? "read")}
          >
            <SelectTrigger id="api-key-permission" className="min-w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERMISSIONS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button type="submit">Elige tu IA</Button>
      </form>

      <Dialog
        open={isOpen}
        onOpenChange={(open) => {
          // Con la clave a la vista, Escape o un clic fuera la perderían.
          if (!open && !isPending && !created) close();
        }}
      >
        <DialogContent>
          {created ? (
            <>
              <DialogTitle className="text-base font-medium">
                Conecta{" "}
                {created.assistant.name === "Otro"
                  ? "tu IA"
                  : created.assistant.name}
              </DialogTitle>
              <DialogDescription className="text-muted-foreground">
                {created.assistant.hint}
              </DialogDescription>
              <CopyBlock
                label={
                  created.assistant.name === "Claude"
                    ? "Comando"
                    : "Configuración"
                }
                text={created.assistant.config(created)}
              />
              <CopyBlock label="Clave" text={created.key} />
              <p
                role="alert"
                className="flex gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-500" />
                Copia todo antes de salir. Por seguridad, al cerrar este
                recuadro no podrás volver a ver la clave. Si la pierdes,
                revócala y crea otra.
              </p>
              <Button onClick={close}>Ya la copié, cerrar</Button>
            </>
          ) : (
            <>
              <DialogTitle className="text-base font-medium">
                Elige tu IA
              </DialogTitle>
              <DialogDescription className="text-muted-foreground">
                Al elegirla se crea la clave «{name}».
              </DialogDescription>
              <div className="grid gap-2 sm:grid-cols-3">
                {ASSISTANTS.map((assistant) => (
                  <Button
                    key={assistant.name}
                    variant="outline"
                    size="lg"
                    disabled={isPending}
                    onClick={() => choose(assistant)}
                  >
                    {assistant.name}
                  </Button>
                ))}
              </div>
              <Button variant="ghost" disabled={isPending} onClick={close}>
                Cancelar
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>

      {keys.length === 0 ? (
        <p className="text-sm text-muted-foreground">No tienes claves.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border/50">
          {keys.map((key) => (
            <li
              key={key.id}
              className="flex items-center justify-between gap-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{key.name}</p>
                <p className="text-xs text-muted-foreground">
                  <code>{key.prefix}…</code> ·{" "}
                  {key.canWrite ? "Leer y escribir" : "Solo leer"} ·{" "}
                  {key.lastUsedAt
                    ? `Último uso: ${formatDate(key.lastUsedAt)}`
                    : "Sin usar"}
                </p>
              </div>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => revoke(key)}
                aria-label={`Revocar la clave ${key.name}`}
              >
                Revocar
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
