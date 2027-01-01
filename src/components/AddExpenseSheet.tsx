"use client";

import { useState, type FormEvent } from "react";
import { PackageIcon } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import NamePicker from "@/components/NamePicker";
import StockUnitSelect from "@/components/StockUnitSelect";
import DateField from "@/components/DateField";
import ExpenseCategoryBadge from "@/components/ExpenseCategoryBadge";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_META,
} from "@/lib/expense-categories";
import { cakeStrings as s } from "@/lib/strings";
import { toIsoDate } from "@/lib/summarize";
import {
  isStockCategory,
  parseQuantity,
  purchasesByItem,
  STOCK_UNIT_META,
} from "@/lib/stock";
import {
  addStockItem,
  useCakeExpenses,
  useStock,
  type CakeExpenseInput,
} from "@/lib/store";
import type {
  CakeExpense,
  ExpenseCategory,
  StockItem,
  StockUnit,
} from "@/lib/types";

type Props = {
  open: boolean;
  editing: CakeExpense | null;
  /** A stock item to start a new expense with, already picked. */
  buying?: StockItem | null;
  onOpenChange: (open: boolean) => void;
  onSave: (input: CakeExpenseInput) => void;
};

/** Add-or-edit form for an expense. What's bought can go straight into stock:
 * the store adds it once the expense is saved. */
export default function AddExpenseSheet({
  open,
  editing,
  buying = null,
  onOpenChange,
  onSave,
}: Props) {
  const isDesktop = useIsDesktop();
  const title = editing ? s.editExpense : s.logExpense;
  const form = (
    <ExpenseForm
      // So the defaults start over when the target changes.
      key={editing?.id ?? buying?.id ?? "new"}
      editing={editing}
      buying={buying}
      onDone={() => onOpenChange(false)}
      onSave={onSave}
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

/** An item from the list, or the name of one to create on save. */
type StockPick = { id: string } | { newName: string } | null;

function ExpenseForm({
  editing,
  buying,
  onDone,
  onSave,
}: {
  editing: CakeExpense | null;
  buying: StockItem | null;
  onDone: () => void;
  onSave: (input: CakeExpenseInput) => void;
}) {
  const isDesktop = useIsDesktop();
  const stock = useStock();
  const expenses = useCakeExpenses();
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<ExpenseCategory>(
    editing?.category ??
      (buying && purchasesByItem(expenses).get(buying.id)?.last.category) ??
      "ingredients",
  );
  const [pick, setPick] = useState<StockPick>(() => {
    const id = editing?.stockItemId ?? buying?.id;
    return id ? { id } : null;
  });
  const canStock = isStockCategory(category);
  const newName = pick && "newName" in pick ? pick.newName : undefined;
  const pickedItem =
    pick && "id" in pick
      ? stock.find((item) => item.id === pick.id)
      : undefined;
  const pickedName = newName ?? pickedItem?.name;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    // Buying something from stock already says what it's for.
    const description =
      String(data.get("description") ?? "").trim() ||
      (canStock && pickedName) ||
      "";
    const amount = Number(data.get("amount"));
    const date = String(data.get("date") ?? "");
    const note = String(data.get("note") ?? "").trim();

    if (!description) return setError(s.errorExpenseDescription);
    if (!Number.isFinite(amount) || amount <= 0) {
      return setError(s.errorExpenseAmount);
    }
    if (!date) return setError(s.errorDate);

    const goesToStock = canStock && pickedName !== undefined;
    const stockQuantity = parseQuantity(
      String(data.get("stockQuantity") ?? "").trim(),
    );
    if (goesToStock && !stockQuantity) return setError(s.errorStockBought);
    let stockItemId = pickedItem?.id;
    if (goesToStock && newName !== undefined) {
      // Starts at zero: saving the expense is what fills it.
      const unit = (data.get("unit") ?? "unit") as StockUnit;
      stockItemId = addStockItem({ name: newName, quantity: 0, unit }).id;
    }

    setError(null);
    onSave({
      description,
      category,
      amount,
      date,
      note: note || undefined,
      ...(goesToStock
        ? { stockItemId, stockQuantity }
        : editing?.stockItemId
          ? { stockItemId: null, stockQuantity: null }
          : {}),
    });
    onDone();
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="description">{s.expenseDescription}</Label>
        <Input
          id="description"
          type="text"
          name="description"
          placeholder={
            (canStock && pickedName) || s.expenseDescriptionPlaceholder
          }
          defaultValue={editing?.description ?? ""}
          autoFocus={isDesktop}
          className="h-11"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="category">{s.expenseCategory}</Label>
        <Select
          name="category"
          value={category}
          onValueChange={(value) => setCategory(value as ExpenseCategory)}
          items={EXPENSE_CATEGORIES.map((category) => ({
            value: category,
            label: EXPENSE_CATEGORY_META[category].label,
          }))}
        >
          <SelectTrigger id="category" className="h-11 w-full text-base">
            <SelectValue>
              {(value: ExpenseCategory) => (
                <>
                  <ExpenseCategoryBadge category={value} />
                  {EXPENSE_CATEGORY_META[value].label}
                </>
              )}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {EXPENSE_CATEGORIES.map((category) => (
              <SelectItem key={category} value={category}>
                <ExpenseCategoryBadge category={category} />
                {EXPENSE_CATEGORY_META[category].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex gap-2">
        <div className="flex flex-1 flex-col gap-1.5">
          <Label htmlFor="amount">{s.expenseAmount}</Label>
          <Input
            id="amount"
            type="number"
            name="amount"
            inputMode="decimal"
            min="0"
            step="0.01"
            defaultValue={editing?.amount ?? ""}
            className="h-11"
          />
        </div>
        <div className="flex flex-1 flex-col gap-1.5">
          <Label htmlFor="date">{s.date}</Label>
          <DateField
            id="date"
            name="date"
            placeholder={s.selectDate}
            defaultValue={editing?.date ?? toIsoDate(new Date())}
            className="h-11"
          />
        </div>
      </div>
      {canStock && (
        <NamePicker
          id="stockItem"
          label={s.stockPickOptional}
          Icon={PackageIcon}
          placeholder={s.stockPickPlaceholder}
          noneLabel={s.stockPickerNone}
          addHint={s.stockPickerAddHint}
          options={stock}
          value={pickedItem?.id ?? null}
          pickedName={newName}
          onPick={(id) => setPick(id ? { id } : null)}
          onAdd={(name) => setPick({ newName: name })}
        />
      )}
      {canStock && pickedName !== undefined && (
        <div className="flex gap-2">
          <div className="flex flex-1 flex-col gap-1.5">
            <Label htmlFor="stockQuantity">
              {s.stockBoughtQuantity(
                pickedItem && STOCK_UNIT_META[pickedItem.unit].label,
              )}
            </Label>
            <Input
              id="stockQuantity"
              type="number"
              name="stockQuantity"
              inputMode="decimal"
              step="any"
              defaultValue={editing?.stockQuantity ?? ""}
              className="h-11"
            />
          </div>
          {newName !== undefined && (
            <div className="flex flex-1 flex-col gap-1.5">
              <Label htmlFor="stockUnit">{s.stockUnit}</Label>
              <StockUnitSelect id="stockUnit" />
            </div>
          )}
        </div>
      )}
      <Textarea
        name="note"
        placeholder={s.noteOptional}
        defaultValue={editing?.note ?? ""}
        rows={2}
        className="resize-none"
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2 pt-1">
        <Button type="submit" className="h-11 flex-1">
          {editing ? s.saveChanges : s.addExpense}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone} className="h-11">
          {s.cancel}
        </Button>
      </div>
    </form>
  );
}
