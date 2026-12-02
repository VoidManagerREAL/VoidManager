// Robux sums for developers (Dev › Robux calculator). Rates from Roblox's DevEx docs
// (create.roblox.com/docs/production/monetization/developer-exchange), checked November 2026.

export type Rate = "standard" | "us18" | "legacy";
/** USD per Earned Robux. */
export const RATES: Record<Rate, number> = {
  // Robux earned since 5 September 2025.
  standard: 0.0038,
  // Eligible spending by age-checked U.S. adults (since 8 June 2026): 42% above standard.
  us18: 0.0054,
  // Robux earned before 5 September 2025: cashed out first, at the old rate.
  legacy: 0.0035,
};
/** The least DevEx cashes out. */
export const DEVEX_MIN = 30_000;
/** What a creator keeps of a sale on the marketplace (passes, products, items): 70%. */
export const CREATOR_SHARE = 0.7;

/** Dollars for `robux` Earned Robux at `rate` (cents, rounded down). */
export const devex = (robux: number, rate: Rate) => Math.floor(Math.max(0, robux) * RATES[rate] * 100) / 100;
/** Earned Robux from a sale at `price` Robux (Roblox rounds the creator's share down). */
export const earned = (price: number) => Math.floor(Math.max(0, price) * CREATOR_SHARE);
/** The price that earns at least `robux` after the fee. */
export const priceFor = (robux: number) => Math.ceil(Math.max(0, robux) / CREATOR_SHARE);

/** A Roblox web link that starts a place (optionally with launch data or in one server). */
export function joinLinks(placeId: number, launchData: string, jobId: string) {
  const web = new URL("https://www.roblox.com/games/start");
  web.searchParams.set("placeId", String(placeId));
  if (launchData) web.searchParams.set("launchData", launchData);
  const app = new URL("roblox://experiences/start");
  app.searchParams.set("placeId", String(placeId));
  if (launchData) app.searchParams.set("launchData", launchData);
  if (jobId) app.searchParams.set("gameInstanceId", jobId);
  return { web: jobId ? null : web.toString(), app: app.toString() };
}
