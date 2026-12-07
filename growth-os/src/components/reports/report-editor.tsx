"use client";
import { useActionState, useState } from "react";
import { Eye, FileDown, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FormError, FormSuccess, SubmitButton } from "@/components/form-bits";
import { Markdown } from "@/components/markdown";
import { saveReport } from "@/lib/actions/reports";
import { REPORT_SECTIONS, type Report } from "@/lib/types";

export function ReportEditor({ report }: { report: Report }) {
  const [state, action] = useActionState(saveReport, undefined);
  const [preview, setPreview] = useState(false);
  const [sections, setSections] = useState<Record<string, string>>(() => Object.fromEntries(REPORT_SECTIONS.map(([k]) => [k, report.sections[k] ?? ""])));
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={report.id} />
      <FormError state={state} />
      <FormSuccess state={state} />
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Title" name="title" state={state} className="min-w-[240px] flex-1">
          <Input id="title" name="title" defaultValue={report.title} required />
        </Field>
        <Field label="Status" name="status" state={state}>
          <NativeSelect id="status" name="status" defaultValue={report.status} className="w-32">
            <option value="draft">Draft</option>
            <option value="final">Final</option>
          </NativeSelect>
        </Field>
        <Button type="button" variant="outline" onClick={() => setPreview((p) => !p)}>{preview ? <><Pencil /> Edit</> : <><Eye /> Preview</>}</Button>
        <Button type="button" variant="outline" asChild><a href={`/print/reports/${report.id}`} target="_blank" rel="noreferrer"><FileDown /> Export PDF</a></Button>
        <SubmitButton>Save</SubmitButton>
      </div>
      {REPORT_SECTIONS.map(([key, label], i) => (
        <Card key={key}>
          <CardHeader><CardTitle>{i + 2}. {label}</CardTitle></CardHeader>
          <CardContent>
            {preview ? (
              sections[key]?.trim() ? <Markdown>{sections[key]}</Markdown> : <p className="text-sm text-muted-foreground">Empty</p>
            ) : null}
            <Textarea
              name={key}
              value={sections[key]}
              onChange={(e) => setSections((s) => ({ ...s, [key]: e.target.value }))}
              rows={key === "key_metrics" ? 10 : 5}
              className={preview ? "hidden" : "font-mono text-[13px]"}
              placeholder="Markdown supported"
            />
          </CardContent>
        </Card>
      ))}
      <div className="flex justify-end"><SubmitButton>Save report</SubmitButton></div>
    </form>
  );
}
