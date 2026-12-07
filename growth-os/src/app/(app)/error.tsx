"use client";
import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-white px-6 py-16 text-center">
      <AlertTriangle className="mb-3 h-8 w-8 text-warning" />
      <h2 className="text-lg font-semibold text-navy">This page couldn&apos;t load</h2>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">
        {error.message?.includes("Supabase") ? error.message : "A database or network error occurred. Your data is safe — try again."}
      </p>
      <Button className="mt-5" onClick={reset}>Try again</Button>
    </div>
  );
}
