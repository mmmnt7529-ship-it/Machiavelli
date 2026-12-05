import "server-only";

/** Public origin for links in emails and gateway callbacks. */
export function appOrigin(req?: Request): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  if (req) return new URL(req.url).origin;
  return `http://localhost:${process.env.PORT ?? 3000}`;
}

/** A same-site path to return to after an action ("/x", never "//host" or a URL). */
export function safeNext(next: unknown, fallback = "/account"): string {
  return typeof next === "string" && /^\/(?!\/)[^\s\\]*$/.test(next) && next.length < 300 ? next : fallback;
}
