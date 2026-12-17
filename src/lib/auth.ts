"use client";

import { useSyncExternalStore } from "react";
import type { User } from "@supabase/supabase-js";
import { migrateLegacyLocalData } from "./migrate-legacy-data";
import { setStoresUser } from "./store";
import { cakeStrings as s } from "./strings";
import { getSupabaseClient } from "./supabase/client";

// Real accounts live in Supabase Auth (see supabase/schema.sql for the data
// side), but there's no login screen: only one person (Ido) ever uses this
// app, so it silently signs in as that one hardcoded account instead of
// asking for a username/password every time — same tradeoff the old
// client-side-only check made (this is a convenience gate, not real access
// control, since the password sits in the client bundle), just without the
// extra tap. Supabase's password auth wants an email, so the username is
// mapped to a synthetic address on a domain nobody sends real mail to or
// needs to verify.
const EMAIL_DOMAIN = "cake-sales-tracker.local";
const AUTO_USERNAME = "ido";
const AUTO_PASSWORD = "1234";

function usernameToEmail(username: string): string {
  return `${username.trim().toLowerCase()}@${EMAIL_DOMAIN}`;
}

let user: User | null = null;
let authError: string | null = null;
let initialized = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

function setUser(next: User | null) {
  const wasLoggedOut = user === null;
  user = next;
  notify();
  setStoresUser(next?.id ?? null);
  if (next && wasLoggedOut) {
    // Fire-and-forget: never blocks the UI on the migration finishing, and
    // failures are retried on the next login rather than surfaced here.
    void migrateLegacyLocalData(next.id);
  }
}

function setAuthError(message: string | null) {
  authError = message;
  notify();
}

function ensureInitialized() {
  if (initialized) return;
  initialized = true;
  const supabase = getSupabaseClient();
  // Also fires once immediately with whatever session Supabase already has
  // persisted (or null), so there's no separate `getSession()` call needed
  // just to get the initial state.
  supabase.auth.onAuthStateChange((_event, session) => {
    setUser(session?.user ?? null);
    // No persisted session yet (first visit on this device/browser, or the
    // one Supabase had got cleared) — sign in as the one account
    // automatically instead of showing a login form.
    if (!session) {
      setAuthError(null);
      void login(AUTO_USERNAME, AUTO_PASSWORD).then((errorMessage) => {
        if (errorMessage) setAuthError(errorMessage);
      });
    }
  });
}

function subscribe(callback: () => void) {
  ensureInitialized();
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function getSnapshot(): User | null {
  return user;
}

// No server-side session here (this runs entirely client-side against
// Supabase), so the server snapshot is always "logged out"; the client
// re-renders once with the real session right after mount, same as every
// other store in this app.
function getServerSnapshot(): User | null {
  return null;
}

/**
 * Whether someone is currently logged in. Backed by Supabase's own session
 * (which persists itself across reloads/restarts), exposed the same
 * `useSyncExternalStore` way as every other store in this app.
 */
export function useIsLoggedIn(): boolean {
  return (
    useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot) !== null
  );
}

function getErrorSnapshot(): string | null {
  return authError;
}

function getErrorServerSnapshot(): string | null {
  return null;
}

/**
 * Set only if the automatic sign-in itself fails (e.g. the account in
 * Supabase got deleted, or its password changed) — not a per-attempt form
 * error, since there's no login form to show one on anymore.
 */
export function useAuthError(): string | null {
  return useSyncExternalStore(
    subscribe,
    getErrorSnapshot,
    getErrorServerSnapshot,
  );
}

/**
 * Signs in against Supabase Auth. Returns `null` on success, or a Hebrew
 * error message to show the user otherwise.
 */
export async function login(
  username: string,
  password: string,
): Promise<string | null> {
  if (!username.trim() || !password) return s.errorLogin;
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: usernameToEmail(username),
    password,
  });
  return error ? s.errorLogin : null;
}

export async function logout(): Promise<void> {
  const supabase = getSupabaseClient();
  await supabase.auth.signOut();
}
