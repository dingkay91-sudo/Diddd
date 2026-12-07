import { Badge } from "@/components/ui/badge";
import { CAMPAIGN_STATUSES, CLIENT_STATUSES, PLATFORMS, TASK_PRIORITIES, TASK_STATUSES, labelOf } from "@/lib/constants";
import { STATUS_LABEL, type ObjectiveStatus } from "@/lib/objectives";

type V = "default" | "secondary" | "success" | "warning" | "destructive" | "outline" | "navy";

export function ClientStatusBadge({ status }: { status: string }) {
  const v: Record<string, V> = { active: "success", onboarding: "default", prospect: "secondary", paused: "warning", completed: "secondary", churned: "destructive" };
  return <Badge variant={v[status] ?? "secondary"}>{labelOf(CLIENT_STATUSES, status)}</Badge>;
}

export function CampaignStatusBadge({ status }: { status: string }) {
  const v: Record<string, V> = { active: "success", draft: "secondary", paused: "warning", completed: "outline", under_review: "default" };
  return <Badge variant={v[status] ?? "secondary"}>{labelOf(CAMPAIGN_STATUSES, status)}</Badge>;
}

export function PlatformBadge({ platform, other }: { platform: string; other?: string | null }) {
  return <Badge variant="outline">{platform === "other" && other ? other : labelOf(PLATFORMS, platform)}</Badge>;
}

export function TaskStatusBadge({ status }: { status: string }) {
  const v: Record<string, V> = { pending: "secondary", in_progress: "default", completed: "success", blocked: "destructive" };
  return <Badge variant={v[status] ?? "secondary"}>{labelOf(TASK_STATUSES, status)}</Badge>;
}

export function PriorityBadge({ priority }: { priority: string }) {
  const v: Record<string, V> = { urgent: "destructive", critical: "destructive", high: "warning", medium: "default", low: "secondary" };
  const label = priority === "critical" ? "Critical" : labelOf(TASK_PRIORITIES, priority);
  return <Badge variant={v[priority] ?? "secondary"}>{label}</Badge>;
}

export function ObjectiveStatusBadge({ status }: { status: ObjectiveStatus }) {
  const v: Record<ObjectiveStatus, V> = { achieved: "success", on_track: "success", at_risk: "warning", behind: "destructive", missed: "destructive", no_data: "secondary" };
  return <Badge variant={v[status]}>{STATUS_LABEL[status]}</Badge>;
}

export function SourceBadge({ source }: { source: string }) {
  if (source === "platform_reported") return <Badge variant="navy">Platform-reported</Badge>;
  if (source === "screenshot_extracted") return <Badge variant="default">From screenshot</Badge>;
  return <Badge variant="outline">Manual entry</Badge>;
}
