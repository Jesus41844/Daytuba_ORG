import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageHeader } from "@/components/layout/page-header";
import { RequestsList } from "@/features/collaboration/components/requests-list";
import { getPendingRequests } from "@/features/collaboration/queries";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Invitaciones y solicitudes | Daytuba Tasks",
};

export default async function RequestsPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const requests = await getPendingRequests();

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <PageHeader
        title="Invitaciones y solicitudes"
        description="Responde invitaciones y aprueba los cambios de tus co-owners."
      />
      <RequestsList {...requests} />
    </div>
  );
}
