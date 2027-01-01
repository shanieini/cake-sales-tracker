"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRightIcon,
  ChevronLeftIcon,
  PlusIcon,
  SearchIcon,
  UsersIcon,
} from "lucide-react";
import CustomerSheet from "@/components/CustomerSheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatShortDate } from "@/lib/format";
import { useCakeSales, useCustomers } from "@/lib/store";
import { formatCakeAmount, summarizeByCustomer } from "@/lib/summarize";
import { cakeStrings as s } from "@/lib/strings";

/** `/customers`: everyone who orders, biggest spender first. */
export default function CustomersPage() {
  const customers = useCustomers();
  const sales = useCakeSales();
  const [query, setQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);

  const rows = useMemo(() => {
    const summaries = summarizeByCustomer(sales);
    return customers
      .map((customer) => ({ customer, summary: summaries.get(customer.id) }))
      .sort(
        (a, b) =>
          (b.summary?.total ?? 0) - (a.summary?.total ?? 0) ||
          a.customer.name.localeCompare(b.customer.name, "he"),
      );
  }, [customers, sales]);

  const needle = query.trim().toLowerCase();
  const digits = needle.replace(/\D/g, "");
  const visible = rows.filter(
    ({ customer }) =>
      customer.name.toLowerCase().includes(needle) ||
      (digits !== "" && customer.phone?.replace(/\D/g, "").includes(digits)),
  );

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4">
      <div className="flex items-center gap-3">
        <Link
          href="/"
          aria-label={s.backAria}
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-foreground/70 transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowRightIcon className="size-5" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight">
            {s.customersTitle}
          </h1>
          <p className="text-xs text-muted">
            {s.customersCount(customers.length)}
          </p>
        </div>
      </div>

      <Button
        type="button"
        onClick={() => setAddOpen(true)}
        className="h-12 w-full gap-2"
      >
        <PlusIcon className="size-4" />
        {s.addCustomer}
      </Button>

      <CustomerSheet open={addOpen} editing={null} onOpenChange={setAddOpen} />

      {customers.length === 0 ? (
        <Card className="flex-col items-center gap-2 px-4 py-8 text-center shadow-sm">
          <UsersIcon className="size-7 text-muted" aria-hidden />
          <p className="text-sm text-muted">{s.customersEmptyBody}</p>
        </Card>
      ) : (
        <>
          <div className="relative">
            <SearchIcon
              className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <Input
              type="search"
              aria-label={s.customerSearch}
              placeholder={s.customerSearchPlaceholder}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="h-11 bg-card ps-9"
            />
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="px-1 text-xs font-medium tracking-wide text-muted">
              {s.customersByTotal}
            </h2>
            {visible.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">
                {s.customerNoMatch}
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {visible.map(({ customer, summary }) => (
                  <li key={customer.id}>
                    <Link href={`/customers/${customer.id}`} className="block">
                      <Card className="flex-row items-center gap-3 p-3 shadow-sm transition-colors hover:bg-accent/50">
                        <span
                          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-tint text-base font-semibold"
                          aria-hidden
                        >
                          {[...customer.name][0]}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">
                            {customer.name}
                          </span>
                          <span className="block truncate text-xs text-muted">
                            {s.ordersCount(summary?.orders ?? 0)}
                            {summary && ` · ${formatShortDate(summary.lastDate)}`}
                          </span>
                        </span>
                        <span dir="ltr" className="font-semibold tabular-nums">
                          {formatCakeAmount(summary?.total ?? 0)}
                        </span>
                        <ChevronLeftIcon
                          className="size-4 shrink-0 text-muted"
                          aria-hidden
                        />
                      </Card>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
