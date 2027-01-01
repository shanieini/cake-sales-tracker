"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRightIcon,
  MinusIcon,
  PackageIcon,
  PlusIcon,
  ShoppingBasketIcon,
} from "lucide-react";
import AddExpenseSheet from "@/components/AddExpenseSheet";
import StockSheet from "@/components/StockSheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  formatQuantity,
  isLow,
  sortStock,
  STOCK_UNIT_META,
  pricePerStep,
  purchasesByItem,
  stepQuantity,
} from "@/lib/stock";
import {
  addCakeExpense,
  updateStockItem,
  useCakeExpenses,
  useStock,
} from "@/lib/store";
import { formatCakeAmount } from "@/lib/summarize";
import { cakeStrings as s } from "@/lib/strings";
import type { CakeExpense, StockItem } from "@/lib/types";

/** `/stock`: how much is left of everything, what's running out first. */
export default function StockPage() {
  const items = useStock();
  const purchases = purchasesByItem(useCakeExpenses());
  const [buy, setBuy] = useState<{ open: boolean; item: StockItem | null }>({
    open: false,
    item: null,
  });
  const [sheet, setSheet] = useState<{
    open: boolean;
    editing: StockItem | null;
  }>({ open: false, editing: null });
  // The order is held while counting, so an item doesn't jump away from under
  // a finger the moment a tap makes it low. New items join at the end.
  const [order, setOrder] = useState<string[] | null>(null);
  const sorted = sortStock(items);
  const visible = order
    ? [...sorted].sort((a, b) => position(order, a.id) - position(order, b.id))
    : sorted;

  function step(item: StockItem, direction: 1 | -1) {
    setOrder(visible.map(({ id }) => id));
    updateStockItem(item.id, { quantity: stepQuantity(item, direction) });
  }

  function openSheet(editing: StockItem | null) {
    setOrder(null);
    setSheet({ open: true, editing });
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4">
      <div className="flex items-center gap-3">
        <Link
          href="/"
          aria-label={s.backAria}
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-foreground/70 transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowRightIcon className="size-5" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight">
            {s.stockTitle}
          </h1>
          <p className="text-xs text-muted">{s.stockCount(items.length)}</p>
        </div>
      </div>

      <Button
        type="button"
        onClick={() => openSheet(null)}
        className="h-12 w-full gap-2"
      >
        <PlusIcon className="size-4" />
        {s.addStock}
      </Button>

      <StockSheet
        open={sheet.open}
        editing={sheet.editing}
        onOpenChange={(open) => setSheet((prev) => ({ ...prev, open }))}
      />

      <AddExpenseSheet
        open={buy.open}
        editing={null}
        buying={buy.item}
        onOpenChange={(open) => setBuy((prev) => ({ ...prev, open }))}
        onSave={addCakeExpense}
      />

      {visible.length === 0 ? (
        <Card className="flex-col items-center gap-2 px-4 py-8 text-center shadow-sm">
          <PackageIcon className="size-7 text-muted" aria-hidden />
          <p className="text-sm text-muted">{s.stockEmptyBody}</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-2">
          {visible.map((item) => (
            <li key={item.id}>
              <Card className="gap-2 p-3 shadow-sm">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={s.editStockAria(item.name)}
                    onClick={() => openSheet(item)}
                    className="min-h-11 min-w-0 flex-1 rounded-lg text-start outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <span className="block truncate font-medium">
                      {item.name}
                    </span>
                    {isLow(item) && (
                      <span className="block text-xs font-medium text-destructive">
                        {item.quantity === 0 ? s.stockOut : s.stockLow}
                      </span>
                    )}
                  </button>
                  <Button
                    type="button"
                    variant="outline"
                    aria-label={s.stockLessAria(item.name)}
                    disabled={item.quantity === 0}
                    onClick={() => step(item, -1)}
                    className="size-11"
                  >
                    <MinusIcon />
                  </Button>
                  <span className="w-16 text-center" aria-live="polite">
                    <span className="block text-lg leading-6 font-semibold tabular-nums">
                      {formatQuantity(item.quantity)}
                    </span>
                    <span className="block text-xs text-muted">
                      {STOCK_UNIT_META[item.unit].label}
                    </span>
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    aria-label={s.stockMoreAria(item.name)}
                    onClick={() => step(item, 1)}
                    className="size-11"
                  >
                    <PlusIcon />
                  </Button>
                </div>
                <div className="flex items-center justify-between gap-2 border-t pt-2">
                  <PurchaseSummary
                    item={item}
                    purchases={purchases.get(item.id)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    aria-label={s.stockBuyAria(item.name)}
                    onClick={() => setBuy({ open: true, item })}
                    className="h-11 shrink-0 gap-1.5"
                  >
                    <ShoppingBasketIcon />
                    {s.stockBuy}
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PurchaseSummary({
  item,
  purchases,
}: {
  item: StockItem;
  purchases: { last: CakeExpense; total: number } | undefined;
}) {
  if (!purchases) {
    return <p className="text-xs text-muted">{s.stockNoPurchases}</p>;
  }
  return (
    <p className="min-w-0 text-xs text-muted">
      <span className="block">
        {s.stockLastPrice}{" "}
        <bdi dir="ltr">
          {formatCakeAmount(pricePerStep(item, purchases.last))}
        </bdi>{" "}
        {STOCK_UNIT_META[item.unit].per}
      </span>
      <span className="block">
        {s.stockTotalSpent}{" "}
        <bdi dir="ltr">{formatCakeAmount(purchases.total)}</bdi>
      </span>
    </p>
  );
}

function position(order: string[], id: string): number {
  const index = order.indexOf(id);
  return index === -1 ? order.length : index;
}
