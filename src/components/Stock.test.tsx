import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AppShell from "./AppShell";
import CakeTracker from "./CakeTracker";
import StockPage from "./StockPage";
import { addStockItem, setStoresUser } from "@/lib/store";

beforeEach(() => setStoresUser(null));

const names = () =>
  screen.getAllByRole("button", { name: /^עריכת/ }).map((b) => b.textContent);

describe("stock", () => {
  it("adds an item, rejecting a missing name, amount or a duplicate", async () => {
    const user = userEvent.setup();
    addStockItem({ name: "Sugar", quantity: 1, unit: "kg" });
    render(<StockPage />);
    await user.click(screen.getByRole("button", { name: "פריט חדש" }));
    const save = screen.getByRole("button", { name: "שמירת פריט" });

    await user.click(save);
    expect(screen.getByText("יש להזין שם פריט.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("שם"), "sugar");
    await user.click(save);
    expect(screen.getByText("כבר קיים פריט בשם הזה.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("שם"), " brown");
    await user.click(save);
    expect(screen.getByText("יש להזין כמות, 0 או יותר.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("כמה יש עכשיו"), "2.5");
    await user.click(save);
    expect(await screen.findByText("2.5")).toBeInTheDocument();
  });

  it("counts by the unit's step, stops at zero, and doesn't reorder mid-count", async () => {
    const user = userEvent.setup();
    addStockItem({ name: "A", quantity: 5, unit: "unit" });
    addStockItem({ name: "B", quantity: 150, unit: "g", lowAt: 50 });
    render(<StockPage />);
    expect(names()).toEqual(["A", "B"]);

    const less = screen.getByRole("button", { name: "הפחתה מB" });
    await user.click(less);
    expect(names()).toEqual(["A", "Bעומד להיגמר"]);
    await user.click(less);
    expect(names()).toEqual(["A", "Bנגמר"]);
    expect(less).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "הוספה לB" }));
    expect(screen.getByText("100")).toBeInTheDocument();
  });

  it("puts what's running out first and deletes from the edit form", async () => {
    const user = userEvent.setup();
    addStockItem({ name: "A", quantity: 5, unit: "unit" });
    addStockItem({ name: "B", quantity: 1, unit: "unit", lowAt: 1 });
    render(<StockPage />);
    expect(names()).toEqual(["Bעומד להיגמר", "A"]);
    await user.click(screen.getByRole("button", { name: "עריכת B" }));
    await user.click(screen.getByRole("button", { name: "מחיקת פריט" }));
    expect(screen.queryByText("B")).not.toBeInTheDocument();
  });

  it("flags low stock on the home page only when there is any", () => {
    addStockItem({ name: "A", quantity: 5, unit: "unit" });
    const app = (
      <AppShell>
        <CakeTracker />
      </AppShell>
    );
    const { unmount } = render(app);
    expect(screen.queryByText(/במלאי/)).not.toBeInTheDocument();
    unmount();
    addStockItem({ name: "B", quantity: 0, unit: "unit" });
    render(app);
    expect(
      screen.getByRole("link", { name: "פריט אחד במלאי נגמר או עומד להיגמר" }),
    ).toHaveAttribute("href", "/stock");
  });
});
