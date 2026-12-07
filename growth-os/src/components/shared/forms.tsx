"use client";
/* Dialog forms reused across client, campaign and task pages. */
import { Pencil, Plus } from "lucide-react";
import { ActionDialog } from "@/components/action-dialog";
import { Field } from "@/components/form-bits";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect, Options } from "@/components/ui/select";
import {
  CHANGE_TYPES, COMM_CHANNELS, COMM_TYPES, DECISION_OUTCOMES, OBJECTIVE_METRICS, REC_STATUSES,
  TARGET_TYPES, TASK_CATEGORIES, TASK_PRIORITIES, TASK_STATUSES,
} from "@/lib/constants";
import { saveObjective, updateObjectiveActual } from "@/lib/actions/objectives";
import { saveTask } from "@/lib/actions/tasks";
import { saveCommunication, saveDecision, saveRecommendation, updateRecommendation } from "@/lib/actions/journal";
import type { AiRecommendation, ClientObjective, OptimizationDecision, Task } from "@/lib/types";

type Opt = { id: string; name: string; client_id?: string };
const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));

export function ObjectiveDialog({ clientId, objective }: { clientId: string; objective?: ClientObjective }) {
  return (
    <ActionDialog
      trigger={objective ? <><Pencil /> Edit</> : <><Plus /> Add objective</>}
      triggerVariant={objective ? "ghost" : "default"}
      title={objective ? "Edit objective" : "New objective"}
      description="Measurable targets are compared against logged performance — or against business results you record manually."
      action={saveObjective}
      wide
    >
      {(st) => (
        <>
          <input type="hidden" name="client_id" value={clientId} />
          {objective && <input type="hidden" name="id" value={objective.id} />}
          <Field label="Objective" name="title" state={st} className="sm:col-span-2" required>
            <Input id="title" name="title" defaultValue={s(objective?.title)} placeholder="Generate 100 qualified leads this month" required />
          </Field>
          <Field label="Metric" name="metric" state={st}>
            <NativeSelect id="metric" name="metric" defaultValue={objective?.metric ?? "leads"}><Options items={OBJECTIVE_METRICS} /></NativeSelect>
          </Field>
          <Field label="Target type" name="target_type" state={st}>
            <NativeSelect id="target_type" name="target_type" defaultValue={objective?.target_type ?? "cumulative"}><Options items={TARGET_TYPES} /></NativeSelect>
          </Field>
          <Field label="Target value" name="target_value" state={st} required>
            <Input id="target_value" name="target_value" inputMode="decimal" defaultValue={s(objective?.target_value)} required />
          </Field>
          <Field label="Measure actual from" name="actual_source" state={st} hint="Use 'recorded result' for outcomes ads can't see — e.g. qualified leads, closed sales.">
            <NativeSelect id="actual_source" name="actual_source" defaultValue={objective?.actual_source ?? "ad_metrics"}>
              <option value="ad_metrics">Logged ad performance</option>
              <option value="manual">Recorded business result</option>
            </NativeSelect>
          </Field>
          <Field label="Period start" name="period_start" state={st}>
            <Input id="period_start" name="period_start" type="date" defaultValue={s(objective?.period_start)} />
          </Field>
          <Field label="Period end" name="period_end" state={st}>
            <Input id="period_end" name="period_end" type="date" defaultValue={s(objective?.period_end)} />
          </Field>
          <Field label="Current recorded result" name="manual_actual" state={st} hint="Only used with 'recorded business result'.">
            <Input id="manual_actual" name="manual_actual" inputMode="decimal" defaultValue={s(objective?.manual_actual)} />
          </Field>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" name="is_primary" defaultChecked={objective?.is_primary} className="h-4 w-4 accent-[#3563F5]" /> Primary objective
          </label>
          <Field label="Notes" name="notes" state={st} className="sm:col-span-2">
            <Textarea id="notes" name="notes" defaultValue={s(objective?.notes)} rows={2} />
          </Field>
        </>
      )}
    </ActionDialog>
  );
}

export function ObjectiveActualDialog({ objective }: { objective: ClientObjective }) {
  return (
    <ActionDialog trigger="Update result" title="Record actual result" description={objective.title} action={updateObjectiveActual} submitLabel="Update">
      {(st) => (
        <>
          <input type="hidden" name="id" value={objective.id} />
          <Field label="Actual value to date" name="manual_actual" state={st} className="sm:col-span-2">
            <Input id="manual_actual" name="manual_actual" inputMode="decimal" defaultValue={s(objective.manual_actual)} required />
          </Field>
        </>
      )}
    </ActionDialog>
  );
}

export function TaskDialog({ task, clients, campaigns, defaultClientId, defaultCampaignId }: { task?: Task; clients: Opt[]; campaigns?: Opt[]; defaultClientId?: string; defaultCampaignId?: string }) {
  return (
    <ActionDialog
      trigger={task ? <Pencil /> : <><Plus /> Add task</>}
      triggerVariant={task ? "ghost" : "default"}
      triggerSize={task ? "icon" : "sm"}
      title={task ? "Edit task" : "New task"}
      action={saveTask}
      wide
    >
      {(st) => (
        <>
          {task && <input type="hidden" name="id" value={task.id} />}
          <Field label="Title" name="title" state={st} className="sm:col-span-2" required>
            <Input id="title" name="title" defaultValue={s(task?.title)} required />
          </Field>
          <Field label="Client" name="client_id" state={st}>
            <NativeSelect id="client_id" name="client_id" defaultValue={task?.client_id ?? defaultClientId ?? ""}>
              <option value="">No client</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Campaign" name="campaign_id" state={st}>
            <NativeSelect id="campaign_id" name="campaign_id" defaultValue={task?.campaign_id ?? defaultCampaignId ?? ""}>
              <option value="">No campaign</option>
              {(campaigns ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Priority" name="priority" state={st}>
            <NativeSelect id="priority" name="priority" defaultValue={task?.priority ?? "medium"}><Options items={TASK_PRIORITIES} /></NativeSelect>
          </Field>
          <Field label="Due date" name="due_date" state={st}>
            <Input id="due_date" name="due_date" type="date" defaultValue={s(task?.due_date)} />
          </Field>
          <Field label="Status" name="status" state={st}>
            <NativeSelect id="status" name="status" defaultValue={task?.status ?? "pending"}><Options items={TASK_STATUSES} /></NativeSelect>
          </Field>
          <Field label="Category" name="category" state={st}>
            <NativeSelect id="category" name="category" defaultValue={task?.category ?? "other"}><Options items={TASK_CATEGORIES} /></NativeSelect>
          </Field>
          <Field label="Description" name="description" state={st} className="sm:col-span-2">
            <Textarea id="description" name="description" defaultValue={s(task?.description)} rows={3} />
          </Field>
        </>
      )}
    </ActionDialog>
  );
}

export function DecisionDialog({ clientId, decision, campaigns, defaultCampaignId, today }: { clientId: string; decision?: OptimizationDecision; campaigns: Opt[]; defaultCampaignId?: string; today: string }) {
  return (
    <ActionDialog
      trigger={decision ? <><Pencil /> Update</> : <><Plus /> Log change</>}
      triggerVariant={decision ? "ghost" : "default"}
      title={decision ? "Update journal entry" : "Log campaign change"}
      description="Record what changed and why — then come back to record the actual result."
      action={saveDecision}
      wide
    >
      {(st) => (
        <>
          <input type="hidden" name="client_id" value={clientId} />
          {decision && <input type="hidden" name="id" value={decision.id} />}
          {decision?.recommendation_id && <input type="hidden" name="recommendation_id" value={decision.recommendation_id} />}
          <Field label="Date" name="decision_date" state={st} required>
            <Input id="decision_date" name="decision_date" type="date" defaultValue={decision?.decision_date ?? today} required />
          </Field>
          <Field label="Campaign" name="campaign_id" state={st}>
            <NativeSelect id="campaign_id" name="campaign_id" defaultValue={decision?.campaign_id ?? defaultCampaignId ?? ""}>
              <option value="">Account-level / none</option>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Type of change" name="change_type" state={st}>
            <NativeSelect id="change_type" name="change_type" defaultValue={decision?.change_type ?? "other"}><Options items={CHANGE_TYPES} /></NativeSelect>
          </Field>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" name="is_test" defaultChecked={decision?.is_test} className="h-4 w-4 accent-[#3563F5]" /> This is a test / experiment
          </label>
          <Field label="What changed" name="what_changed" state={st} className="sm:col-span-2" required>
            <Textarea id="what_changed" name="what_changed" defaultValue={s(decision?.what_changed)} rows={2} required />
          </Field>
          <Field label="Why it changed" name="why_changed" state={st} className="sm:col-span-2">
            <Textarea id="why_changed" name="why_changed" defaultValue={s(decision?.why_changed)} rows={2} />
          </Field>
          <Field label="Previous performance" name="previous_performance" state={st} className="sm:col-span-2">
            <Textarea id="previous_performance" name="previous_performance" defaultValue={s(decision?.previous_performance)} rows={2} placeholder="e.g. CPA 32 over last 7 days, CTR 0.9%" />
          </Field>
          <Field label="Expected result" name="expected_result" state={st} className="sm:col-span-2">
            <Textarea id="expected_result" name="expected_result" defaultValue={s(decision?.expected_result)} rows={2} />
          </Field>
          <Field label="Review on" name="review_date" state={st}>
            <Input id="review_date" name="review_date" type="date" defaultValue={s(decision?.review_date)} />
          </Field>
          <Field label="Outcome" name="outcome" state={st}>
            <NativeSelect id="outcome" name="outcome" defaultValue={decision?.outcome ?? "pending"}><Options items={DECISION_OUTCOMES} /></NativeSelect>
          </Field>
          <Field label="Actual result" name="actual_result" state={st} className="sm:col-span-2">
            <Textarea id="actual_result" name="actual_result" defaultValue={s(decision?.actual_result)} rows={2} />
          </Field>
          <Field label="Lessons learned" name="lessons_learned" state={st} className="sm:col-span-2">
            <Textarea id="lessons_learned" name="lessons_learned" defaultValue={s(decision?.lessons_learned)} rows={2} />
          </Field>
        </>
      )}
    </ActionDialog>
  );
}

export function RecommendationDialog({ clientId, campaigns }: { clientId: string; campaigns: Opt[] }) {
  return (
    <ActionDialog trigger={<><Plus /> Add recommendation</>} title="New recommendation" action={saveRecommendation} wide>
      {(st) => (
        <>
          <input type="hidden" name="client_id" value={clientId} />
          <Field label="Campaign" name="campaign_id" state={st}>
            <NativeSelect id="campaign_id" name="campaign_id" defaultValue="">
              <option value="">Account-level</option>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Priority" name="priority" state={st}>
            <NativeSelect id="priority" name="priority" defaultValue="medium">
              <option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
            </NativeSelect>
          </Field>
          {([
            ["problem", "Problem identified", true], ["evidence", "Supporting evidence"], ["likely_cause", "Likely cause"],
            ["recommended_action", "Recommended action", true], ["rationale", "Why this is appropriate"], ["expected_outcome", "Expected outcome"],
          ] as const).map(([n, l, req]) => (
            <Field key={n} label={l} name={n} state={st} className="sm:col-span-2" required={!!req}>
              <Textarea id={n} name={n} rows={2} required={!!req} />
            </Field>
          ))}
          <Field label="Metric to monitor" name="metric_to_monitor" state={st}><Input id="metric_to_monitor" name="metric_to_monitor" /></Field>
          <Field label="Review timeframe" name="review_timeframe" state={st}><Input id="review_timeframe" name="review_timeframe" placeholder="e.g. 5–7 days" /></Field>
        </>
      )}
    </ActionDialog>
  );
}

export function RecommendationStatusDialog({ rec }: { rec: AiRecommendation }) {
  return (
    <ActionDialog trigger="Update status" title="Update recommendation" description={rec.recommended_action} action={updateRecommendation}>
      {(st) => (
        <>
          <input type="hidden" name="id" value={rec.id} />
          <Field label="Status" name="status" state={st} className="sm:col-span-2">
            <NativeSelect id="status" name="status" defaultValue={rec.status}><Options items={REC_STATUSES} /></NativeSelect>
          </Field>
          <Field label="Outcome / notes" name="outcome_notes" state={st} className="sm:col-span-2" hint="What happened after implementing it? This feeds future recommendations.">
            <Textarea id="outcome_notes" name="outcome_notes" defaultValue={s(rec.outcome_notes)} rows={3} />
          </Field>
        </>
      )}
    </ActionDialog>
  );
}

export function CommunicationDialog({ clientId, today }: { clientId: string; today: string }) {
  return (
    <ActionDialog trigger={<><Plus /> Log communication</>} triggerVariant="default" title="Log client communication" description="Feedback, requests, approvals, objective changes…" action={saveCommunication} wide>
      {(st) => (
        <>
          <input type="hidden" name="client_id" value={clientId} />
          <Field label="Date" name="comm_date" state={st} required>
            <Input id="comm_date" name="comm_date" type="date" defaultValue={today} required />
          </Field>
          <Field label="Channel" name="channel" state={st}>
            <NativeSelect id="channel" name="channel" defaultValue="whatsapp"><Options items={COMM_CHANNELS} /></NativeSelect>
          </Field>
          <Field label="Direction" name="direction" state={st}>
            <NativeSelect id="direction" name="direction" defaultValue="inbound">
              <option value="inbound">From client</option><option value="outbound">To client</option>
            </NativeSelect>
          </Field>
          <Field label="Type" name="comm_type" state={st}>
            <NativeSelect id="comm_type" name="comm_type" defaultValue="update"><Options items={COMM_TYPES} /></NativeSelect>
          </Field>
          <Field label="Summary" name="summary" state={st} className="sm:col-span-2" required>
            <Textarea id="summary" name="summary" rows={4} required />
          </Field>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" name="follow_up_required" className="h-4 w-4 accent-[#3563F5]" /> Needs follow-up
          </label>
          <Field label="Follow up by" name="follow_up_date" state={st}>
            <Input id="follow_up_date" name="follow_up_date" type="date" />
          </Field>
        </>
      )}
    </ActionDialog>
  );
}
