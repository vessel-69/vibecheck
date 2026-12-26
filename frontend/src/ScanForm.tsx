import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Spinner } from "./Chrome";
import { ArrowRight, Check, Info, LinkIcon, Lock } from "./Icons";
import {
  fetchScanStatus,
  getRuntimeConfig,
  llmDisclosure,
  submitScan,
  type ScanStatus,
} from "./lib";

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

export default function ScanForm() {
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
  const disclosure = llmDisclosure(config);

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
    <section
      id="scan"
      className="relative scroll-mt-24 border-t border-edge bg-canvas py-[clamp(76px,10vw,128px)]"
      aria-labelledby="scan-title"
    >
      <div className="shell grid gap-10 lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)] lg:items-start lg:gap-14">
        <div className="rv lg:sticky lg:top-28" data-reveal>
          <p className="m-0 font-mono text-xs uppercase tracking-[0.18em] text-run">
            Start a scan
          </p>
          <h2
            id="scan-title"
            className="mt-4 mb-5 text-[clamp(2rem,4vw,3.4rem)] font-semibold leading-[1.02] tracking-[-0.045em] text-ink"
          >
            <span className="mask-line">
              <span>Point it at a repo.</span>
            </span>
            <span className="mask-line" style={{ transitionDelay: "70ms" }}>
              <span className="font-normal text-ink-muted">
                Get a clear report.
              </span>
            </span>
          </h2>
          <p className="m-0 max-w-[46ch] text-[15px] leading-[1.7] text-ink-muted">
            Public GitHub repositories only. VibeCheck clones a shallow copy,
            scans it in an isolated container, and deletes the copy when the
            scan ends.
          </p>
          <ul className="mt-7 grid list-none gap-3 p-0">
            {[
              "Secrets are redacted before storage or AI explanation.",
              "AI explanations are optional; raw findings always come back.",
              "Partial or failed scans carry a warning banner, never a pass.",
            ].map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 text-sm leading-normal text-ink-soft"
              >
                <Check
                  className="mt-[3px] shrink-0 text-run"
                  width={15}
                  height={15}
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div
          id="scan-form"
          className="rounded-[22px] border border-edge bg-gradient-to-b from-panel/95 to-panel-soft/95 p-[clamp(22px,4vw,36px)] shadow-panel max-[560px]:rounded-[18px]"
        >
          <h3 id="scan-form-heading" className="sr-only">
            Scan a repository
          </h3>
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
                    className={`min-h-14 w-full rounded-xl border bg-input py-0 pl-[46px] pr-4 text-base text-ink transition-colors placeholder:text-ink-faint hover:border-ink-muted focus:border-run focus:outline-2 focus:outline-offset-2 focus:outline-run-bright ${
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
                    className="mt-2 text-sm font-medium text-[#b42318]"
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
                  className="mt-2 text-sm font-medium text-[#b42318]"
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

              <p className="mt-5 flex items-start gap-2.5 border-t border-edge pt-4 text-[13px] leading-[1.55] text-ink-muted">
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
                <p role="alert" className="mt-2 text-sm font-medium text-[#b42318]">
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
        </div>
      </div>
    </section>
  );
}
