import { PageHeader } from "@/components/page-header";
import { NewReportForm } from "@/components/reports/new-report-form";
import { clientOptions } from "@/lib/data";
import { isAiConfigured } from "@/lib/ai/client";
import { requireUser } from "@/lib/supabase/server";
import { todayISO } from "@/lib/utils";

export const metadata = { title: "New report" };

export default async function NewReportPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { client } = await searchParams;
  const { supabase } = await requireUser();
  const clients = await clientOptions(supabase);
  return (
    <>
      <PageHeader title="New client report" description="Weekly and monthly reports built from your recorded data." />
      <NewReportForm clients={clients.map((c) => ({ id: c.id, name: c.client_name }))} defaultClientId={client} today={todayISO()} aiConfigured={isAiConfigured()} />
    </>
  );
}
