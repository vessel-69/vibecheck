import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Header, Spinner } from "./Chrome";
import { ArrowRight, Info, LinkIcon, Lock } from "./Icons";
import {
  fetchScanStatus,
  getRuntimeConfig,
  submitScan,
  type ScanStatus,
} from "./lib";

const FEATURES = [
  {
    index: "01",
    title: "Secrets",
    body: "Hardcoded API keys, tokens, and credentials left in source files.",
  },
  {
    index: "02",
    title: "Dependencies",
    body: "Known vulnerable npm packages from your lockfile, checked against the OSV database.",
  },
  {
    index: "03",
    title: "Code patterns",
    body: "A fixed Semgrep ruleset for common JavaScript and TypeScript risks.",
  },
];

const STAGE_ORDER = ["fetch", "scan", "llm", "report"];

const STAGE_COPY: Record<string, { title: string; detail: string }> = {
  queued: { title: "Waiting to start", detail: "Your scan is queued." },
  fetch: {
    title: "Fetching repository",
    detail: "Downloading a shallow copy into a temporary workspace.",
  },
  scan: {
    title: "Running scanners",
    detail:
      "Checking secrets, dependencies, and code patterns in an isolated container.",
  },
  llm: {
    title: "Explaining findings",
    detail: "Asking the AI reviewer for plain-language explanations.",
  },
  report: {
    title: "Writing report",
    detail: "Preparing your findings and opening the report.",
  },
};

function validRepoUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const parts = url.pathname.split("/").filter(Boolean);
    return (
      url.protocol === "https:" &&
      url.hostname === "github.com" &&
      parts.length === 2
    );
  } catch {
    return false;
  }
}

export default function ScanPage() {
  const navigate = useNavigate();
  const [repoUrl, setRepoUrl] = useState("");
  const [owns, setOwns] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [phase, setPhase] = useState<"form" | "progress">("form");
  const [progress, setProgress] = useState<ScanStatus>({
    status: "queued",
    stage: "queued",
  });
  const [errors, setErrors] = useState<{
    repo?: string;
    owns?: string;
    form?: string;
  }>({});

  const urlRef = useRef<HTMLInputElement>(null);
  const ownsRef = useRef<HTMLInputElement>(null);
  const pollTimer = useRef<number | undefined>(undefined);
  const mounted = useRef(true);

  useEffect(
    () => () => {
      mounted.current = false;
      if (pollTimer.current) window.clearTimeout(pollTimer.current);
    },
    []
  );

  function startPolling(statusUrl: string, reportUrl: string) {
    let failures = 0;

    async function tick() {
      try {
        const data = await fetchScanStatus(statusUrl);
        if (!mounted.current) return;
        failures = 0;
        setProgress(data);
        if (data.status === "complete" || data.status === "partial") {
          navigate(reportUrl);
          return;
        }
        if (data.status === "failed") {
          setPhase("form");
          setSubmitting(false);
          setErrors({
            form: data.error || "The scan failed before a report was created.",
          });
          return;
        }
      } catch {
        failures += 1;
        if (failures >= 4) {
          setPhase("form");
          setSubmitting(false);
          setErrors({
            form: "Lost connection while waiting for the scan. Try again.",
          });
          return;
        }
      }
      if (mounted.current) {
        pollTimer.current = window.setTimeout(tick, 2000);
      }
    }

    void tick();
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setErrors({});
    if (pollTimer.current) window.clearTimeout(pollTimer.current);

    const value = repoUrl.trim();
    if (!validRepoUrl(value)) {
      setErrors({
        repo: "Enter a public GitHub URL like https://github.com/owner/repo.",
      });
      urlRef.current?.focus();
      return;
    }
    if (!owns) {
      setErrors({
        owns: "Confirm you own this code or have permission to check it.",
      });
      ownsRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const data = await submitScan(value);
      setPhase("progress");
      setProgress({ status: "queued", stage: "queued" });
      startPolling(data.status_url, data.report_url);
    } catch (error) {
      setSubmitting(false);
      setErrors({
        form:
          error instanceof Error
            ? error.message
            : "The scan could not be started. Try again.",
      });
    }
  }

  const config = getRuntimeConfig();
  const disclosure = config.llm_enabled
    ? `Code snippets are sent to an LLM provider (${config.llm_provider ?? "the configured provider"}). Free AI services may keep or train on them.`
    : "No code leaves this server: AI explanations are off.";

  const stageIdx = STAGE_ORDER.indexOf(progress.stage ?? "");
  const copy = STAGE_COPY[progress.stage ?? ""] ?? {
    title: "Scanning repository",
    detail: "Working on your scan.",
  };

  function stepState(step: string): "done" | "active" | "pending" {
    if (progress.status === "complete" || progress.status === "partial") {
      return "done";
    }
    const idx = STAGE_ORDER.indexOf(step);
    if (stageIdx === -1 || idx > stageIdx) return "pending";
    if (idx < stageIdx) return "done";
    return "active";
  }

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header mode="home" />

      <main id="main" className="pb-2">
        <div className="shell">
          <section className="mx-auto max-w-[840px] pt-[clamp(56px,10vw,96px)] pb-9 text-center max-[560px]:pt-12 max-[560px]:text-left">
            <h1 className="m-0 mb-[22px] text-[clamp(2.5rem,7vw,4.4rem)] font-semibold leading-[1.04] tracking-[-0.05em] text-balance text-ink">
              Check your app
              <br />
              <span className="font-normal text-ink-muted">before you share it.</span>
            </h1>
            <p className="mx-auto my-0 max-w-[590px] text-[clamp(1rem,1.8vw,1.125rem)] leading-[1.65] text-pretty text-ink-soft max-[560px]:ml-0">
              Scan a public GitHub repo for leaked secrets, vulnerable packages, and
              common JavaScript or TypeScript risks. Get a plain-language report you
              can act on.
            </p>
          </section>

          <section
            className="mx-auto mt-8 max-w-[680px] rounded-[22px] border border-edge bg-gradient-to-b from-panel/95 to-panel-soft/95 p-[clamp(22px,4vw,36px)] shadow-panel max-[560px]:rounded-[18px]"
            aria-labelledby="scan-heading"
          >
            <h2 id="scan-heading" className="sr-only">
              Scan a repository
            </h2>

            {phase === "form" ? (
              <form onSubmit={onSubmit} noValidate>
                <div>
                  <label
                    htmlFor="repo-url"
                    className="mb-2.5 block font-mono text-xs font-medium uppercase tracking-[0.1em] text-ink-muted"
                  >
                    Repository URL
                  </label>
                  <div className="relative">
                    <LinkIcon
                      className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-faint"
                      width={18}
                      height={18}
                    />
                    <input
                      ref={urlRef}
                      id="repo-url"
                      name="repo_url"
                      type="url"
                      inputMode="url"
                      autoComplete="url"
                      autoCapitalize="off"
                      spellCheck={false}
                      placeholder="https://github.com/you/your-app"
                      required
                      value={repoUrl}
                      onChange={(event) => setRepoUrl(event.target.value)}
                      aria-invalid={errors.repo ? true : undefined}
                      aria-describedby={
                        errors.repo ? "repo-help repo-error" : "repo-help"
                      }
                      className={`min-h-14 w-full rounded-xl border bg-input py-0 pl-[46px] pr-4 text-base text-ink transition-colors placeholder:text-ink-faint hover:border-slate-500 focus:border-run focus:outline-2 focus:outline-offset-2 focus:outline-run-bright ${
                        errors.repo ? "border-danger" : "border-edge-strong"
                      }`}
                    />
                  </div>
                  <p
                    id="repo-help"
                    className="mt-2.5 text-[13px] leading-normal text-ink-muted"
                  >
                    Public GitHub repositories only. Example:
                    https://github.com/owner/repo
                  </p>
                  {errors.repo && (
                    <p
                      id="repo-error"
                      role="alert"
                      className="mt-2 text-sm font-medium text-[#fca5a5]"
                    >
                      {errors.repo}
                    </p>
                  )}
                </div>

                <label
                  htmlFor="owns-code"
                  className="mt-5 flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm leading-normal text-ink-soft"
                >
                  <input
                    ref={ownsRef}
                    id="owns-code"
                    name="owns_code"
                    type="checkbox"
                    checked={owns}
                    onChange={(event) => setOwns(event.target.checked)}
                    aria-invalid={errors.owns ? true : undefined}
                    aria-describedby={errors.owns ? "owns-error" : undefined}
                    className="mt-0.5 h-[18px] w-[18px] shrink-0 cursor-pointer accent-run"
                  />
                  <span>I own this code or have permission to check it</span>
                </label>
                {errors.owns && (
                  <p
                    id="owns-error"
                    role="alert"
                    className="mt-2 text-sm font-medium text-[#fca5a5]"
                  >
                    {errors.owns}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="group mt-[18px] inline-flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-xl border-0 bg-run px-5 text-base font-semibold text-run-ink shadow-[0_1px_0_rgba(255,255,255,0.2)_inset] transition-colors duration-200 hover:bg-run-bright active:translate-y-px disabled:translate-y-0 disabled:opacity-60"
                >
                  <span>{submitting ? "Starting scan…" : "Run security scan"}</span>
                  {!submitting && (
                    <ArrowRight
                      className="transition-transform duration-200 group-hover:translate-x-0.5"
                      width={18}
                      height={18}
                    />
                  )}
                </button>

                <p className="mt-5 flex items-start gap-2.5 border-t border-white/10 pt-4 text-[13px] leading-[1.55] text-ink-muted">
                  {config.llm_enabled ? (
                    <Info
                      className="mt-0.5 shrink-0 text-ink-faint"
                      width={15}
                      height={15}
                    />
                  ) : (
                    <Lock
                      className="mt-0.5 shrink-0 text-ink-faint"
                      width={15}
                      height={15}
                    />
                  )}
                  <span>{disclosure}</span>
                </p>

                {errors.form && (
                  <p role="alert" className="mt-2 text-sm font-medium text-[#fca5a5]">
                    {errors.form}
                  </p>
                )}
              </form>
            ) : (
              <div aria-live="polite">
                <div className="flex items-center gap-3.5">
                  <Spinner className="h-5 w-5" />
                  <div>
                    <p className="m-0 text-lg font-semibold tracking-[-0.01em] text-ink">
                      {copy.title}
                    </p>
                    <p className="m-0 mt-1 text-sm text-ink-muted">{copy.detail}</p>
                  </div>
                </div>
                <ol
                  className="mt-6 grid list-none gap-2.5 p-0"
                  aria-label="Scan progress"
                >
                  {[
                    ["fetch", "Fetching repository"],
                    ["scan", "Running scanners"],
                    ["llm", "Explaining findings"],
                    ["report", "Writing report"],
                  ].map(([step, label]) => {
                    const state = stepState(step);
                    return (
                      <li
                        key={step}
                        className={`flex items-center gap-2.5 text-sm ${
                          state === "active"
                            ? "text-ink"
                            : state === "done"
                            ? "text-ink-muted"
                            : "text-ink-faint"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`h-[7px] w-[7px] shrink-0 rounded-full ${
                            state === "pending" ? "bg-current" : "bg-run"
                          }`}
                        />
                        {label}
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}
          </section>

          <section
            className="mt-[clamp(56px,9vw,88px)] grid grid-cols-1 border-y border-edge md:grid-cols-3"
            aria-label="What VibeCheck checks"
          >
            {FEATURES.map((feature, index) => (
              <article
                key={feature.title}
                className={`border-b border-edge py-7 pr-7 last:border-b-0 md:border-b-0 md:border-r md:pl-7 md:last:border-r-0 ${
                  index === 0 ? "md:pl-0" : ""
                } ${index === FEATURES.length - 1 ? "md:pr-0" : ""}`}
              >
                <p className="m-0 font-mono text-xs uppercase tracking-[0.1em] text-run">
                  {feature.index}
                </p>
                <h2 className="mb-2 mt-3 text-lg font-semibold tracking-[-0.015em] text-ink">
                  {feature.title}
                </h2>
                <p className="m-0 text-sm leading-[1.6] text-ink-muted">
                  {feature.body}
                </p>
              </article>
            ))}
          </section>
        </div>
      </main>

      <footer className="mt-[clamp(48px,7vw,72px)] border-t border-edge">
        <div className="shell pt-7 pb-11 text-[13px] text-ink-muted">
          <p className="m-0 max-w-[60ch]">
            VibeCheck is a static scanner, not a penetration test. No findings does
            not mean the app is secure.
          </p>
        </div>
      </footer>
    </>
  );
}
