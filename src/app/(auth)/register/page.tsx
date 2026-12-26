import type { Metadata } from "next";

import { RegisterForm } from "@/features/auth/components/register-form";

export const metadata: Metadata = {
  title: "Crear cuenta | Daytuba",
};

export default function RegisterPage() {
  return (
    <>
      <h1 className="mb-4 text-xl font-semibold">Crear cuenta</h1>
      <RegisterForm />
    </>
  );
}
