"use client";

import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import AddSaleSheet from "@/components/AddSaleSheet";
import ManageCakeTypesSheet from "@/components/ManageCakeTypesSheet";
import SaleCelebration from "@/components/SaleCelebration";
import { SALE_POPUP_ENABLED } from "@/lib/features";
import {
  pickCelebrationTitle,
  pickCelebrationVariant,
} from "@/lib/celebration";
import {
  preloadCelebrationImage,
  type CelebrationVariant,
} from "@/lib/celebration-variants";
import {
  addCakeSale,
  updateCakeSale,
  useCakeTypes,
  type CakeSaleInput,
} from "@/lib/store";
import type { CakeSale } from "@/lib/types";

type OpenSaleSheet = (editing: CakeSale | null) => void;

const SaleSheetContext = createContext<OpenSaleSheet | null>(null);

/** Opens the sale form: `null` for a new sale, or the sale to edit. */
export function useOpenSaleSheet(): OpenSaleSheet {
  const open = useContext(SaleSheetContext);
  if (!open) {
    throw new Error("useOpenSaleSheet must be used within a SaleSheetProvider.");
  }
  return open;
}

/**
 * The one sale form for the whole app. It sits above the pages so the bottom
 * bar's "+" can log a sale from any of them, and the home page can open the
 * same form to edit one.
 */
export default function SaleSheetProvider({
  children,
  salePopupEnabled = SALE_POPUP_ENABLED,
}: {
  children: ReactNode;
  /** Whether a new sale opens the joke popup. Defaults to the app-wide
   * switch in `src/lib/features.ts`; tests pass it to cover both states. */
  salePopupEnabled?: boolean;
}) {
  const cakeTypes = useCakeTypes();
  const [sheet, setSheet] = useState<{
    open: boolean;
    editing: CakeSale | null;
  }>({ open: false, editing: null });
  const [manageOpen, setManageOpen] = useState(false);

  // Bumped on every open (not just when the target changes) and passed to
  // AddSaleSheet as `formKey`, which it uses to remount only its inner form
  // — not the Drawer/Dialog chrome itself — each time. That resets the
  // form's cake-type/price state instead of carrying over whatever the
  // previous open (a different sale, or none) left behind, without
  // disturbing the sheet's own open/close animation. See AddSaleSheet's
  // comment for why keying the whole sheet (an earlier version of this
  // fix) broke that animation instead.
  const [sheetSession, setSheetSession] = useState(0);
  function openSaleSheet(editing: CakeSale | null) {
    setSheetSession((session) => session + 1);
    setSheet({ open: true, editing });
    if (!editing && salePopupEnabled) prepareCelebration();
  }

  // The joke popup after a new sale. `sale`, `title` and `variant` outlive
  // `open` so the popup keeps its content while it animates closed, and
  // `title`/`variant` are also what the next picks avoid repeating.
  const [celebration, setCelebration] = useState<{
    open: boolean;
    sale: CakeSale | null;
    title: string | null;
    variant: CelebrationVariant | null;
  }>({ open: false, sale: null, title: null, variant: null });

  // The emoji the next popup will use, picked as soon as "log sale" opens so
  // its image (a few hundred KB) downloads while the form is being filled
  // in, and the popup can open straight into the animation.
  const upcomingVariant = useRef<CelebrationVariant | null>(null);
  function prepareCelebration() {
    upcomingVariant.current ??= pickCelebrationVariant(
      celebration.variant?.id ?? null,
    );
    preloadCelebrationImage(upcomingVariant.current);
  }

  function handleSave(input: CakeSaleInput) {
    if (sheet.editing) {
      // Editing an existing sale isn't a new sale: no popup.
      updateCakeSale(sheet.editing.id, input);
      return;
    }
    const sale = addCakeSale(input);
    if (!salePopupEnabled) return;
    // Picked here, in the event handler, not in a state updater: updaters
    // must be pure, and React may run them twice.
    const title = pickCelebrationTitle(celebration.title);
    const variant =
      upcomingVariant.current ??
      pickCelebrationVariant(celebration.variant?.id ?? null);
    upcomingVariant.current = null;
    setCelebration({ open: true, sale, title, variant });
  }

  // Used by the sale form's empty-catalog prompt: close it and open the
  // cake-type manager instead, so adding a first cake and logging a sale
  // stays a two-tap flow rather than a dead end.
  function handleManageCakeTypes() {
    setSheet((prev) => ({ ...prev, open: false }));
    setManageOpen(true);
  }

  return (
    <SaleSheetContext.Provider value={openSaleSheet}>
      {children}

      <AddSaleSheet
        formKey={sheetSession}
        open={sheet.open}
        editing={sheet.editing}
        cakeTypes={cakeTypes}
        onOpenChange={(open) => setSheet((prev) => ({ ...prev, open }))}
        onSave={handleSave}
        onManageCakeTypes={handleManageCakeTypes}
      />

      <ManageCakeTypesSheet open={manageOpen} onOpenChange={setManageOpen} />

      {salePopupEnabled && (
        <SaleCelebration
          open={celebration.open}
          sale={celebration.sale}
          title={celebration.title ?? ""}
          variant={celebration.variant}
          onOpenChange={(open) =>
            setCelebration((prev) => ({ ...prev, open }))
          }
        />
      )}
    </SaleSheetContext.Provider>
  );
}
