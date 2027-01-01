"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { STOCK_UNIT_META, STOCK_UNITS } from "@/lib/stock";
import type { StockUnit } from "@/lib/types";

/** The unit dropdown of the stock and expense forms; submits as `unit`. */
export default function StockUnitSelect({
  id,
  defaultValue = "unit",
  disabled,
}: {
  id: string;
  defaultValue?: StockUnit;
  disabled?: boolean;
}) {
  return (
    <Select name="unit" defaultValue={defaultValue} disabled={disabled}>
      <SelectTrigger
        id={id}
        className="w-full text-base data-[size=default]:h-11"
      >
        <SelectValue>
          {(value: StockUnit) => STOCK_UNIT_META[value].label}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {STOCK_UNITS.map((unit) => (
          <SelectItem key={unit} value={unit}>
            {STOCK_UNIT_META[unit].label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
