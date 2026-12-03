import "server-only";

/**
 * Client IP for rate limiting. Uses the left-most X-Forwarded-For entry, which is correct when
 * the app runs behind one trusted proxy (Fly, Railway, Render, nginx). Don't expose the
 * container directly to the internet, or clients can spoof this header.
 */
export function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim() || "unknown";
  return req.headers.get("x-real-ip") ?? "unknown";
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}
