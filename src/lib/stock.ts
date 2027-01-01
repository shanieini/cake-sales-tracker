import type { CakeExpense, StockItem, StockUnit } from "./types";

/** `step` is how much one tap on +/- changes: 1 gram at a time would be
 * useless. Prices are shown per step too, and `per` says so. */
export const STOCK_UNIT_META: Record<
  StockUnit,
  { label: string; step: number; per: string }
> = {
  unit: { label: "יחידות", step: 1, per: "ליחידה" },
  pack: { label: "חבילות", step: 1, per: "לחבילה" },
  kg: { label: "ק״ג", step: 1, per: "לק״ג" },
  g: { label: "גרם", step: 100, per: "ל-100 גרם" },
  l: { label: "ליטר", step: 1, per: "לליטר" },
  ml: { label: "מ״ל", step: 100, per: "ל-100 מ״ל" },
};

export const STOCK_UNITS = Object.keys(STOCK_UNIT_META) as StockUnit[];

export function isLow(item: StockItem): boolean {
  return item.quantity <= (item.lowAt ?? 0);
}

/** The amount after one tap on + (1) or - (-1), never below zero. */
export function stepQuantity(item: StockItem, direction: 1 | -1): number {
  return addQuantity(
    item.quantity,
    direction * STOCK_UNIT_META[item.unit].step,
  );
}

/** Two decimals, as stored, and never below zero. */
export function addQuantity(quantity: number, change: number): number {
  return Math.max(0, Math.round((quantity + change) * 100) / 100);
}

/** `null` for a typed amount that isn't a number of zero or more. */
export function parseQuantity(raw: string): number | null {
  const value = Number(raw);
  if (!raw || !Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100) / 100;
}

/** "1,500" or "2.5": up to two decimals, and none when it's whole. */
export function formatQuantity(quantity: number): string {
  return quantity.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/** What needs buying first, then by name. */
export function sortStock(items: StockItem[]): StockItem[] {
  return [...items].sort(
    (a, b) =>
      Number(isLow(b)) - Number(isLow(a)) || a.name.localeCompare(b.name, "he"),
  );
}

/** The expense categories that can go into stock. */
export function isStockCategory(category: CakeExpense["category"]): boolean {
  return category === "ingredients" || category === "packaging";
}

/** What was paid for each stock item, by item id. */
export function purchasesByItem(
  expenses: CakeExpense[],
): Map<string, { last: CakeExpense; total: number }> {
  const result = new Map<string, { last: CakeExpense; total: number }>();
  for (const expense of expenses) {
    if (!expense.stockItemId || !expense.stockQuantity) continue;
    const entry = result.get(expense.stockItemId);
    const isLast =
      !entry ||
      expense.date > entry.last.date ||
      (expense.date === entry.last.date &&
        expense.createdAt > entry.last.createdAt);
    result.set(expense.stockItemId, {
      last: isLast ? expense : entry.last,
      total: (entry?.total ?? 0) + expense.amount,
    });
  }
  return result;
}

/** What one step of the item's unit cost in that purchase. */
export function pricePerStep(item: StockItem, purchase: CakeExpense): number {
  return (
    (purchase.amount / (purchase.stockQuantity ?? 1)) *
    STOCK_UNIT_META[item.unit].step
  );
}

/** "10 ק״ג" */
export function formatAmount(quantity: number, unit: StockUnit): string {
  return `${formatQuantity(quantity)} ${STOCK_UNIT_META[unit].label}`;
}
