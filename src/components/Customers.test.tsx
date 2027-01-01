import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AppShell from "./AppShell";
import CakeTracker from "./CakeTracker";
import CustomerPage from "./CustomerPage";
import CustomersPage from "./CustomersPage";
import {
  addCakeSale,
  addCakeType,
  addCustomer,
  setStoresUser,
} from "@/lib/store";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ replace }),
}));

const sale = { cakeType: "Lemon", quantity: 1, pricePerUnit: 10, date: "2026-08-10" };

beforeEach(() => {
  setStoresUser(null);
  addCakeType({ name: "Lemon", defaultPrice: 10 });
});

describe("customers", () => {
  it("lists the biggest spender first and finds people by name or phone", async () => {
    const user = userEvent.setup();
    addCustomer({ name: "Avi" });
    const dana = addCustomer({ name: "Dana", phone: "050-123-4567" });
    addCakeSale({ ...sale, quantity: 3, customerId: dana.id });
    render(<CustomersPage />);

    const names = () =>
      within(screen.getByRole("list")).getAllByRole("link").map((l) => l.textContent);
    expect(names()[0]).toContain("Dana");
    expect(names()[0]).toContain("₪30.00");
    expect(names()[1]).toContain("Avi");

    await user.type(screen.getByRole("searchbox"), "0501234");
    expect(names()).toHaveLength(1);
    await user.clear(screen.getByRole("searchbox"));
    await user.type(screen.getByRole("searchbox"), "avi");
    expect(names()[0]).toContain("Avi");
  });

  it("rejects a missing name, a duplicate and a bad phone", async () => {
    const user = userEvent.setup();
    addCustomer({ name: "Dana" });
    render(<CustomersPage />);
    await user.click(screen.getByRole("button", { name: "לקוח חדש" }));
    const save = screen.getByRole("button", { name: "שמירת לקוח" });

    await user.click(save);
    expect(screen.getByText("יש להזין שם לקוח.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("שם"), "dana");
    await user.click(save);
    expect(screen.getByText("כבר קיים לקוח בשם הזה.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("שם"), " B");
    await user.type(screen.getByLabelText("טלפון (לא חובה)"), "123");
    await user.click(save);
    expect(screen.getByText("מספר הטלפון לא תקין.")).toBeInTheDocument();
  });

  it("adds a customer from inside a new sale and links it, then unlinks it", async () => {
    const user = userEvent.setup();
    render(
      <AppShell>
        <CakeTracker />
      </AppShell>,
    );
    await user.click(screen.getByRole("button", { name: "רישום מכירה" }));
    await user.click(screen.getByRole("combobox", { name: "עוגה" }));
    await user.click(await screen.findByRole("option", { name: "Lemon" }));
    await user.click(screen.getByLabelText("לקוח (לא חובה)"));
    // Enter picks the customer; it must not submit the sale.
    await user.type(screen.getByLabelText("חיפוש או שם חדש"), "Noa{Enter}");
    expect(screen.getByLabelText("לקוח (לא חובה)")).toHaveTextContent("Noa");
    await user.click(screen.getByRole("button", { name: "הוספת מכירה" }));
    expect(await screen.findByRole("link", { name: "Noa" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "עריכת מכירה" }));
    await user.click(screen.getByLabelText("לקוח (לא חובה)"));
    await user.click(screen.getByRole("button", { name: "בלי לקוח" }));
    await user.click(screen.getByRole("button", { name: "שמירת שינויים" }));
    expect(screen.queryByText("Noa")).not.toBeInTheDocument();
  });

  it("shows one customer's own totals, and asks before deleting them", async () => {
    const user = userEvent.setup();
    const dana = addCustomer({ name: "Dana", phone: "050-123-4567" });
    addCakeSale({ ...sale, quantity: 2, customerId: dana.id });
    addCakeSale({ ...sale, pricePerUnit: 99 });
    render(<CustomerPage id={dana.id} />);

    expect(screen.getByText("העוגה האהובה: Lemon (2 עוגות)")).toBeInTheDocument();
    expect(screen.queryByText("₪99.00")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "WhatsApp" })).toHaveAttribute(
      "href",
      "https://wa.me/972501234567",
    );

    await user.click(screen.getByRole("button", { name: "מחיקת לקוח" }));
    expect(replace).not.toHaveBeenCalled();
    await user.click(await screen.findByRole("button", { name: "מחיקה" }));
    expect(replace).toHaveBeenCalledWith("/customers");
  });
});
