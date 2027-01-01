"use client";

import { UserRoundIcon } from "lucide-react";
import NamePicker from "@/components/NamePicker";
import { addCustomer, useCustomers } from "@/lib/store";
import { cakeStrings as s } from "@/lib/strings";

/** The sale form's optional customer field. Typing a name that isn't there
 * yet offers to add it, without leaving the sale. */
export default function CustomerPicker({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (customerId: string | null) => void;
}) {
  return (
    <NamePicker
      id="customer"
      label={s.customerOptional}
      Icon={UserRoundIcon}
      placeholder={s.customerPickPlaceholder}
      noneLabel={s.customerPickerNone}
      addHint={s.customerPickerAddHint}
      options={useCustomers()}
      value={value}
      onPick={onChange}
      onAdd={(name) => onChange(addCustomer({ name }).id)}
    />
  );
}
