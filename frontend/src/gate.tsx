import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";

const SITE_KEY =
  import.meta.env.VITE_TURNSTILE_SITE_KEY || "0x4AAAAAAHDnA7dgeMCoUMZc";
const SCRIPT_ID = "cloudflare-turnstile-script";
const SCRIPT_URL =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileOptions {
  sitekey: string;
  action: string;
  theme: "light" | "dark" | "auto";
  language: string;
  size: "normal" | "flexible" | "compact";
  appearance: "always" | "execute" | "interaction-only";
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => void;
  "timeout-callback": () => void;
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileOptions) => string;
  reset: (widgetId?: string) => void;
  remove?: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

type GateStatus = "loading" | "ready" | "verifying" | "error";

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  return new Promise((resolve, reject) => {
    const existing = document.getElementById(
      SCRIPT_ID
    ) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", () => {
        if (window.turnstile) resolve(window.turnstile);
        else reject(new Error("Turnstile did not load"));
      });
      existing.addEventListener("error", () =>
        reject(new Error("Turnstile failed to load"))
      );
      return;
    }
    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.src = SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.turnstile) resolve(window.turnstile);
      else reject(new Error("Turnstile did not load"));
    };
    script.onerror = () => reject(new Error("Turnstile failed to load"));
    document.head.appendChild(script);
  });
}

function Gate() {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<string | null>(null);
  const verifyingRef = useRef(false);
  const nextRef = useRef(
    new URLSearchParams(window.location.search).get("next") || "/"
  );
  const [status, setStatus] = useState<GateStatus>("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function verify(token: string) {
      if (verifyingRef.current) return;
      verifyingRef.current = true;
      setStatus("verifying");
      setMessage("");
      try {
        const response = await fetch("/api/turnstile/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ token, next: nextRef.current }),
        });
        let data: { ok?: boolean; next?: string; error?: string } | null = null;
        try {
          data = (await response.json()) as {
            ok?: boolean;
            next?: string;
            error?: string;
          };
        } catch {
          data = null;
        }
        if (!response.ok || !data?.ok) {
          throw new Error(data?.error || "Verification failed. Try again.");
        }
        window.location.replace(data.next || "/");
      } catch (error) {
        verifyingRef.current = false;
        setStatus("error");
        setMessage(
          error instanceof Error
            ? error.message
            : "Verification failed. Try again."
        );
        if (widgetRef.current && window.turnstile) {
          window.turnstile.reset(widgetRef.current);
        }
      }
    }

    function fail(errorMessage: string) {
      verifyingRef.current = false;
      if (cancelled) return;
      setStatus("error");
      setMessage(errorMessage);
    }

    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !containerRef.current) return;
        widgetRef.current = turnstile.render(containerRef.current, {
          sitekey: SITE_KEY,
          action: "vibecheck_gate",
          theme: "light",
          language: "en",
          size: "flexible",
          appearance: "always",
          callback: (token) => {
            void verify(token);
          },
          "expired-callback": () =>
            fail("The check expired. Complete it again."),
          "error-callback": () =>
            fail("Verification could not finish. Try again."),
          "timeout-callback": () =>
            fail("The check took too long. Complete it again."),
        });
        if (!cancelled) setStatus("ready");
      })
      .catch(() =>
        fail("Verification could not load. Refresh the page and try again.")
      );

    return () => {
      cancelled = true;
      if (widgetRef.current && window.turnstile?.remove) {
        window.turnstile.remove(widgetRef.current);
      }
    };
  }, []);

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-3 py-8 sm:px-5 sm:py-10">
      <div
        className="gate-dots pointer-events-none absolute inset-0"
        aria-hidden="true"
      />
      <div className="relative w-full max-w-[440px]">
        <p className="m-0 text-center text-[16px] font-semibold tracking-[-0.01em] text-ink">
          VibeCheck
        </p>
        <section className="mt-6 rounded-[22px] border border-edge bg-panel p-4 text-ink shadow-panel sm:p-8">
          <p className="m-0 font-mono text-[11px] uppercase tracking-[0.18em] text-ink-faint">
            Human check
          </p>
          <h1 className="mt-3 text-[clamp(1.8rem,7vw,2.25rem)] font-semibold leading-[1.05] tracking-[-0.04em] text-ink">
            Verify you're human
          </h1>
          <p className="mt-3 text-sm leading-[1.65] text-ink-muted">
            This check keeps automated traffic off the site. Complete it once
            and VibeCheck will open.
          </p>

          <div className="mt-6 flex min-h-[84px] items-center justify-center overflow-hidden rounded-[14px] border border-edge bg-canvas-deep p-1 sm:p-4">
            <div
              ref={containerRef}
              className="gate-widget-frame flex min-h-[65px] w-full max-w-[300px] items-center justify-center"
            />
          </div>

          <div className="mt-4 min-h-[44px]" aria-live="polite">
            {status === "loading" && (
              <p className="m-0 text-[13px] leading-[1.55] text-ink-muted">
                Loading the Cloudflare check.
              </p>
            )}
            {status === "ready" && (
              <p className="m-0 text-[13px] leading-[1.55] text-ink-muted">
                Complete the check above to continue.
              </p>
            )}
            {status === "verifying" && (
              <p className="m-0 text-[13px] leading-[1.55] text-ink-muted">
                Verification accepted. Opening VibeCheck.
              </p>
            )}
            {status === "error" && (
              <div role="alert">
                <p className="m-0 text-[13px] leading-[1.55] text-danger">
                  {message}
                </p>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="mt-2 inline-flex min-h-11 items-center text-[13px] font-medium text-ink underline decoration-edge-strong underline-offset-4 hover:decoration-ink"
                >
                  Reload the check
                </button>
              </div>
            )}
          </div>

          <p className="mt-5 border-t border-edge pt-4 text-[12px] leading-[1.6] text-ink-faint">
            Protected by Cloudflare Turnstile. After verification, VibeCheck
            stores a signed cookie in this browser for 12 hours.
          </p>
        </section>
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<Gate />);
