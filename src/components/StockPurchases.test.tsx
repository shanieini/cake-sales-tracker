import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ExpenseTracker from "./ExpenseTracker";
import StockPage from "./StockPage";
import { addCakeExpense, addStockItem, setStoresUser } from "@/lib/store";

beforeEach(() => setStoresUser(null));

const buy = (
  stockItemId: string,
  amount: number,
  stockQuantity: number,
  date = "2026-12-01",
) =>
  addCakeExpense({
    description: "Flour",
    category: "ingredients",
    amount,
    date,
    stockItemId,
    stockQuantity,
  });
const flour = () => addStockItem({ name: "Flour", quantity: 2, unit: "kg" });

describe("buying stock through an expense", () => {
  it("logs one purchase from the stock page and raises the amount", async () => {
    const user = userEvent.setup();
    flour();
    render(<StockPage />);
    await user.click(screen.getByRole("button", { name: "קניתי Flour" }));
    await user.type(screen.getByLabelText("סכום"), "50");
    await user.click(screen.getByRole("button", { name: "הוספת הוצאה" }));
    expect(
      screen.getByText("יש להזין כמה קניתם, יותר מ-0."),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText("כמה קניתם (ק״ג)"), "10");
    await user.click(screen.getByRole("button", { name: "הוספת הוצאה" }));
    expect(await screen.findByText("12")).toBeInTheDocument();
    expect(screen.getByText("₪5.00")).toBeInTheDocument();
    expect(screen.getByText("₪50.00")).toBeInTheDocument();
  });

  it("creates a new item from the expense form, holding what was bought", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<ExpenseTracker />);
    await user.click(screen.getByRole("button", { name: "רישום הוצאה" }));
    await user.click(screen.getByLabelText("להוסיף למלאי (לא חובה)"));
    await user.type(screen.getByLabelText("חיפוש או שם חדש"), "Eggs{Enter}");
    await user.type(screen.getByLabelText("סכום"), "30");
    await user.type(screen.getByLabelText("כמה קניתם"), "24");
    await user.click(screen.getByRole("button", { name: "הוספת הוצאה" }));
    expect(screen.getByText("נכנס למלאי: 24 יחידות")).toBeInTheDocument();
    unmount();
    render(<StockPage />);
    expect(screen.getByText("24")).toBeInTheDocument();
  });

  it("moves stock when the expense is edited, unlinked by category, or deleted", async () => {
    const user = userEvent.setup();
    const item = flour();
    buy(item.id, 50, 10);
    buy(item.id, 5, 1, "2026-12-02");
    render(
      <>
        <ExpenseTracker />
        <StockPage />
      </>,
    );
    expect(screen.getByText("13")).toBeInTheDocument();

    // Newest first: the second expense is at the top.
    await user.click(screen.getAllByRole("button", { name: "עריכת הוצאה" })[0]);
    const amount = screen.getByLabelText("כמה קניתם (ק״ג)");
    await user.clear(amount);
    await user.type(amount, "4");
    await user.click(screen.getByRole("button", { name: "שמירת שינויים" }));
    expect(await screen.findByText("16")).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: "מחיקת הוצאה" })[0]);
    expect(await screen.findByText("12")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "עריכת הוצאה" }));
    await user.click(screen.getByRole("combobox", { name: "קטגוריה" }));
    await user.click(screen.getByRole("option", { name: /שכירות/ }));
    expect(screen.queryByLabelText("כמה קניתם (ק״ג)")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "שמירת שינויים" }));
    expect(await screen.findByText("2")).toBeInTheDocument();
  });

  it("locks the unit once there are purchases", async () => {
    const user = userEvent.setup();
    buy(flour().id, 50, 10);
    render(<StockPage />);
    await user.click(screen.getByRole("button", { name: "עריכת Flour" }));
    expect(screen.getByText(/אי אפשר לשנות יחידה/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "שמירת שינויים" }));
    expect(screen.getAllByText("ק״ג").length).toBeGreaterThan(0);
  });
});
