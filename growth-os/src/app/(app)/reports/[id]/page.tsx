import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { ReportEditor } from "@/components/reports/report-editor";
import { DeleteButton } from "@/components/shared/row-actions";
import { deleteReport } from "@/lib/actions/reports";
import { getReport } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const report = await getReport(supabase, id);
  return (
    <>
      <PageHeader
        title={report.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Link href={`/clients/${report.client_id}?tab=reports`} className="hover:text-brand">{report.clients?.client_name}</Link>
            · {formatDate(report.period_start)} – {formatDate(report.period_end)}
            {report.generated_by_ai && <Badge variant="default">AI draft — review before sending</Badge>}
          </span>
        }
        actions={<DeleteButton action={deleteReport.bind(null, report.id)} what="report" label="Delete" />}
      />
      <ReportEditor report={report} />
    </>
  );
}
