"use client";
import { useState } from "react";
import { Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { deleteClient, setClientArchived } from "@/lib/actions/clients";

export function ArchiveClientButton({ id, archived, name }: { id: string; archived: boolean; name: string }) {
  return (
    <ConfirmButton
      trigger={archived ? <><ArchiveRestore /> Restore</> : <><Archive /> Archive</>}
      title={archived ? `Restore ${name}?` : `Archive ${name}?`}
      description={archived ? "The client will reappear in lists, alerts and briefings." : "Archived clients are hidden from lists, alerts and the daily briefing. All data is kept and can be restored."}
      confirmLabel={archived ? "Restore" : "Archive"}
      onConfirm={() => setClientArchived(id, !archived)}
    />
  );
}

/** Permanent delete requires typing the client name. */
export function DeleteClientButton({ id, name }: { id: string; name: string }) {
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-destructive"><Trash2 /> Delete</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Permanently delete {name}?</DialogTitle>
          <DialogDescription>
            This deletes the client and ALL of their campaigns, performance history, journal, tasks, communications and reports. Consider archiving instead. Type the client name to confirm.
          </DialogDescription>
        </DialogHeader>
        <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={name} aria-label="Type client name to confirm" />
        <div className="flex justify-end">
          <Button
            variant="destructive"
            disabled={typed !== name || pending}
            onClick={async () => {
              setPending(true);
              await deleteClient(id);
            }}
          >
            {pending ? "Deleting…" : "Delete permanently"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
