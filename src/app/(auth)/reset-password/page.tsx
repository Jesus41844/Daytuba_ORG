import type { Metadata } from "next";

import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";

export const metadata: Metadata = {
  title: "Nueva contraseña | Daytuba",
  // El token va en la URL: que no salga en el header Referer.
  referrer: "no-referrer",
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  return (
    <>
      <h1 className="mb-4 text-xl font-semibold">Nueva contraseña</h1>
      <ResetPasswordForm token={typeof token === "string" ? token : ""} />
    </>
  );
}
