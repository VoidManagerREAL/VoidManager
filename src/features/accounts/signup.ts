// The sign-up helper's starting values: a username, a password and an adult birthday, made on this
// PC. Pure given `rand` (0 <= rand() < 1), for scripts/test-signup.mjs.

const ADJECTIVES = ["Void", "Astro", "Neon", "Lunar", "Pixel", "Turbo", "Cosmic", "Swift", "Frost", "Shadow", "Nova", "Echo", "Blaze", "Quiet", "Hyper", "Violet", "Rapid", "Stellar", "Mystic", "Orbit"];
const NOUNS = ["Runner", "Falcon", "Comet", "Wave", "Fox", "Pilot", "Drift", "Knight", "Spark", "Tiger", "Rider", "Ghost", "Raven", "Bolt", "Nomad", "Panda", "Storm", "Glider", "Wolf", "Ember"];
const LOWER = "abcdefghijkmnopqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const SYMBOLS = "!@#$%&*?-_";

export type Rand = () => number;

/** A random number generator from the browser's crypto. */
export const cryptoRand: Rand = () => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0]! / 2 ** 32;
};

const pick = <T>(list: readonly T[] | string, rand: Rand) => list[Math.floor(rand() * list.length)] as T;

/** Two words and some digits, at most 20 characters, letters and digits only (Roblox's rules). */
export function makeUsername(rand: Rand): string {
  const words = pick(ADJECTIVES, rand) + pick(NOUNS, rand);
  const digits = String(Math.floor(rand() * 9000) + 1000);
  return (words + digits).slice(0, 20);
}

/** 16 characters with at least one of each kind. */
export function makePassword(rand: Rand, length = 16): string {
  const all = LOWER + UPPER + DIGITS + SYMBOLS;
  const chars = [pick(LOWER, rand), pick(UPPER, rand), pick(DIGITS, rand), pick(SYMBOLS, rand)];
  while (chars.length < length) chars.push(pick(all, rand));
  // Shuffled so the kinds aren't always in the same places.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join("");
}

/** A birthday 18 to 30 years before `today`, as [year, month, day] (days 1..28 so every month has them). */
export function makeBirthday(rand: Rand, today: Date): [number, number, number] {
  const age = 18 + Math.floor(rand() * 13);
  return [today.getFullYear() - age - 1, 1 + Math.floor(rand() * 12), 1 + Math.floor(rand() * 28)];
}

/** Roblox's username rules (as `browser_signin::checked_fill`): 3..20 letters, digits and one
 * underscore, not at either end. */
export function usernameOk(u: string): boolean {
  return /^[A-Za-z0-9](?:[A-Za-z0-9]|_(?=[A-Za-z0-9])){2,19}$/.test(u) && (u.match(/_/g)?.length ?? 0) <= 1 && u.length <= 20;
}
