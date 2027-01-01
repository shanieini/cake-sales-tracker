import type { StockItem, StockUnit } from "./types";

/** `step` is how much one tap on +/- changes: 1 gram at a time would be
 * useless. */
export const STOCK_UNIT_META: Record<StockUnit, { label: string; step: number }> =
  {
    unit: { label: "יחידות", step: 1 },
    pack: { label: "חבילות", step: 1 },
    kg: { label: "ק״ג", step: 1 },
    g: { label: "גרם", step: 100 },
    l: { label: "ליטר", step: 1 },
    ml: { label: "מ״ל", step: 100 },
  };

export const STOCK_UNITS = Object.keys(STOCK_UNIT_META) as StockUnit[];

export function isLow(item: StockItem): boolean {
  return item.quantity <= (item.lowAt ?? 0);
}

/** The amount after one tap on + (1) or - (-1), never below zero. */
export function stepQuantity(item: StockItem, direction: 1 | -1): number {
  const next = item.quantity + direction * STOCK_UNIT_META[item.unit].step;
  return Math.max(0, Math.round(next * 100) / 100);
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
