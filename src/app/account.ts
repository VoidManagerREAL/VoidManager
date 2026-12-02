import { useSyncExternalStore } from "react";
import { signal } from "../ui/signal";
import { readStored, writeStored } from "../ui/stored";

// The VoidManager account's email: the name the sign-in screen shows above the password (the
// vault's master password). It never leaves this PC; there is no VoidManager server.
const KEY = "voidmanager.accountEmail";
const { subscribe, notify } = signal();
let email = readStored(KEY) ?? "";

export const accountEmail = () => email;
export function setAccountEmail(next: string) {
  email = next.trim();
  writeStored(KEY, email || null);
  notify();
}
export function useAccountEmail(): [string, (next: string) => void] {
  return [useSyncExternalStore(subscribe, () => email, () => ""), setAccountEmail];
}
/** A plausible email: something@something.something, no spaces. */
export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());
