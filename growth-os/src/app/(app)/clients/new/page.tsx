import { PageHeader } from "@/components/page-header";
import { ClientForm } from "@/components/clients/client-form";

export const metadata = { title: "New client" };

export default function NewClientPage() {
  return (
    <>
      <PageHeader title="New client" description="Capture the business context first — every recommendation depends on it." />
      <ClientForm />
    </>
  );
}
