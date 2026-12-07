import { PageHeader } from "@/components/page-header";
import { ClientForm } from "@/components/clients/client-form";
import { getClient } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";

export default async function EditClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const client = await getClient(supabase, id);
  return (
    <>
      <PageHeader title={`Edit ${client.client_name}`} />
      <ClientForm client={client} />
    </>
  );
}
