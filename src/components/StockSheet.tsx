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
import StockUnitSelect from "@/components/StockUnitSelect";
import { parseQuantity } from "@/lib/stock";
import {
  addStockItem,
  deleteStockItem,
  updateStockItem,
  useCakeExpenses,
  useStock,
  type StockItemInput,
} from "@/lib/store";
import { cakeStrings as s } from "@/lib/strings";
import type { StockItem, StockUnit } from "@/lib/types";

type Props = {
  open: boolean;
  editing: StockItem | null;
  onOpenChange: (open: boolean) => void;
};

/** Add-or-edit form for a stock item, in the same Dialog/Drawer shape as the
 * other forms. Deleting lives here too, out of reach of the +/- buttons. */
export default function StockSheet({ open, editing, onOpenChange }: Props) {
  const isDesktop = useIsDesktop();
  const title = editing ? s.editStock : s.addStock;
  const form = (
    <StockForm
      key={editing?.id ?? "new"}
      editing={editing}
      onDone={() => onOpenChange(false)}
    />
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

function StockForm({
  editing,
  onDone,
}: {
  editing: StockItem | null;
  onDone: () => void;
}) {
  const isDesktop = useIsDesktop();
  const items = useStock();
  // Past purchases were counted in this unit, so changing it would make them
  // (and the price per unit) wrong.
  const unitLocked = useCakeExpenses().some(
    (expense) => editing && expense.stockItemId === editing.id,
  );
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const quantity = parseQuantity(String(data.get("quantity") ?? "").trim());
    const lowAtRaw = String(data.get("lowAt") ?? "").trim();
    const lowAt = parseQuantity(lowAtRaw);

    if (!name) return setError(s.errorStockName);
    const isDuplicate = items.some(
      (item) =>
        item.id !== editing?.id &&
        item.name.toLowerCase() === name.toLowerCase(),
    );
    if (isDuplicate) return setError(s.duplicateStock);
    if (quantity === null) return setError(s.errorStockQuantity);
    if (lowAtRaw && lowAt === null) return setError(s.errorStockLowAt);

    const input: StockItemInput = {
      name,
      quantity,
      // A locked field isn't submitted.
      unit: (data.get("unit") ?? editing?.unit ?? "unit") as StockUnit,
      lowAt: lowAt ?? undefined,
    };
    if (editing) updateStockItem(editing.id, input);
    else addStockItem(input);
    onDone();
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="stockName">{s.stockName}</Label>
        <Input
          id="stockName"
          name="name"
          type="text"
          placeholder={s.stockNamePlaceholder}
          defaultValue={editing?.name ?? ""}
          autoFocus={isDesktop}
          autoComplete="off"
          className="h-11"
        />
      </div>
      <div className="flex gap-2">
        <div className="flex flex-1 flex-col gap-1.5">
          <Label htmlFor="stockQuantity">{s.stockQuantity}</Label>
          <Input
            id="stockQuantity"
            name="quantity"
            type="number"
            inputMode="decimal"
            step="any"
            defaultValue={editing?.quantity ?? ""}
            className="h-11"
          />
        </div>
        <div className="flex flex-1 flex-col gap-1.5">
          <Label htmlFor="stockUnit">{s.stockUnit}</Label>
          <StockUnitSelect
            id="stockUnit"
            defaultValue={editing?.unit}
            disabled={unitLocked}
          />
        </div>
      </div>
      {unitLocked && <p className="text-xs text-muted">{s.stockUnitLocked}</p>}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="stockLowAt">{s.stockLowAt}</Label>
        <Input
          id="stockLowAt"
          name="lowAt"
          type="number"
          inputMode="decimal"
          step="any"
          defaultValue={editing?.lowAt ?? ""}
          className="h-11"
        />
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2 pt-1">
        <Button type="submit" className="h-11 flex-1">
          {editing ? s.saveChanges : s.saveStock}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone} className="h-11">
          {s.cancel}
        </Button>
      </div>
      {editing && (
        <Button
          type="button"
          variant="destructive"
          onClick={() => {
            deleteStockItem(editing.id);
            onDone();
          }}
          className="h-11"
        >
          {s.deleteStock}
        </Button>
      )}
    </form>
  );
}
