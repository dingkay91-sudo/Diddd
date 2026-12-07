import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { CampaignForm } from "@/components/campaigns/campaign-form";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Users } from "lucide-react";
import { clientOptions } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";

export const metadata = { title: "New campaign" };

export default async function NewCampaignPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { client } = await searchParams;
  const { supabase } = await requireUser();
  const clients = await clientOptions(supabase);
  return (
    <>
      <PageHeader title="New campaign" />
      {clients.length === 0 ? (
        <EmptyState icon={Users} title="Add a client first" description="Every campaign belongs to a client." action={<Button asChild><Link href="/clients/new">Add client</Link></Button>} />
      ) : (
        <CampaignForm clients={clients} defaultClientId={client} />
      )}
    </>
  );
}
