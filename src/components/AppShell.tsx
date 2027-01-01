"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3Icon,
  EllipsisIcon,
  HouseIcon,
  PackageIcon,
  PiggyBankIcon,
  PlusIcon,
  ReceiptIcon,
  TagsIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import SaleSheetProvider, {
  useOpenSaleSheet,
} from "@/components/SaleSheetProvider";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { cakeStrings as s } from "@/lib/strings";
import { cn } from "@/lib/utils";

// Pages that don't get a tab of their own. A new page goes here.
const MORE_PAGES: { href: string; label: string; Icon: LucideIcon }[] = [
  { href: "/stock", label: s.stockTitle, Icon: PackageIcon },
  { href: "/expenses", label: s.expensesTitle, Icon: ReceiptIcon },
  { href: "/profit", label: s.profitNavTitle, Icon: PiggyBankIcon },
  { href: "/cakes", label: s.cakesNavTitle, Icon: TagsIcon },
];

/** What every page sits in: the bottom bar, and the sale form its "+" opens. */
export default function AppShell({
  children,
  salePopupEnabled,
}: {
  children: ReactNode;
  salePopupEnabled?: boolean;
}) {
  return (
    <SaleSheetProvider salePopupEnabled={salePopupEnabled}>
      <div className="flex flex-1 flex-col pb-[calc(5rem+env(safe-area-inset-bottom))]">
        {children}
      </div>
      <BottomNav />
    </SaleSheetProvider>
  );
}

const TAB =
  "flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

function BottomNav() {
  const pathname = usePathname() ?? "/";
  const openSaleSheet = useOpenSaleSheet();
  const [moreOpen, setMoreOpen] = useState(false);
  const inMore = MORE_PAGES.some((page) => page.href === pathname);

  function tab(href: string, label: string, Icon: LucideIcon) {
    const active =
      href === "/" ? pathname === "/" : pathname.startsWith(href);
    return (
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(TAB, active ? "font-semibold" : "font-medium text-muted")}
      >
        <Icon className="size-5.5" aria-hidden />
        {label}
      </Link>
    );
  }

  return (
    <>
      <nav
        aria-label={s.navAria}
        className="fixed inset-x-0 bottom-0 z-50 border-t bg-surface pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto flex h-20 max-w-2xl items-center px-2">
          {tab("/", s.navHome, HouseIcon)}
          {tab("/customers", s.customersTitle, UsersIcon)}
          <div className="flex flex-1 justify-center">
            <button
              type="button"
              aria-label={s.logSale}
              onClick={() => openSaleSheet(null)}
              className="flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md transition-transform outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:translate-y-px"
            >
              <PlusIcon className="size-6.5" aria-hidden />
            </button>
          </div>
          {tab("/report", s.navReports, BarChart3Icon)}
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setMoreOpen(true)}
            className={cn(TAB, inMore ? "font-semibold" : "font-medium text-muted")}
          >
            <EllipsisIcon className="size-5.5" aria-hidden />
            {s.navMore}
          </button>
        </div>
      </nav>

      <Drawer open={moreOpen} onOpenChange={setMoreOpen} showSwipeHandle>
        <DrawerContent className="mx-auto max-w-2xl">
          <DrawerHeader>
            <DrawerTitle>{s.navMore}</DrawerTitle>
          </DrawerHeader>
          <ul className="flex flex-col p-3 pb-6">
            {MORE_PAGES.map(({ href, label, Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={pathname === href ? "page" : undefined}
                  onClick={() => setMoreOpen(false)}
                  className="flex h-12 items-center gap-3 rounded-xl px-3 text-base font-medium hover:bg-accent aria-[current=page]:bg-accent"
                >
                  <Icon className="size-4.5 shrink-0" aria-hidden />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </DrawerContent>
      </Drawer>
    </>
  );
}
