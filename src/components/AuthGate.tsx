"use client";

import CakeLogo from "@/components/CakeLogo";
import { useAuthError, useIsLoggedIn } from "@/lib/auth";

/**
 * Gates the whole app behind the one-account auto sign-in in
 * `src/lib/auth.ts` — there's no login form, since only Ido uses this app.
 * Lives in the root layout, outside `KeyboardInset`/`SplashOverlay` (those
 * are page-independent chrome, not app content), so every route — the
 * tracker, the report, expenses — sits behind it rather than gating each
 * page individually.
 *
 * While signed out it renders nothing (the sign-in is near-instant and
 * `SplashOverlay` already covers the first paint) unless the automatic
 * sign-in itself failed, in which case it shows that error instead of
 * leaving the app looking blank forever.
 */
export default function AuthGate({
  children,
}: {
  children: React.ReactNode;
}) {
  const loggedIn = useIsLoggedIn();
  const error = useAuthError();

  if (loggedIn) return <>{children}</>;

  if (error) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-[radial-gradient(circle_at_top,var(--primary-tint),var(--background)_55%)] p-4 text-center">
        <CakeLogo className="size-8 text-muted" />
        <p className="text-sm text-destructive">{error}</p>
      </div>
    );
  }

  return null;
}
