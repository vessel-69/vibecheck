export const GATE_COOKIE = "vc_human";
export const GATE_TTL_SECONDS = 60 * 60 * 12;

const encoder = new TextEncoder();

function secret(): string {
  const value = process.env.TURNSTILE_SECRET_KEY;
  if (!value) throw new Error("TURNSTILE_SECRET_KEY is not configured");
  return value;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  try {
    const binary = atob(padded + padding);
    const bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function hmacKey(usages: KeyUsage[]): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    usages
  );
}

async function signature(payload: string): Promise<Uint8Array> {
  const key = await hmacKey(["sign"]);
  const signed = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return new Uint8Array(signed);
}

export async function createHumanToken(now = Date.now()): Promise<string> {
  const expires = Math.floor(now / 1000) + GATE_TTL_SECONDS;
  const payload = `v1.${expires}`;
  const sig = await signature(`vibecheck-human:${payload}`);
  return `${payload}.${toBase64Url(sig)}`;
}

export async function verifyHumanToken(
  token: string | undefined,
  now = Date.now()
): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  if (!/^\d+$/.test(parts[1]) || parts[2].length !== 43) return false;
  const expires = Number(parts[1]);
  if (!Number.isSafeInteger(expires) || expires <= Math.floor(now / 1000)) {
    return false;
  }
  const sig = fromBase64Url(parts[2]);
  if (!sig || sig.length !== 32) return false;
  try {
    const key = await hmacKey(["verify"]);
    return await crypto.subtle.verify(
      "HMAC",
      key,
      sig,
      encoder.encode(`vibecheck-human:v1.${expires}`)
    );
  } catch {
    return false;
  }
}

export function readCookie(header: string | null, name: string): string | undefined {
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

export function safeNext(value: unknown): string {
  if (typeof value !== "string") return "/";
  if (
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.startsWith("/\\") ||
    value.length > 2048 ||
    /[\r\n]/.test(value)
  ) {
    return "/";
  }
  return value;
}
