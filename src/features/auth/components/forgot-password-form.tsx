"use client";

import { attempt } from "@/lib/attempt";
import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";

import { loginSchema, type LoginInput } from "@/lib/validations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";

import { requestPasswordReset } from "../actions";

const emailSchema = loginSchema.pick({ email: true });

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const form = useForm<Pick<LoginInput, "email">>({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: "" },
  });
  const pending = form.formState.isSubmitting;

  async function onSubmit({ email }: Pick<LoginInput, "email">) {
    const result = await attempt(requestPasswordReset(email));
    if (result.success) {
      setSent(true);
    } else {
      toast.add({
        type: "error",
        title: "No se pudo enviar el enlace",
        description: result.error,
      });
    }
  }

  return (
    <div className="w-full space-y-6">
      {sent ? (
        <p role="status" className="text-sm">
          Si existe una cuenta con ese correo, te enviamos un enlace para
          restablecer la contraseña. Vale durante 1 hora; revisa también el
          spam.
        </p>
      ) : (
        <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              placeholder="tu@utp.ac.pa"
              autoComplete="email"
              {...form.register("email")}
            />
            {form.formState.errors.email && (
              <p className="text-sm text-destructive">
                {form.formState.errors.email.message}
              </p>
            )}
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
            Enviar enlace
          </Button>
        </form>
      )}
      <p className="text-center text-sm text-muted-foreground">
        <Link
          href="/login"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Volver a iniciar sesión
        </Link>
      </p>
    </div>
  );
}
