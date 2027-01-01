import type { Metadata } from "next";
import CustomersPage from "@/components/CustomersPage";
import { cakeStrings } from "@/lib/strings";

export const metadata: Metadata = {
  title: `${cakeStrings.customersTitle} · ${cakeStrings.title}`,
};

export default function CustomersRoute() {
  return (
    <div className="flex flex-1 flex-col items-center bg-[radial-gradient(circle_at_top,var(--primary-tint),var(--background)_55%)]">
      <CustomersPage />
    </div>
  );
}
