import type { Metadata } from "next";

import { LoginForm } from "@/features/auth/components/login-form";

export const metadata: Metadata = {
  title: "Entrar | Daytuba",
};

export default function LoginPage() {
  return (
    <>
      <h1 className="mb-4 text-xl font-semibold">Entrar</h1>
      <LoginForm />
    </>
  );
}
