import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import {
  addCakeExpense,
  addCakeSale,
  addCustomer,
  addStockItem,
  deleteCakeExpense,
  deleteCustomer,
  setStoresUser,
  updateStockItem,
  useCakeSales,
  useStock,
} from "./store";

type Call = { table: string; row: Record<string, unknown> };
const calls: Call[] = [];
const failInserts = new Set<string>();
let settleCustomer: (result: { error: unknown }) => void = () => {};

const updates: Record<string, unknown>[] = [];
const settleUpdates: ((result: { error: unknown }) => void)[] = [];

vi.mock("./supabase/client", () => ({
  getSupabaseClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({ order: async () => ({ data: [], error: null }) }),
      }),
      insert: (row: Record<string, unknown>) => {
        calls.push({ table, row });
        if (failInserts.has(table)) {
          return Promise.resolve({ error: { message: "offline" } });
        }
        if (table !== "cake_customers") return Promise.resolve({ error: null });
        return new Promise((resolve) => (settleCustomer = resolve));
      },
      update: (row: Record<string, unknown>) => ({
        eq: () => {
          updates.push(row);
          return new Promise((resolve) => settleUpdates.push(resolve));
        },
      }),
      delete: () => ({ eq: async () => ({ error: null }) }),
    }),
  }),
}));

const sale = { cakeType: "Lemon", quantity: 1, pricePerUnit: 10, date: "2026-08-10" };
const saleCalls = () => calls.filter((call) => call.table === "cake_sales");

async function signIn() {
  setStoresUser("u1");
  await new Promise((resolve) => setTimeout(resolve));
}

afterEach(() => {
  setStoresUser(null);
  calls.length = 0;
  failInserts.clear();
  updates.length = 0;
  settleUpdates.length = 0;
  vi.restoreAllMocks();
});

describe("linking a sale to a customer", () => {
  it("leaves customer_id out of a sale with no customer", async () => {
    await signIn();
    addCakeSale(sale);
    await waitFor(() => expect(saleCalls()).toHaveLength(1));
    expect(saleCalls()[0].row).not.toHaveProperty("customer_id");
  });

  it("holds the sale back until its new customer is saved", async () => {
    await signIn();
    const customer = addCustomer({ name: "Noa" });
    addCakeSale({ ...sale, customerId: customer.id });
    await new Promise((resolve) => setTimeout(resolve));
    expect(saleCalls()).toHaveLength(0);

    settleCustomer({ error: null });
    await waitFor(() => expect(saleCalls()).toHaveLength(1));
    expect(saleCalls()[0].row.customer_id).toBe(customer.id);
  });

  it("still saves the sale, unlinked, if the customer couldn't be saved", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await signIn();
    const customer = addCustomer({ name: "Noa" });
    addCakeSale({ ...sale, customerId: customer.id });
    await new Promise((resolve) => setTimeout(resolve));
    settleCustomer({ error: { message: "no table" } });
    await waitFor(() => expect(saleCalls()).toHaveLength(1));
    expect(saleCalls()[0].row).not.toHaveProperty("customer_id");
  });

  it("keeps a deleted customer's sales, without the link", async () => {
    await signIn();
    const customer = addCustomer({ name: "Noa" });
    await new Promise((resolve) => setTimeout(resolve));
    settleCustomer({ error: null });
    addCakeSale({ ...sale, customerId: customer.id });
    const { result } = renderHook(() => useCakeSales());
    deleteCustomer(customer.id);
    await waitFor(() => expect(result.current[0].customerId).toBeUndefined());
    expect(result.current).toHaveLength(1);
  });
});

describe("quick updates to one item", () => {
  it("sends them one at a time, and on failure goes back to the last saved one", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await signIn();
    const { result } = renderHook(() => useStock());
    const item = addStockItem({ name: "Flour", quantity: 1, unit: "kg" });
    updateStockItem(item.id, { quantity: 2 });
    updateStockItem(item.id, { quantity: 3 });
    await waitFor(() => expect(updates).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve));
    expect(updates.map((row) => row.quantity)).toEqual([2]);

    settleUpdates[0]({ error: null });
    await waitFor(() => expect(updates.map((row) => row.quantity)).toEqual([2, 3]));
    expect(result.current[0].quantity).toBe(3);
    settleUpdates[1]({ error: { message: "offline" } });
    await waitFor(() => expect(result.current[0].quantity).toBe(2));
  });
});

describe("an expense that buys stock", () => {
  const expense = {
    description: "Flour",
    category: "ingredients" as const,
    amount: 50,
    date: "2026-12-01",
  };
  const settled = () => new Promise((resolve) => setTimeout(resolve, 5));

  it("fills stock only after it's saved, and empties it on delete", async () => {
    await signIn();
    const { result } = renderHook(() => useStock());
    const item = addStockItem({ name: "Flour", quantity: 0, unit: "kg" });
    const { id } = addCakeExpense({
      ...expense,
      stockItemId: item.id,
      stockQuantity: 10,
    });
    await waitFor(() => expect(result.current[0].quantity).toBe(10));
    expect(calls.map((call) => call.table)).toEqual(["cake_stock", "cake_expenses"]);
    expect(calls[1].row).toMatchObject({ stock_item_id: item.id, stock_quantity: 10 });
    await waitFor(() => expect(updates).toHaveLength(1));
    settleUpdates[0]({ error: null });
    deleteCakeExpense(id);
    await waitFor(() => expect(result.current[0].quantity).toBe(0));
  });

  it("leaves stock alone when the expense fails, even if it's then deleted", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await signIn();
    failInserts.add("cake_expenses");
    const { result } = renderHook(() => useStock());
    const item = addStockItem({ name: "Flour", quantity: 3, unit: "kg" });
    const { id } = addCakeExpense({
      ...expense,
      stockItemId: item.id,
      stockQuantity: 10,
    });
    deleteCakeExpense(id);
    await settled();
    expect(result.current[0].quantity).toBe(3);
  });

  it("leaves the stock columns out of a plain expense", async () => {
    await signIn();
    addCakeExpense(expense);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].row).not.toHaveProperty("stock_item_id");
  });
});
