"use client";

import { useState, type FormEvent } from "react";
import { useIsDesktop } from "@/hooks/use-is-desktop";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { isValidPhone } from "@/lib/phone";
import {
  addCustomer,
  updateCustomer,
  useCustomers,
  type CustomerInput,
} from "@/lib/store";
import { cakeStrings as s } from "@/lib/strings";
import type { Customer } from "@/lib/types";

type Props = {
  open: boolean;
  editing: Customer | null;
  onOpenChange: (open: boolean) => void;
};

/** Add-or-edit form for a customer, in the same Dialog/Drawer shape as the
 * other forms. */
export default function CustomerSheet({ open, editing, onOpenChange }: Props) {
  const isDesktop = useIsDesktop();
  const title = editing ? s.editCustomer : s.addCustomer;
  // Unmounted while closed, so every open starts from the saved values.
  const form = open && (
    <CustomerForm editing={editing} onDone={() => onOpenChange(false)} />
  );

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          {form}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </DrawerHeader>
        <div className="max-h-[80vh] overflow-y-auto p-4 pt-2">{form}</div>
      </DrawerContent>
    </Drawer>
  );
}

function CustomerForm({
  editing,
  onDone,
}: {
  editing: Customer | null;
  onDone: () => void;
}) {
  const isDesktop = useIsDesktop();
  const customers = useCustomers();
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();
    const note = String(data.get("note") ?? "").trim();

    if (!name) return setError(s.errorCustomerName);
    // The sale form picks customers by name, so two identical ones couldn't
    // be told apart there.
    const isDuplicate = customers.some(
      (customer) =>
        customer.id !== editing?.id &&
        customer.name.toLowerCase() === name.toLowerCase(),
    );
    if (isDuplicate) return setError(s.duplicateCustomer);
    if (phone && !isValidPhone(phone)) return setError(s.errorCustomerPhone);

    const input: CustomerInput = {
      name,
      phone: phone || undefined,
      note: note || undefined,
    };
    if (editing) updateCustomer(editing.id, input);
    else addCustomer(input);
    onDone();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="customerName">{s.customerName}</Label>
        <Input
          id="customerName"
          name="name"
          type="text"
          placeholder={s.customerNamePlaceholder}
          defaultValue={editing?.name ?? ""}
          autoFocus={isDesktop}
          autoComplete="off"
          className="h-11"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="customerPhone">{s.customerPhone}</Label>
        <Input
          id="customerPhone"
          name="phone"
          type="tel"
          dir="ltr"
          defaultValue={editing?.phone ?? ""}
          autoComplete="off"
          className="h-11 text-right"
        />
      </div>
      <Textarea
        name="note"
        aria-label={s.noteOptional}
        placeholder={s.noteOptional}
        defaultValue={editing?.note ?? ""}
        rows={2}
        className="resize-none"
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2 pt-1">
        <Button type="submit" className="h-11 flex-1">
          {editing ? s.saveChanges : s.saveCustomer}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone} className="h-11">
          {s.cancel}
        </Button>
      </div>
    </form>
  );
}
