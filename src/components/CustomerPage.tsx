"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRightIcon,
  CalculatorIcon,
  CalendarIcon,
  MessageCircleIcon,
  PhoneIcon,
  ReceiptIcon,
  SquarePenIcon,
  StickyNoteIcon,
  Trash2Icon,
  TrendingUpIcon,
  TrophyIcon,
} from "lucide-react";
import CustomerSheet from "@/components/CustomerSheet";
import PaymentMethodBadge from "@/components/PaymentMethodBadge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatShortDate } from "@/lib/format";
import { telUrl, whatsappUrl } from "@/lib/phone";
import {
  deleteCustomer,
  useCakeSales,
  useCustomers,
  useCustomersLoaded,
} from "@/lib/store";
import {
  formatCakeAmount,
  groupSalesByDay,
  saleTotal,
  summarizeByCustomer,
} from "@/lib/summarize";
import { cakeStrings as s } from "@/lib/strings";
import { cn } from "@/lib/utils";

function money(amount: number) {
  return <span dir="ltr">{formatCakeAmount(amount)}</span>;
}

/** `/customers/[id]`: one customer's totals, contact details and orders. */
export default function CustomerPage({ id }: { id: string }) {
  const router = useRouter();
  const customers = useCustomers();
  const loaded = useCustomersLoaded();
  const sales = useCakeSales();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const customer = customers.find((item) => item.id === id);
  const ownSales = useMemo(
    () => sales.filter((sale) => sale.customerId === id),
    [sales, id],
  );
  const summary = useMemo(
    () => summarizeByCustomer(ownSales).get(id),
    [ownSales, id],
  );
  // Same newest-first order as the home page, just without the day headings.
  const history = useMemo(
    () => groupSalesByDay(ownSales).flatMap((group) => group.sales),
    [ownSales],
  );

  function handleDelete() {
    deleteCustomer(id);
    router.replace("/customers");
  }

  const back = (
    <Link
      href="/customers"
      aria-label={s.backAria}
      className="flex size-9 shrink-0 items-center justify-center rounded-full text-foreground/70 transition-colors hover:bg-muted hover:text-foreground"
    >
      <ArrowRightIcon className="size-5" aria-hidden />
    </Link>
  );

  if (!customer) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4">
        {back}
        {loaded && (
          <p className="py-8 text-center text-sm text-muted">
            {s.customerNotFound}
          </p>
        )}
      </div>
    );
  }

  const stats = [
    { label: s.allTime, value: money(summary?.total ?? 0), icon: TrendingUpIcon },
    { label: s.customerOrders, value: summary?.orders ?? 0, icon: ReceiptIcon },
    { label: s.customerAverage, value: money(summary?.average ?? 0), icon: CalculatorIcon },
    {
      label: s.customerLastOrder,
      value: summary ? formatShortDate(summary.lastDate) : "–",
      icon: CalendarIcon,
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4">
      <div className="flex items-center gap-3">
        {back}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-semibold tracking-tight">
            {customer.name}
          </h1>
          {customer.phone && (
            <p className="text-xs text-muted">
              <span dir="ltr">{customer.phone}</span>
            </p>
          )}
        </div>
        <Button
          type="button"
          variant="outline"
          aria-label={s.editCustomer}
          onClick={() => setEditOpen(true)}
          className="size-11"
        >
          <SquarePenIcon />
        </Button>
        <Button
          type="button"
          variant="destructive"
          aria-label={s.deleteCustomer}
          onClick={() => setDeleteOpen(true)}
          className="size-11"
        >
          <Trash2Icon />
        </Button>
      </div>

      <CustomerSheet
        open={editOpen}
        editing={customer}
        onOpenChange={setEditOpen}
      />

      {/* Confirmed, unlike deleting a sale: one tap here would unlink the
          customer's whole history, and there's no undo. */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{s.deleteCustomerTitle(customer.name)}</DialogTitle>
            <DialogDescription>{s.deleteCustomerBody}</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="destructive"
              onClick={handleDelete}
              className="h-11 flex-1"
            >
              {s.deleteCustomerConfirm}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDeleteOpen(false)}
              className="h-11"
            >
              {s.cancel}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {customer.phone && (
        <div className="grid grid-cols-2 gap-3">
          <a
            href={telUrl(customer.phone)}
            className={cn(buttonVariants({ variant: "outline" }), "h-12 gap-2")}
          >
            <PhoneIcon aria-hidden />
            {s.call}
          </a>
          <a
            href={whatsappUrl(customer.phone)}
            target="_blank"
            rel="noreferrer"
            className={cn(buttonVariants({ variant: "outline" }), "h-12 gap-2")}
          >
            <MessageCircleIcon aria-hidden />
            {s.whatsapp}
          </a>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        {stats.map((stat, index) => (
          <Card
            key={stat.label}
            className={cn(
              "gap-1 p-4 shadow-sm",
              index === 0 && "bg-primary text-primary-foreground shadow-md",
            )}
          >
            <div
              className={cn(
                "flex items-center gap-1.5 text-xs font-medium tracking-wide",
                index === 0 ? "opacity-85" : "text-muted",
              )}
            >
              <stat.icon className="size-3.5 shrink-0" aria-hidden />
              {stat.label}
            </div>
            <div className="text-2xl font-bold tracking-tight">{stat.value}</div>
          </Card>
        ))}
      </div>

      {summary?.topSeller && (
        <Card className="flex-row items-center gap-2.5 p-3 shadow-sm">
          <TrophyIcon className="size-4 shrink-0" aria-hidden />
          <p>
            {s.customerFavorite(
              summary.topSeller.cakeType,
              summary.topSeller.quantity,
            )}
          </p>
        </Card>
      )}

      {customer.note && (
        <Card className="flex-row items-start gap-2.5 p-3 shadow-sm">
          <StickyNoteIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p className="min-w-0 break-words whitespace-pre-line">
            {customer.note}
          </p>
        </Card>
      )}

      <div className="flex flex-col gap-2">
        <h2 className="px-1 text-xs font-medium tracking-wide text-muted">
          {s.customerHistory}
        </h2>
        {history.length === 0 ? (
          <Card className="px-4 py-8 text-center shadow-sm">
            <p className="text-sm text-muted">{s.customerNoOrders}</p>
          </Card>
        ) : (
          <Card className="gap-0 py-0 shadow-sm">
            <ul className="divide-y">
              {history.map((sale) => (
                <li key={sale.id} className="flex items-center gap-2.5 p-3">
                  <PaymentMethodBadge method={sale.paymentMethod ?? "cash"} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{sale.cakeType}</div>
                    <div className="text-xs text-muted">
                      {formatShortDate(sale.date)} · {sale.quantity} ×{" "}
                      {money(sale.pricePerUnit)}
                    </div>
                  </div>
                  <span className="font-semibold tabular-nums">
                    {money(saleTotal(sale))}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
