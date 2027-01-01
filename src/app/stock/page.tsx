import type { Metadata } from "next";
import StockPage from "@/components/StockPage";
import { cakeStrings } from "@/lib/strings";

export const metadata: Metadata = {
  title: `${cakeStrings.stockTitle} · ${cakeStrings.title}`,
};

export default function StockRoute() {
  return (
    <div className="flex flex-1 flex-col items-center bg-[radial-gradient(circle_at_top,var(--primary-tint),var(--background)_55%)]">
      <StockPage />
    </div>
  );
}
