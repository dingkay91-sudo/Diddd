import { CheckCircle2, Download, LogOut, ShieldCheck, XCircle } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MODEL, aiProvider, isAiConfigured } from "@/lib/ai/client";
import { GEMINI_MODEL } from "@/lib/ai/gemini";
import { requireUser } from "@/lib/supabase/server";

export const metadata = { title: "Settings" };

function Status({ ok, yes, no }: { ok: boolean; yes: string; no: string }) {
  return ok ? (
    <span className="inline-flex items-center gap-1.5 text-sm text-emerald-700"><CheckCircle2 className="size-4" /> {yes}</span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-sm text-destructive"><XCircle className="size-4" /> {no}</span>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-border py-3 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm text-foreground">{children}</span>
    </div>
  );
}

export default async function SettingsPage() {
  const { email } = await requireUser();
  const ai = isAiConfigured();
  const provider = aiProvider();
  const model = provider === "gemini" ? GEMINI_MODEL : MODEL;
  const allowList = Boolean(process.env.ALLOWED_EMAILS?.trim());
  return (
    <>
      <PageHeader title="Settings" description="Account, AI configuration and data." />
      <div className="grid max-w-3xl gap-4">
        <Card>
          <CardHeader><CardTitle>Account</CardTitle></CardHeader>
          <CardContent>
            <Row label="Signed in as">{email}</Row>
            <Row label="Access restriction">
              <Status ok={allowList} yes="Limited to ALLOWED_EMAILS" no="ALLOWED_EMAILS not set — any Supabase user can sign in" />
            </Row>
            <div className="pt-3">
              <form action="/auth/signout" method="post"><Button variant="outline" type="submit"><LogOut /> Sign out</Button></form>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>AI assistant</CardTitle>
            <CardDescription>The API key lives only on the server. The browser never receives it.</CardDescription>
          </CardHeader>
          <CardContent>
            <Row label="AI service"><Status ok={ai} yes={provider === "gemini" ? "Google Gemini" : "Anthropic Claude"} no="Missing — set GEMINI_API_KEY or ANTHROPIC_API_KEY" /></Row>
            <Row label="Model"><code className="rounded bg-muted px-1.5 py-0.5 text-xs">{ai ? model : "—"}</code></Row>
            <Row label="Write access">AI proposes changes; nothing is saved until you approve it</Row>
            <Row label="Ad platforms">No connection — the app never edits, pauses or changes live campaigns</Row>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ShieldCheck className="size-4 text-brand" /> Your data</CardTitle>
            <CardDescription>Stored in your Supabase project. Row-level security restricts every record to your account.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" asChild><a href="/api/export" download><Download /> Export all data (JSON)</a></Button>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
