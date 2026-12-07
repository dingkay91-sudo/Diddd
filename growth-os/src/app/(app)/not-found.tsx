import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-white px-6 py-16 text-center">
      <h2 className="text-lg font-semibold text-navy">Not found</h2>
      <p className="mt-1 text-sm text-muted-foreground">This record doesn&apos;t exist or was removed.</p>
      <Button asChild className="mt-5"><Link href="/">Back to overview</Link></Button>
    </div>
  );
}
