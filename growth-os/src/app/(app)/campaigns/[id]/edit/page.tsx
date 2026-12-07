import { PageHeader } from "@/components/page-header";
import { CampaignForm } from "@/components/campaigns/campaign-form";
import { clientOptions, getCampaign } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";

export default async function EditCampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const [{ campaign }, clients] = await Promise.all([getCampaign(supabase, id), clientOptions(supabase)]);
  return (
    <>
      <PageHeader title={`Edit ${campaign.name}`} />
      <CampaignForm campaign={campaign} clients={clients} />
    </>
  );
}
