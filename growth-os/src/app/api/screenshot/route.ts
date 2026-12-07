import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { getUserOrNull } from "@/lib/supabase/server";
import { AI_NOT_CONFIGURED, FALLBACK, MODEL, aiErrorMessage, aiProvider, getAnthropic, isAiConfigured } from "@/lib/ai/client";
import { GeminiError, geminiParse } from "@/lib/ai/gemini";
import { SCREENSHOT_SYSTEM } from "@/lib/ai/prompts";
import { ImageInput } from "@/lib/ai/images";
import { METRIC_KEYS } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

const Body = z.object({
  image: ImageInput,
  campaignName: z.string().max(300).optional(),
  platform: z.string().max(50).optional(),
});

const Extraction = z.object({
  metrics: z.object(Object.fromEntries(METRIC_KEYS.map((k) => [k, z.number().nullable()])) as Record<(typeof METRIC_KEYS)[number], z.ZodNullable<z.ZodNumber>>),
  period_start: z.string().nullable().describe("YYYY-MM-DD if a date range is visible"),
  period_end: z.string().nullable().describe("YYYY-MM-DD if a date range is visible"),
  platform_detected: z.string().nullable(),
  row_used: z.string().nullable().describe("Which row/campaign the values came from"),
  notes: z.string().describe("Anything ambiguous, unreadable, or needing the user's attention"),
});

export async function POST(req: Request) {
  const ctx = await getUserOrNull();
  if (!ctx) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAiConfigured()) return Response.json({ error: AI_NOT_CONFIGURED }, { status: 503 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid image upload." }, { status: 400 });
  const { image, campaignName, platform } = parsed.data;

  const prompt = `Extract the visible performance metrics.${campaignName ? ` The campaign is "${campaignName}".` : ""}${platform ? ` Platform: ${platform}.` : ""} Use null for anything not clearly visible.`;
  const valid = (d: string | null) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);

  try {
    if (aiProvider() === "gemini") {
      const out = await geminiParse({ system: SCREENSHOT_SYSTEM, text: prompt, images: [image], schema: Extraction, name: "metrics_extraction" });
      if (!out) return Response.json({ error: "Could not read metrics from this image. Enter them manually." }, { status: 422 });
      return Response.json({ ...out, period_start: valid(out.period_start), period_end: valid(out.period_end) });
    }
    const res = await getAnthropic().beta.messages.parse({
      model: MODEL,
      max_tokens: 8000,
      system: SCREENSHOT_SYSTEM,
      output_config: { effort: "medium", format: betaZodOutputFormat(Extraction) },
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: image.media_type, data: image.data } },
            { type: "text", text: prompt },
          ],
        },
      ],
      ...FALLBACK,
    });
    if (res.stop_reason === "refusal") return Response.json({ error: "The image could not be analysed." }, { status: 422 });
    const out = res.parsed_output;
    if (!out) return Response.json({ error: "Could not read metrics from this image. Enter them manually." }, { status: 422 });
    return Response.json({ ...out, period_start: valid(out.period_start), period_end: valid(out.period_end) });
  } catch (e) {
    console.error("[screenshot]", e);
    const status = e instanceof Anthropic.APIError || e instanceof GeminiError ? 502 : 500;
    return Response.json({ error: aiErrorMessage(e) }, { status });
  }
}
