"use client";

import { useState, type KeyboardEvent } from "react";
import {
  CheckIcon,
  ChevronDownIcon,
  PlusIcon,
  UserRoundIcon,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addCustomer, useCustomers } from "@/lib/store";
import { cakeStrings as s } from "@/lib/strings";
import { cn } from "@/lib/utils";

const ROW =
  "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-start text-base outline-none hover:bg-accent focus-visible:bg-accent";

/**
 * The sale form's optional customer field. Opens in place rather than as a
 * floating popup: it has a text field of its own, and inside a bottom sheet a
 * popup would fight the phone keyboard for the same space. Typing a name
 * that isn't there yet offers to add it, without leaving the sale.
 */
export default function CustomerPicker({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (customerId: string | null) => void;
}) {
  const customers = useCustomers();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = customers.find((customer) => customer.id === value);
  const typed = query.trim();
  const needle = typed.toLowerCase();
  const matches = customers
    .filter((customer) => customer.name.toLowerCase().includes(needle))
    .sort((a, b) => a.name.localeCompare(b.name, "he"));
  const exact = matches.find(
    (customer) => customer.name.toLowerCase() === needle,
  );

  function pick(customerId: string | null) {
    onChange(customerId);
    setOpen(false);
    setQuery("");
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    // Enter here means "this customer", never "submit the sale".
    event.preventDefault();
    if (!typed) return;
    if (exact) pick(exact.id);
    else if (matches.length === 1) pick(matches[0].id);
    else if (matches.length === 0) pick(addCustomer({ name: typed }).id);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="customer">{s.customerOptional}</Label>
      <button
        id="customer"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-11 w-full items-center gap-2 rounded-lg border border-input px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <UserRoundIcon className="size-4 shrink-0" aria-hidden />
        <span className={cn("truncate", !selected && "text-muted")}>
          {selected?.name ?? s.customerPickPlaceholder}
        </span>
        <ChevronDownIcon
          className={cn(
            "ms-auto size-4 shrink-0 text-muted transition-transform",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>

      {open && (
        <div className="flex flex-col gap-1 rounded-lg border border-input p-2">
          <Input
            type="text"
            aria-label={s.customerPickerSearch}
            placeholder={s.customerPickerSearch}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            autoComplete="off"
            enterKeyHint="done"
            className="h-11"
          />
          <ul className="max-h-48 overflow-y-auto">
            {value && !typed && (
              <li>
                <button type="button" onClick={() => pick(null)} className={cn(ROW, "text-muted")}>
                  {s.customerPickerNone}
                </button>
              </li>
            )}
            {matches.map((customer) => (
              <li key={customer.id}>
                <button
                  type="button"
                  onClick={() => pick(customer.id)}
                  className={ROW}
                >
                  <span className="truncate">{customer.name}</span>
                  {customer.id === value && (
                    <CheckIcon className="ms-auto size-4 shrink-0" aria-hidden />
                  )}
                </button>
              </li>
            ))}
          </ul>
          {typed && !exact && (
            <button
              type="button"
              onClick={() => pick(addCustomer({ name: typed }).id)}
              className={cn(ROW, "font-medium")}
            >
              <PlusIcon className="size-4 shrink-0" aria-hidden />
              <span className="truncate">{s.customerPickerAdd(typed)}</span>
            </button>
          )}
          {!typed && (
            <p className="px-3 py-1 text-xs text-muted">
              {s.customerPickerAddHint}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
