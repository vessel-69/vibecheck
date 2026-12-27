import {
  GATE_COOKIE,
  GATE_TTL_SECONDS,
  createHumanToken,
  safeNext,
} from "../../server/humanGate";

export const config = { runtime: "edge" };

const SITEVERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";

interface TurnstileOutcome {
  success?: boolean;
  hostname?: string;
  action?: string;
}

function configuredDomains(): string[] {
  const raw =
    process.env.TURNSTILE_DOMAINS ??
    "vibecheck-plum-eight.vercel.app,localhost";
  return raw
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
}

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed." }, { status: 405 });
  }

  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    return Response.json(
      { error: "Human verification is not configured." },
      { status: 503 }
    );
  }

  let body: { token?: unknown; next?: unknown };
  try {
    body = (await request.json()) as { token?: unknown; next?: unknown };
  } catch {
    return Response.json(
      { error: "Invalid verification request." },
      { status: 400 }
    );
  }

  if (
    typeof body.token !== "string" ||
    !body.token ||
    body.token.length > 4096
  ) {
    return Response.json(
      { error: "Complete the human check first." },
      { status: 400 }
    );
  }

  const form = new URLSearchParams({ secret, response: body.token });
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (ip && /\d/.test(ip) && ip.length <= 64) form.set("remoteip", ip);

  let outcome: TurnstileOutcome;
  try {
    const verification = await fetch(SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
      cache: "no-store",
    });
    if (!verification.ok) {
      return Response.json(
        { error: "Could not verify the check. Try again." },
        { status: 502 }
      );
    }
    outcome = (await verification.json()) as TurnstileOutcome;
  } catch {
    return Response.json(
      { error: "Could not verify the check. Try again." },
      { status: 502 }
    );
  }

  const hostname = (outcome.hostname ?? "").toLowerCase();
  if (
    outcome.success !== true ||
    outcome.action !== "vibecheck_gate" ||
    !configuredDomains().includes(hostname)
  ) {
    return Response.json(
      { error: "Verification failed. Try again." },
      { status: 403 }
    );
  }

  const token = await createHumanToken();
  const requestUrl = new URL(request.url);
  const secure =
    requestUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto") === "https";
  const cookie = [
    `${GATE_COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    `Max-Age=${GATE_TTL_SECONDS}`,
    "HttpOnly",
    "SameSite=Lax",
    ...(secure ? ["Secure"] : []),
  ].join("; ");

  return Response.json(
    { ok: true, next: safeNext(body.next) },
    {
      headers: {
        "Set-Cookie": cookie,
        "Cache-Control": "no-store",
      },
    }
  );
}
