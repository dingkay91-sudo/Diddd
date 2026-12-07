import { z } from "zod";

const Urgency = z.enum(["critical", "high", "medium", "low"]);

export const BriefingSchema = z.object({
  headline: z.string().describe("One or two sentences: the most important thing today"),
  recent_activity: z.array(z.object({ client: z.string(), summary: z.string() })).describe("What happened with clients recently, from logged data only"),
  immediate_attention: z.array(z.object({ client: z.string(), issue: z.string(), why: z.string(), urgency: Urgency })),
  investigate: z.array(z.object({ client: z.string(), campaign: z.string().nullable(), problem: z.string(), evidence: z.string() })).describe("Campaign problems needing investigation"),
  priorities: z.array(z.object({ action: z.string(), client: z.string().nullable(), urgency: Urgency, reason: z.string() })).describe("Ordered list of what to do today, most urgent first"),
  follow_ups: z.array(z.object({ client: z.string(), item: z.string() })),
  opportunities: z.array(z.object({ client: z.string(), idea: z.string(), rationale: z.string() })),
  data_gaps: z.array(z.string()).describe("Information that is missing or stale and needs updating"),
});
export type Briefing = z.infer<typeof BriefingSchema>;
