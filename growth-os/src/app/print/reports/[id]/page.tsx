import { Markdown } from "@/components/markdown";
import { getReport } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";
import { REPORT_SECTIONS } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { PrintButton } from "./print-button";

export const dynamic = "force-dynamic";

export default async function PrintReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const r = await getReport(supabase, id);
  return (
    <div className="min-h-screen bg-white">
      <div className="no-print sticky top-0 z-10 flex items-center justify-between border-b border-border bg-white/95 px-6 py-3 backdrop-blur">
        <p className="text-sm text-muted-foreground">Use your browser&apos;s &quot;Save as PDF&quot; destination to export.</p>
        <PrintButton />
      </div>
      <article className="mx-auto max-w-3xl px-8 py-10 text-[#172033]">
        <header className="mb-8 border-b-4 border-[#3563F5] pb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#3563F5]">Performance report</p>
          <h1 className="mt-2 text-2xl font-semibold text-[#101B35]">{r.clients?.business_name || r.clients?.client_name}</h1>
          <p className="mt-1 text-sm text-[#687386]">
            Reporting period: {formatDate(r.period_start, { day: "numeric", month: "long", year: "numeric" })} – {formatDate(r.period_end, { day: "numeric", month: "long", year: "numeric" })}
          </p>
        </header>
        {REPORT_SECTIONS.map(([key, label], i) =>
          r.sections[key]?.trim() ? (
            <section key={key} className="mb-7 break-inside-avoid-page">
              <h2 className="mb-2 text-base font-semibold text-[#101B35]">{i + 2}. {label}</h2>
              <Markdown>{r.sections[key]!}</Markdown>
            </section>
          ) : null,
        )}
        <footer className="mt-10 border-t border-[#E4E8F0] pt-4 text-xs text-[#687386]">Prepared {formatDate(r.updated_at)}</footer>
      </article>
    </div>
  );
}
