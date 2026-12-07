import { CheckSquare } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PriorityBadge } from "@/components/status-badges";
import { Badge } from "@/components/ui/badge";
import { TASK_CATEGORIES, TASK_STATUSES, labelOf } from "@/lib/constants";
import { deleteTask, setTaskStatus } from "@/lib/actions/tasks";
import type { Task } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";
import { TaskDialog } from "./forms";
import { ActionSelect, DeleteButton } from "./row-actions";

type T = Task & { clients?: { client_name: string } | null; campaigns?: { name: string } | null };
type Opt = { id: string; name: string };

export function TaskList({ tasks, today, clients, campaigns, showClient = true, emptyText }: { tasks: T[]; today: string; clients: Opt[]; campaigns: Opt[]; showClient?: boolean; emptyText?: string }) {
  if (tasks.length === 0) return <EmptyState icon={CheckSquare} title="No tasks" description={emptyText ?? "Nothing here yet."} />;
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-white">
      {tasks.map((t) => {
        const overdue = t.status !== "completed" && t.due_date && t.due_date < today;
        const dueToday = t.status !== "completed" && t.due_date === today;
        return (
          <li key={t.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn("font-medium text-navy", t.status === "completed" && "text-muted-foreground line-through")}>{t.title}</span>
                <PriorityBadge priority={t.priority} />
                <Badge variant="secondary">{labelOf(TASK_CATEGORIES, t.category)}</Badge>
                {t.source === "ai" && <Badge variant="default">AI-suggested</Badge>}
              </div>
              <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                {showClient && t.clients?.client_name && <span>{t.clients.client_name}</span>}
                {t.campaigns?.name && <span>· {t.campaigns.name}</span>}
                <span className={cn(overdue && "font-medium text-destructive", dueToday && "font-medium text-warning")}>
                  {t.due_date ? `${overdue ? "Overdue · " : dueToday ? "Due today · " : "Due "}${formatDate(t.due_date)}` : "No due date"}
                </span>
                {t.completed_at && <span>· Completed {formatDate(t.completed_at)}</span>}
              </div>
              {t.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{t.description}</p>}
            </div>
            <div className="flex items-center gap-1">
              <ActionSelect label="Task status" value={t.status} options={TASK_STATUSES} onChangeAction={setTaskStatus.bind(null, t.id)} />
              <TaskDialog task={t} clients={clients} campaigns={campaigns} />
              <DeleteButton action={deleteTask.bind(null, t.id)} what="task" />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
