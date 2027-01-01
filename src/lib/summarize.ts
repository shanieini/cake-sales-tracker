import { CAKE_CURRENCY } from "./strings";
import type { CakeExpense, CakeSale, ExpenseCategory } from "./types";

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Digits of an amount: thousands separated by commas, always two decimals
 * ("1,234.50"). Pinned to en-US rather than the viewer's locale so the
 * separators never flip to "1.234,50" on a device set to another language. */
const AMOUNT_DIGITS = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Formats an amount with the shekel sign prefixed and thousands separated
 * (e.g. "₪1,234.50", "-₪1,234.50" for a negative amount — the minus sign
 * belongs before the currency symbol, not between it and the digits like
 * `${CAKE_CURRENCY}${amount}` would produce ("₪-12.50"), the sole caller
 * (`/profit`'s net figures) is the first ever to pass a negative amount
 * here. Not `Intl.NumberFormat` currency formatting — there's no
 * locale/currency switching here, the symbol is always ₪. */
export function formatCakeAmount(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  return `${sign}${CAKE_CURRENCY}${AMOUNT_DIGITS.format(Math.abs(amount))}`;
}

export function saleTotal(
  sale: Pick<CakeSale, "quantity" | "pricePerUnit">,
): number {
  return round2(sale.quantity * sale.pricePerUnit);
}

/** `YYYY-MM-DD` for a `Date`, in local time — matches what a native
 * `<input type="date">` produces, which is what sale dates are stored as. */
export function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Whole calendar days between two `YYYY-MM-DD` strings, `to - from`.
 * Parsed as UTC midnight on both sides purely as a stable epoch to diff —
 * these are calendar days, not instants, so this stays correct across DST. */
function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.UTC(...parseIsoParts(fromIso));
  const to = Date.UTC(...parseIsoParts(toIso));
  return Math.round((to - from) / 86_400_000);
}

function parseIsoParts(iso: string): [number, number, number] {
  const [year, month, day] = iso.split("-").map(Number);
  return [year, (month || 1) - 1, day || 1];
}

export type TopSeller = { cakeType: string; quantity: number };

/** The cake type with the most units in a `cakeType → quantity` tally, ties
 * broken by whichever was tallied first. Shared by the all-time summary and
 * the per-month/per-year rollups below, so "best seller" means the same
 * thing (most units, not most revenue) everywhere it's shown. */
function topSellerFrom(quantityByType: Map<string, number>): TopSeller | null {
  let topSeller: TopSeller | null = null;
  for (const [cakeType, quantity] of quantityByType) {
    if (!topSeller || quantity > topSeller.quantity) {
      topSeller = { cakeType, quantity };
    }
  }
  return topSeller;
}

export type CakeSummary = {
  todayRevenue: number;
  todayCount: number;
  weekRevenue: number;
  monthRevenue: number;
  allTimeRevenue: number;
  allTimeCount: number;
  topSeller: TopSeller | null;
};

/**
 * Rolls sales up into the headline numbers the dashboard shows.
 * "This week" is a trailing 7-day window ending today (not Mon–Sun), since a
 * baker checking Tuesday cares about the last 7 days of business, not a
 * partial week. "This month" is the calendar month `today` falls in.
 */
export function summarizeCakeSales(
  sales: CakeSale[],
  today: Date = new Date(),
): CakeSummary {
  const todayIso = toIsoDate(today);
  const [todayYear, todayMonth] = parseIsoParts(todayIso);

  let todayRevenue = 0;
  let todayCount = 0;
  let weekRevenue = 0;
  let monthRevenue = 0;
  let allTimeRevenue = 0;
  let allTimeCount = 0;
  const quantityByType = new Map<string, number>();

  for (const sale of sales) {
    const total = saleTotal(sale);
    allTimeRevenue += total;
    allTimeCount += sale.quantity;
    quantityByType.set(
      sale.cakeType,
      (quantityByType.get(sale.cakeType) ?? 0) + sale.quantity,
    );

    if (sale.date === todayIso) {
      todayRevenue += total;
      todayCount += sale.quantity;
    }

    const daysAgo = daysBetween(sale.date, todayIso);
    if (daysAgo >= 0 && daysAgo < 7) {
      weekRevenue += total;
    }

    const [saleYear, saleMonth] = parseIsoParts(sale.date);
    if (saleYear === todayYear && saleMonth === todayMonth) {
      monthRevenue += total;
    }
  }

  return {
    todayRevenue: round2(todayRevenue),
    todayCount,
    weekRevenue: round2(weekRevenue),
    monthRevenue: round2(monthRevenue),
    allTimeRevenue: round2(allTimeRevenue),
    allTimeCount,
    topSeller: topSellerFrom(quantityByType),
  };
}

/** Groups anything date-stamped by day, most recent day first; within a day,
 * most recently logged first. Shared by sales and expenses below — both are
 * just "a list of dated rows", so one generic covers the grouping/sorting
 * for each instead of duplicating it. */
function groupByDay<T extends { date: string; createdAt: string }>(
  items: T[],
): { date: string; items: T[] }[] {
  const byDate = new Map<string, T[]>();
  for (const item of items) {
    const existing = byDate.get(item.date);
    if (existing) existing.push(item);
    else byDate.set(item.date, [item]);
  }

  return [...byDate.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, dayItems]) => ({
      date,
      items: [...dayItems].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    }));
}

export function groupSalesByDay(
  sales: CakeSale[],
): { date: string; sales: CakeSale[] }[] {
  return groupByDay(sales).map(({ date, items }) => ({ date, sales: items }));
}

export function groupExpensesByDay(
  expenses: CakeExpense[],
): { date: string; expenses: CakeExpense[] }[] {
  return groupByDay(expenses).map(({ date, items }) => ({
    date,
    expenses: items,
  }));
}

export type PeriodSummary = {
  /** `"2026-08"` for a month, `"2026"` for a year — sorts correctly as a
   * plain string, which is also why it doubles as the React key. */
  key: string;
  label: string;
  revenue: number;
  count: number;
  topSeller: TopSeller | null;
};

function summarizeByPeriod(
  sales: CakeSale[],
  keyOf: (isoDate: string) => string,
  labelOf: (key: string) => string,
): PeriodSummary[] {
  const byKey = new Map<
    string,
    { revenue: number; count: number; quantityByType: Map<string, number> }
  >();
  for (const sale of sales) {
    const key = keyOf(sale.date);
    const entry = byKey.get(key) ?? {
      revenue: 0,
      count: 0,
      quantityByType: new Map<string, number>(),
    };
    entry.revenue += saleTotal(sale);
    entry.count += sale.quantity;
    entry.quantityByType.set(
      sale.cakeType,
      (entry.quantityByType.get(sale.cakeType) ?? 0) + sale.quantity,
    );
    byKey.set(key, entry);
  }

  return [...byKey.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, { revenue, count, quantityByType }]) => ({
      key,
      label: labelOf(key),
      revenue: round2(revenue),
      count,
      topSeller: topSellerFrom(quantityByType),
    }));
}

/** `"2026-08"` → "אוג׳ 2026" (or the equivalent for `localeTag`). Parsed as
 * UTC noon on the 1st, same reasoning as `formatDay`: a calendar month, not
 * an instant. */
export function formatMonthLabel(monthKey: string, localeTag = "he-IL"): string {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(Date.UTC(year || 1970, (month || 1) - 1, 1));
  try {
    return new Intl.DateTimeFormat(localeTag, {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(date);
  } catch {
    return monthKey;
  }
}

/** Revenue and cakes sold, one entry per calendar month that has at least
 * one sale, oldest first. */
export function summarizeByMonth(sales: CakeSale[]): PeriodSummary[] {
  return summarizeByPeriod(
    sales,
    (isoDate) => isoDate.slice(0, 7),
    (key) => formatMonthLabel(key),
  );
}

/** Revenue and cakes sold, one entry per calendar year that has at least one
 * sale, oldest first. */
export function summarizeByYear(sales: CakeSale[]): PeriodSummary[] {
  return summarizeByPeriod(
    sales,
    (isoDate) => isoDate.slice(0, 4),
    (key) => key,
  );
}

export type CakeTypeSummary = {
  cakeType: string;
  quantity: number;
  revenue: number;
};

/**
 * Units sold and revenue per cake type, most units first — same ranking
 * `topSellerFrom` uses for "best seller", just for the whole menu instead
 * of only the winner, so a baker can see every cake ranked against every
 * other one, not just which single cake is on top. Only cake types with at
 * least one sale appear, mirroring `byCategory` on the expense side. All
 * sales in, no date filtering — this is a menu-wide ranking, not tied to
 * the month/year view the rest of the report page toggles between.
 */
export function summarizeByCakeType(sales: CakeSale[]): CakeTypeSummary[] {
  const byType = new Map<string, { quantity: number; revenue: number }>();
  for (const sale of sales) {
    const entry = byType.get(sale.cakeType) ?? { quantity: 0, revenue: 0 };
    entry.quantity += sale.quantity;
    entry.revenue += saleTotal(sale);
    byType.set(sale.cakeType, entry);
  }

  return [...byType.entries()]
    .map(([cakeType, { quantity, revenue }]) => ({
      cakeType,
      quantity,
      revenue: round2(revenue),
    }))
    .sort((a, b) => b.quantity - a.quantity);
}

export type CustomerSummary = {
  total: number;
  /** Number of sales, not cakes: one sale of 3 cakes is one order. */
  orders: number;
  average: number;
  /** `YYYY-MM-DD` of the most recent sale. */
  lastDate: string;
  topSeller: TopSeller | null;
};

/** Every customer's totals, keyed by customer id. Customers with no sales
 * aren't in the map, and neither are sales with no customer. */
export function summarizeByCustomer(
  sales: CakeSale[],
): Map<string, CustomerSummary> {
  const salesByCustomer = new Map<string, CakeSale[]>();
  for (const sale of sales) {
    if (!sale.customerId) continue;
    const own = salesByCustomer.get(sale.customerId);
    if (own) own.push(sale);
    else salesByCustomer.set(sale.customerId, [sale]);
  }

  const summaries = new Map<string, CustomerSummary>();
  for (const [customerId, own] of salesByCustomer) {
    const quantityByType = new Map<string, number>();
    let total = 0;
    let lastDate = "";
    for (const sale of own) {
      total += saleTotal(sale);
      if (sale.date > lastDate) lastDate = sale.date;
      quantityByType.set(
        sale.cakeType,
        (quantityByType.get(sale.cakeType) ?? 0) + sale.quantity,
      );
    }
    summaries.set(customerId, {
      total: round2(total),
      orders: own.length,
      average: round2(total / own.length),
      lastDate,
      topSeller: topSellerFrom(quantityByType),
    });
  }
  return summaries;
}

export type ProfitPeriodSummary = {
  /** `"2026-08"` for a month, `"2026"` for a year — same convention as
   * `PeriodSummary.key`. */
  key: string;
  label: string;
  revenue: number;
  expenses: number;
  /** `revenue - expenses`. Can be negative — a month can cost more than it
   * brought in, and that's exactly the case this page exists to surface. */
  net: number;
};

/**
 * Net profit per period — revenue and expenses matched up by the same
 * period key and subtracted, month-by-month or year-by-year rather than
 * apportioning shared costs (rent, equipment) across individual cakes,
 * which the README flags as the open question that kept this feature
 * unbuilt until it was actually asked for. A period appears here if it has
 * *either* a sale or an expense, not just sales like `summarizeByPeriod` —
 * an expense-only month (bought flour, sold nothing yet) is a real month
 * with a real (negative) net, not a gap.
 */
function summarizeProfitByPeriod(
  sales: CakeSale[],
  expenses: CakeExpense[],
  keyOf: (isoDate: string) => string,
  labelOf: (key: string) => string,
): ProfitPeriodSummary[] {
  const byKey = new Map<string, { revenue: number; expenses: number }>();

  for (const sale of sales) {
    const key = keyOf(sale.date);
    const entry = byKey.get(key) ?? { revenue: 0, expenses: 0 };
    entry.revenue += saleTotal(sale);
    byKey.set(key, entry);
  }
  for (const expense of expenses) {
    const key = keyOf(expense.date);
    const entry = byKey.get(key) ?? { revenue: 0, expenses: 0 };
    entry.expenses += expense.amount;
    byKey.set(key, entry);
  }

  return [...byKey.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, { revenue, expenses: expenseTotal }]) => ({
      key,
      label: labelOf(key),
      revenue: round2(revenue),
      expenses: round2(expenseTotal),
      net: round2(revenue - expenseTotal),
    }));
}

/** Net profit, one entry per calendar month with at least one sale or
 * expense, oldest first. */
export function summarizeProfitByMonth(
  sales: CakeSale[],
  expenses: CakeExpense[],
): ProfitPeriodSummary[] {
  return summarizeProfitByPeriod(
    sales,
    expenses,
    (isoDate) => isoDate.slice(0, 7),
    (key) => formatMonthLabel(key),
  );
}

/** Net profit, one entry per calendar year with at least one sale or
 * expense, oldest first. */
export function summarizeProfitByYear(
  sales: CakeSale[],
  expenses: CakeExpense[],
): ProfitPeriodSummary[] {
  return summarizeProfitByPeriod(
    sales,
    expenses,
    (isoDate) => isoDate.slice(0, 4),
    (key) => key,
  );
}

export type ExpenseSummary = {
  todayTotal: number;
  weekTotal: number;
  monthTotal: number;
  allTimeTotal: number;
  /** Largest first. Only categories with at least one expense appear. */
  byCategory: { category: ExpenseCategory; total: number }[];
};

/** Same today/last-7-days/this-month/all-time rollup as
 * `summarizeCakeSales`, for spend instead of revenue, plus a category
 * breakdown (all-time) — expense categories are fixed, so there's no "top
 * category" concept to compute the way there's a top *seller*; the reader
 * just wants to see where the money went, largest first. */
export function summarizeCakeExpenses(
  expenses: CakeExpense[],
  today: Date = new Date(),
): ExpenseSummary {
  const todayIso = toIsoDate(today);
  const [todayYear, todayMonth] = parseIsoParts(todayIso);

  let todayTotal = 0;
  let weekTotal = 0;
  let monthTotal = 0;
  let allTimeTotal = 0;
  const totalByCategory = new Map<ExpenseCategory, number>();

  for (const expense of expenses) {
    allTimeTotal += expense.amount;
    totalByCategory.set(
      expense.category,
      (totalByCategory.get(expense.category) ?? 0) + expense.amount,
    );

    if (expense.date === todayIso) todayTotal += expense.amount;

    const daysAgo = daysBetween(expense.date, todayIso);
    if (daysAgo >= 0 && daysAgo < 7) weekTotal += expense.amount;

    const [expenseYear, expenseMonth] = parseIsoParts(expense.date);
    if (expenseYear === todayYear && expenseMonth === todayMonth) {
      monthTotal += expense.amount;
    }
  }

  const byCategory = [...totalByCategory.entries()]
    .map(([category, total]) => ({ category, total: round2(total) }))
    .sort((a, b) => b.total - a.total);

  return {
    todayTotal: round2(todayTotal),
    weekTotal: round2(weekTotal),
    monthTotal: round2(monthTotal),
    allTimeTotal: round2(allTimeTotal),
    byCategory,
  };
}
