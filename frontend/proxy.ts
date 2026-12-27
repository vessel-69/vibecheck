import { next } from "@vercel/functions";
import { createHmac, timingSafeEqual } from "node:crypto";

const GATE_COOKIE = "vc_human";

function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function verifyHumanToken(
  token: string | undefined,
  secret: string,
  now = Date.now()
): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  if (!/^\d+$/.test(parts[1]) || !/^[A-Za-z0-9_-]{43}$/.test(parts[2])) {
    return false;
  }
  const expires = Number(parts[1]);
  if (!Number.isSafeInteger(expires) || expires <= Math.floor(now / 1000)) {
    return false;
  }
  const expected = createHmac("sha256", secret)
    .update(`vibecheck-human:v1.${expires}`)
    .digest();
  const given = Buffer.from(parts[2], "base64url");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export default async function proxy(request: Request): Promise<Response> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  const token = readCookie(request.headers.get("cookie"), GATE_COOKIE);
  if (secret && verifyHumanToken(token, secret)) {
    return next();
  }

  const url = new URL(request.url);
  const gate = new URL("/gate.html", url);
  gate.searchParams.set("next", `${url.pathname}${url.search}`);
  return Response.redirect(gate, 302);
}
