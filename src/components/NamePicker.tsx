"use client";

import { useState, type KeyboardEvent } from "react";
import {
  CheckIcon,
  ChevronDownIcon,
  PlusIcon,
  type LucideIcon,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cakeStrings as s } from "@/lib/strings";
import { cn } from "@/lib/utils";

const ROW =
  "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-start text-base outline-none hover:bg-accent focus-visible:bg-accent";

type Props = {
  id: string;
  label: string;
  Icon: LucideIcon;
  placeholder: string;
  /** The row that clears the choice, and the hint about adding a new one. */
  noneLabel: string;
  addHint: string;
  options: { id: string; name: string }[];
  value: string | null;
  /** What to show as picked, for a name that isn't one of `options` yet. */
  pickedName?: string;
  onPick: (id: string | null) => void;
  onAdd: (name: string) => void;
};

/**
 * An optional "pick one by name, or add it" form field. Opens in place rather
 * than as a floating popup: it has a text field of its own, and inside a
 * bottom sheet a popup would fight the phone keyboard for the same space.
 */
export default function NamePicker({
  id,
  label,
  Icon,
  placeholder,
  noneLabel,
  addHint,
  options,
  value,
  pickedName,
  onPick,
  onAdd,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const shown =
    pickedName ?? options.find((option) => option.id === value)?.name;
  const typed = query.trim();
  const needle = typed.toLowerCase();
  const matches = options
    .filter((option) => option.name.toLowerCase().includes(needle))
    .sort((a, b) => a.name.localeCompare(b.name, "he"));
  const exact = matches.find((option) => option.name.toLowerCase() === needle);

  function close() {
    setOpen(false);
    setQuery("");
  }

  function pick(optionId: string | null) {
    onPick(optionId);
    close();
  }

  function add() {
    onAdd(typed);
    close();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    // Enter here means "this one", never "submit the form".
    event.preventDefault();
    if (!typed) return;
    if (exact) pick(exact.id);
    else if (matches.length === 1) pick(matches[0].id);
    else if (matches.length === 0) add();
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <button
        id={id}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-11 w-full items-center gap-2 rounded-lg border border-input px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Icon className="size-4 shrink-0" aria-hidden />
        <span className={cn("truncate", !shown && "text-muted")}>
          {shown ?? placeholder}
        </span>
        <ChevronDownIcon
          className={cn(
            "ms-auto size-4 shrink-0 text-muted transition-transform",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>

      {open && (
        <div className="flex flex-col gap-1 rounded-lg border border-input p-2">
          <Input
            type="text"
            aria-label={s.pickerSearch}
            placeholder={s.pickerSearch}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            autoComplete="off"
            enterKeyHint="done"
            className="h-11"
          />
          <ul className="max-h-48 overflow-y-auto">
            {shown && !typed && (
              <li>
                <button
                  type="button"
                  onClick={() => pick(null)}
                  className={cn(ROW, "text-muted")}
                >
                  {noneLabel}
                </button>
              </li>
            )}
            {matches.map((option) => (
              <li key={option.id}>
                <button
                  type="button"
                  onClick={() => pick(option.id)}
                  className={ROW}
                >
                  <span className="truncate">{option.name}</span>
                  {option.id === value && (
                    <CheckIcon
                      className="ms-auto size-4 shrink-0"
                      aria-hidden
                    />
                  )}
                </button>
              </li>
            ))}
          </ul>
          {typed && !exact && (
            <button
              type="button"
              onClick={add}
              className={cn(ROW, "font-medium")}
            >
              <PlusIcon className="size-4 shrink-0" aria-hidden />
              <span className="truncate">{s.pickerAdd(typed)}</span>
            </button>
          )}
          {!typed && <p className="px-3 py-1 text-xs text-muted">{addHint}</p>}
        </div>
      )}
    </div>
  );
}
