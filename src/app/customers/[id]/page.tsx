import type { Metadata } from "next";
import CustomerPage from "@/components/CustomerPage";
import { cakeStrings } from "@/lib/strings";

export const metadata: Metadata = {
  title: `${cakeStrings.customersTitle} · ${cakeStrings.title}`,
};

export default async function CustomerRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <div className="flex flex-1 flex-col items-center bg-[radial-gradient(circle_at_top,var(--primary-tint),var(--background)_55%)]">
      <CustomerPage id={id} />
    </div>
  );
}
