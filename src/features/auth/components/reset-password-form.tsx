"use client";

import { attempt } from "@/lib/attempt";
import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { z } from "zod";

import { registerSchema } from "@/lib/validations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";

import { resetPassword } from "../actions";

const schema = z
  .object({
    password: registerSchema.shape.password,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });

type ResetInput = z.infer<typeof schema>;

const linkClass = "font-medium text-primary underline-offset-4 hover:underline";

export function ResetPasswordForm({ token }: { token: string }) {
  const [status, setStatus] = useState<"form" | "done" | "invalid">(
    token ? "form" : "invalid"
  );
  const form = useForm<ResetInput>({
    resolver: zodResolver(schema),
    defaultValues: { password: "", confirmPassword: "" },
  });
  const pending = form.formState.isSubmitting;

  async function onSubmit({ password }: ResetInput) {
    const result = await attempt(resetPassword(token, password));
    if (result.success) {
      setStatus("done");
    } else if (result.code === "INVALID_TOKEN") {
      setStatus("invalid");
    } else {
      toast.add({ type: "error", title: "Error", description: result.error });
    }
  }

  if (status === "done") {
    return (
      <p role="status" className="text-sm">
        Contraseña actualizada.{" "}
        <Link href="/login" className={linkClass}>
          Inicia sesión
        </Link>
      </p>
    );
  }

  if (status === "invalid") {
    return (
      <p role="alert" className="text-sm">
        El enlace no es válido o ya caducó.{" "}
        <Link href="/forgot-password" className={linkClass}>
          Pide uno nuevo
        </Link>
      </p>
    );
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="password">Nueva contraseña</Label>
        <Input
          id="password"
          type="password"
          autoComplete="new-password"
          {...form.register("password")}
        />
        {form.formState.errors.password && (
          <p className="text-sm text-destructive">
            {form.formState.errors.password.message}
          </p>
        )}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="confirmPassword">Confirmar contraseña</Label>
        <Input
          id="confirmPassword"
          type="password"
          autoComplete="new-password"
          {...form.register("confirmPassword")}
        />
        {form.formState.errors.confirmPassword && (
          <p className="text-sm text-destructive">
            {form.formState.errors.confirmPassword.message}
          </p>
        )}
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
        Cambiar contraseña
      </Button>
    </form>
  );
}
