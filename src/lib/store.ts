"use client";

import { useSyncExternalStore } from "react";
import { addQuantity } from "./stock";
import { getSupabaseClient } from "./supabase/client";
import type { CakeExpense, CakeSale, CakeType, Customer, StockItem } from "./types";

function makeId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * A Supabase-backed list, exposed as a `useSyncExternalStore` store (the
 * same shape every store in this app uses) so every reader anywhere in the
 * tree re-renders on any add/update/delete — no prop-drilling, no context
 * provider. Sales, cake types, expenses, customers, and stock are all just "a list of
 * objects with an id" scoped to one Supabase table each, so this one
 * factory covers them all instead of duplicating the fetch/write/
 * subscribe plumbing per list.
 *
 * Row-level security (see `supabase/schema.sql`) scopes every query to the
 * signed-in user, but writes still update the in-memory cache immediately
 * and only roll back if the request actually fails — same "feels instant"
 * behavior the old localStorage-only version had, just with a network
 * round-trip (and a possible rollback) happening behind it now.
 */
function createListStore<T extends { id: string }>(
  table: string,
  toRow: (item: T, userId: string) => Record<string, unknown>,
  fromRow: (row: Record<string, unknown>) => T,
  /** Last chance to adjust an item (or wait for something) before it's sent. */
  beforeWrite: (item: T) => Promise<T> = async (item) => item,
  /** Called once a change is really saved, with the saved item before and
   * after it (`null` for "didn't exist" and "deleted"). */
  onSaved: (before: T | null, after: T | null) => void = () => {},
) {
  let cache: T[] = [];
  let userId: string | null = null;
  let loaded = false;
  const pendingAdds = new Map<string, Promise<boolean>>();
  const pendingUpdates = new Map<
    string,
    { saved: T; count: number; queue: Promise<void> }
  >();
  const listeners = new Set<() => void>();

  function notify() {
    listeners.forEach((listener) => listener());
  }

  function write(items: T[]) {
    cache = items;
    notify();
  }

  async function refresh() {
    const uid = userId;
    if (!uid) {
      write([]);
      return;
    }
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .eq("user_id", uid)
      .order("created_at", { ascending: true });
    // The user may have signed out (or switched accounts) while this was
    // in flight — don't clobber the current cache with a stale response.
    if (userId !== uid) return;
    loaded = true;
    if (error) {
      console.error(`Failed to load ${table}`, error);
      notify();
      return;
    }
    write((data ?? []).map(fromRow));
  }

  /** Called from `auth.ts` (via `setStoresUser`) on every sign-in/out. */
  function setUser(nextUserId: string | null) {
    userId = nextUserId;
    loaded = false;
    if (nextUserId) void refresh();
    else write([]);
  }

  function subscribe(callback: () => void) {
    listeners.add(callback);
    return () => listeners.delete(callback);
  }

  function getSnapshot(): T[] {
    return cache;
  }

  // No server-rendered data here (every read goes through the browser
  // Supabase client), so the server snapshot is always empty; the client
  // re-renders once with the real data right after the initial fetch.
  function getServerSnapshot(): T[] {
    return [];
  }

  function useItems(): T[] {
    return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  }

  /** Whether the first fetch has finished, for pages that must tell "no such
   * item" apart from "not here yet". */
  function useLoaded(): boolean {
    return useSyncExternalStore(
      subscribe,
      () => loaded,
      () => false,
    );
  }

  /** Resolves once an `add()` still in flight for this id settles: `false`
   * if it failed, `true` otherwise (including when nothing is in flight). */
  function whenAdded(id: string): Promise<boolean> {
    return pendingAdds.get(id) ?? Promise.resolve(true);
  }

  /** Changes the cache only, to mirror something the database did itself. */
  function patchCache(patch: (item: T) => T): void {
    write(cache.map(patch));
  }

  function add(input: Omit<T, "id">): T {
    const item = { ...input, id: makeId() } as T;
    write([...cache, item]);
    const uid = userId;
    if (uid) {
      const supabase = getSupabaseClient();
      const save = async () => {
        const saved = await beforeWrite(item);
        const { error } = await supabase.from(table).insert(toRow(saved, uid));
        pendingAdds.delete(item.id);
        if (!error) {
          write(cache.map((existing) => (existing === item ? saved : existing)));
          if (userId === uid) onSaved(null, saved);
          return true;
        }
        console.error(`Failed to save to ${table}`, error);
        write(cache.filter((existing) => existing.id !== item.id));
        return false;
      };
      pendingAdds.set(item.id, save());
    } else {
      onSaved(null, item);
    }
    return item;
  }

  function update(
    id: string,
    input: Partial<Omit<T, "id">> | ((item: T) => Partial<Omit<T, "id">>),
  ): void {
    const before = cache.find((item) => item.id === id);
    if (!before) return;
    const changes = typeof input === "function" ? input(before) : input;
    const updated = { ...before, ...changes };
    write(cache.map((item) => (item.id === id ? updated : item)));
    const uid = userId;
    if (!uid) {
      onSaved(before, updated);
      return;
    }

    // One request at a time per item, in order: tapping a stock item's "+"
    // quickly sends several, and an older one landing last would save the
    // wrong amount.
    const pending = pendingUpdates.get(id) ?? {
      saved: before,
      count: 0,
      queue: Promise.resolve(),
    };
    pendingUpdates.set(id, pending);
    pending.count += 1;
    pending.queue = pending.queue.then(async () => {
      await whenAdded(id);
      const sent = await beforeWrite(updated);
      const { error } = await getSupabaseClient()
        .from(table)
        .update(toRow(sent, uid))
        .eq("id", id);
      if (error) console.error(`Failed to update ${table}`, error);
      else {
        const previous = pending.saved;
        pending.saved = sent;
        if (userId === uid) onSaved(previous, sent);
      }

      pending.count -= 1;
      if (pending.count > 0) return;
      pendingUpdates.delete(id);
      // Back to whatever the database last accepted, for this item only.
      if (error) {
        write(cache.map((item) => (item.id === id ? pending.saved : item)));
      }
    });
  }

  function remove(id: string, onRemoved?: () => void): void {
    const index = cache.findIndex((item) => item.id === id);
    if (index === -1) return;
    const removed = cache[index];
    write(cache.filter((item) => item.id !== id));
    const uid = userId;
    if (!uid) {
      onSaved(removed, null);
      onRemoved?.();
      return;
    }

    const pending = pendingUpdates.get(id);
    void (async () => {
      // Anything still being saved for this item goes first, or it could
      // land after the delete.
      const exists = await whenAdded(id);
      await pending?.queue;
      if (!exists) return;
      const { error } = await getSupabaseClient()
        .from(table)
        .delete()
        .eq("id", id);
      if (userId !== uid) return;
      const saved = pending?.saved ?? removed;
      if (!error) {
        onSaved(saved, null);
        onRemoved?.();
        return;
      }
      console.error(`Failed to delete from ${table}`, error);
      write([...cache.slice(0, index), saved, ...cache.slice(index)]);
    })();
  }

  return {
    useItems,
    useLoaded,
    add,
    update,
    remove,
    whenAdded,
    patchCache,
    setUser,
  };
}

export type CakeSaleInput = Omit<CakeSale, "id" | "createdAt">;

function saleToRow(sale: CakeSale, userId: string): Record<string, unknown> {
  return {
    id: sale.id,
    user_id: userId,
    cake_type: sale.cakeType,
    quantity: sale.quantity,
    price_per_unit: sale.pricePerUnit,
    sale_date: sale.date,
    payment_method: sale.paymentMethod ?? null,
    note: sale.note ?? null,
    created_at: sale.createdAt,
    // Left out unless there's a customer to link (or `null`, to unlink one),
    // so plain sales keep saving even against a database where
    // supabase/add-customers.sql hasn't been run yet.
    ...(sale.customerId !== undefined && { customer_id: sale.customerId }),
  };
}

function rowToSale(row: Record<string, unknown>): CakeSale {
  return {
    id: row.id as string,
    cakeType: row.cake_type as string,
    quantity: row.quantity as number,
    pricePerUnit: Number(row.price_per_unit),
    date: row.sale_date as string,
    paymentMethod:
      (row.payment_method as CakeSale["paymentMethod"]) ?? undefined,
    note: (row.note as string | null) ?? undefined,
    customerId: (row.customer_id as string | null) ?? undefined,
    createdAt: row.created_at as string,
  };
}

export type CustomerInput = Omit<Customer, "id" | "createdAt">;

function customerToRow(
  customer: Customer,
  userId: string,
): Record<string, unknown> {
  return {
    id: customer.id,
    user_id: userId,
    name: customer.name,
    phone: customer.phone ?? null,
    note: customer.note ?? null,
    created_at: customer.createdAt,
  };
}

function rowToCustomer(row: Record<string, unknown>): Customer {
  return {
    id: row.id as string,
    name: row.name as string,
    phone: (row.phone as string | null) ?? undefined,
    note: (row.note as string | null) ?? undefined,
    createdAt: row.created_at as string,
  };
}

const customersStore = createListStore<Customer>(
  "cake_customers",
  customerToRow,
  rowToCustomer,
);

export const useCustomers = customersStore.useItems;
export const useCustomersLoaded = customersStore.useLoaded;

export function addCustomer(input: CustomerInput): Customer {
  return customersStore.add({ ...input, createdAt: new Date().toISOString() });
}

export function updateCustomer(id: string, input: CustomerInput): void {
  customersStore.update(id, input);
}

export function deleteCustomer(id: string): void {
  // The database unlinks the customer's sales itself (`on delete set null`);
  // this mirrors that in the cache, so a later edit of one of those sales
  // doesn't send back an id that no longer exists.
  customersStore.remove(id, () =>
    salesStore.patchCache((sale) =>
      sale.customerId === id ? { ...sale, customerId: undefined } : sale,
    ),
  );
}

const salesStore = createListStore<CakeSale>(
  "cake_sales",
  saleToRow,
  rowToSale,
  // A customer added from inside the sale form may still be on its way to the
  // database when the sale is saved, and the foreign key would reject the
  // sale. Wait for it, and if it failed, keep the sale without the link
  // rather than losing the sale too.
  async (sale) => {
    if (!sale.customerId) return sale;
    const saved = await customersStore.whenAdded(sale.customerId);
    return saved ? sale : { ...sale, customerId: undefined };
  },
);

export const useCakeSales = salesStore.useItems;

export function addCakeSale(input: CakeSaleInput): CakeSale {
  return salesStore.add({ ...input, createdAt: new Date().toISOString() });
}

export function updateCakeSale(id: string, input: CakeSaleInput): void {
  // `createdAt` isn't part of `input`, so the merge in `update()` leaves the
  // original creation time in place — editing a sale doesn't bump it to the
  // top of its day's list.
  salesStore.update(id, input);
}

export function deleteCakeSale(id: string): void {
  salesStore.remove(id);
}

export type CakeTypeInput = Omit<CakeType, "id">;

function typeToRow(type: CakeType, userId: string): Record<string, unknown> {
  return {
    id: type.id,
    user_id: userId,
    name: type.name,
    default_price: type.defaultPrice ?? null,
  };
}

function rowToType(row: Record<string, unknown>): CakeType {
  return {
    id: row.id as string,
    name: row.name as string,
    defaultPrice:
      row.default_price != null ? Number(row.default_price) : undefined,
  };
}

const typesStore = createListStore<CakeType>("cake_types", typeToRow, rowToType);

export const useCakeTypes = typesStore.useItems;
export const addCakeType = (input: CakeTypeInput) => typesStore.add(input);
export const updateCakeType = (id: string, input: CakeTypeInput) =>
  typesStore.update(id, input);
export const deleteCakeType = (id: string) => typesStore.remove(id);

export type CakeExpenseInput = Omit<CakeExpense, "id" | "createdAt">;

function expenseToRow(
  expense: CakeExpense,
  userId: string,
): Record<string, unknown> {
  return {
    id: expense.id,
    user_id: userId,
    description: expense.description,
    category: expense.category,
    amount: expense.amount,
    expense_date: expense.date,
    note: expense.note ?? null,
    created_at: expense.createdAt,
    // Left out unless there's something to link or unlink, like a sale's
    // customer, so plain expenses don't depend on add-stock-purchases.sql.
    ...(expense.stockItemId !== undefined && {
      stock_item_id: expense.stockItemId,
      stock_quantity: expense.stockQuantity ?? null,
    }),
  };
}

function rowToExpense(row: Record<string, unknown>): CakeExpense {
  return {
    id: row.id as string,
    description: row.description as string,
    category: row.category as CakeExpense["category"],
    amount: Number(row.amount),
    date: row.expense_date as string,
    note: (row.note as string | null) ?? undefined,
    stockItemId: (row.stock_item_id as string | null) ?? undefined,
    stockQuantity:
      row.stock_quantity != null ? Number(row.stock_quantity) : undefined,
    createdAt: row.created_at as string,
  };
}

const expensesStore = createListStore<CakeExpense>(
  "cake_expenses",
  expenseToRow,
  rowToExpense,
  // Same as a sale and its new customer: wait for a stock item added from
  // inside the expense form, and keep the expense without it if it failed.
  async (expense) => {
    if (!expense.stockItemId) return expense;
    const saved = await stockStore.whenAdded(expense.stockItemId);
    return saved
      ? expense
      : { ...expense, stockItemId: undefined, stockQuantity: undefined };
  },
  // What was bought goes into stock only once the expense itself is saved,
  // so a failed expense can't leave stock behind. An edit moves only the
  // difference, and a delete takes it back out.
  (before, after) => {
    const changes = new Map<string, number>();
    const count = (expense: CakeExpense | null, sign: 1 | -1) => {
      if (!expense?.stockItemId) return;
      const total = changes.get(expense.stockItemId) ?? 0;
      changes.set(
        expense.stockItemId,
        total + sign * (expense.stockQuantity ?? 0),
      );
    };
    count(before, -1);
    count(after, 1);
    changes.forEach((change, id) => {
      if (change !== 0) {
        stockStore.update(id, (item) => ({
          quantity: addQuantity(item.quantity, change),
        }));
      }
    });
  },
);

export const useCakeExpenses = expensesStore.useItems;

export function addCakeExpense(input: CakeExpenseInput): CakeExpense {
  return expensesStore.add({ ...input, createdAt: new Date().toISOString() });
}

export function updateCakeExpense(id: string, input: CakeExpenseInput): void {
  // Same reasoning as updateCakeSale: createdAt isn't in `input`, so editing
  // an expense doesn't bump it to the top of its day's list.
  expensesStore.update(id, input);
}

export function deleteCakeExpense(id: string): void {
  expensesStore.remove(id);
}

export type StockItemInput = Omit<StockItem, "id" | "createdAt">;

function stockToRow(item: StockItem, userId: string): Record<string, unknown> {
  return {
    id: item.id,
    user_id: userId,
    name: item.name,
    quantity: item.quantity,
    unit: item.unit,
    low_at: item.lowAt ?? null,
    created_at: item.createdAt,
  };
}

function rowToStock(row: Record<string, unknown>): StockItem {
  return {
    id: row.id as string,
    name: row.name as string,
    quantity: Number(row.quantity),
    unit: row.unit as StockItem["unit"],
    lowAt: row.low_at != null ? Number(row.low_at) : undefined,
    createdAt: row.created_at as string,
  };
}

const stockStore = createListStore<StockItem>(
  "cake_stock",
  stockToRow,
  rowToStock,
);

export const useStock = stockStore.useItems;

export function addStockItem(input: StockItemInput): StockItem {
  return stockStore.add({ ...input, createdAt: new Date().toISOString() });
}

export const updateStockItem = (id: string, input: Partial<StockItemInput>) =>
  stockStore.update(id, input);

export function deleteStockItem(id: string): void {
  // Mirrors `on delete set null`, as in `deleteCustomer`. The expenses stay.
  stockStore.remove(id, () =>
    expensesStore.patchCache((expense) =>
      expense.stockItemId === id
        ? { ...expense, stockItemId: undefined, stockQuantity: undefined }
        : expense,
    ),
  );
}

/**
 * Wired up from `auth.ts` on every sign-in/sign-out so each list store
 * fetches (or clears) the right user's rows. Only `auth.ts` should call
 * this — components should use the per-store hooks/actions above.
 */
export function setStoresUser(userId: string | null): void {
  salesStore.setUser(userId);
  typesStore.setUser(userId);
  expensesStore.setUser(userId);
  customersStore.setUser(userId);
  stockStore.setUser(userId);
}
