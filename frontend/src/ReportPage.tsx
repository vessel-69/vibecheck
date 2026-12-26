import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CopyButton, Header, Spinner } from "./Chrome";
import { AlertTriangle, Check, ChevronRight, Info, Minus, X } from "./Icons";
import {
  fetchReport,
  formatDate,
  locationLabel,
  scannerLabel,
  urgencyLabel,
  type Finding,
  type Report,
} from "./lib";

const URGENCY_CLASS: Record<string, string> = {
  high: "border-red-200 bg-red-50 text-red-800",
  medium: "border-amber-200 bg-amber-50 text-amber-800",
  low: "border-neutral-200 bg-neutral-100 text-neutral-700",
};

function StatusBadge({ status }: { status: string }) {
  if (status === "complete") {
    return (
      <span className="inline-flex min-h-9 items-center gap-2 rounded-full border border-ink/20 bg-ink px-3 font-mono text-xs font-medium uppercase tracking-[0.07em] text-white">
        <Check width={14} height={14} />
        Scan complete
      </span>
    );
  }
  if (status === "partial") {
    return (
      <span className="inline-flex min-h-9 items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 font-mono text-xs font-medium uppercase tracking-[0.07em] text-amber-800">
        <AlertTriangle width={14} height={14} />
        Partly finished
      </span>
    );
  }
  return (
    <span className="inline-flex min-h-9 items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3 font-mono text-xs font-medium uppercase tracking-[0.07em] text-red-800">
      <X width={14} height={14} />
      Scan failed
    </span>
  );
}

function UrgencyBadge({ urgency }: { urgency: string }) {
  const key = ["high", "medium", "low"].includes(urgency) ? urgency : "low";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs uppercase tracking-[0.06em] ${
        URGENCY_CLASS[key]
      }`}
    >
      {key === "low" ? (
        <Minus width={13} height={13} />
      ) : (
        <AlertTriangle width={13} height={13} />
      )}
      {urgencyLabel(key)}
    </span>
  );
}

function MetaChips({ finding }: { finding: Finding }) {
  const location = locationLabel(finding);
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2.5">
      <UrgencyBadge urgency={finding.urgency} />
      <span className="rounded-md border border-edge bg-canvas-deep px-2 py-0.5 font-mono text-xs text-ink-muted">
        {scannerLabel(finding.scanner)}
      </span>
      {location && (
        <span className="rounded-md border border-edge bg-canvas-deep px-2 py-0.5 font-mono text-xs text-ink-muted [overflow-wrap:anywhere]">
          {location}
        </span>
      )}
      {finding.package && finding.file && (
        <span className="rounded-md border border-edge bg-canvas-deep px-2 py-0.5 font-mono text-xs text-ink-muted [overflow-wrap:anywhere]">
          {finding.version ? `${finding.package}@${finding.version}` : finding.package}
        </span>
      )}
    </div>
  );
}

function findingContext(finding: Finding): string {
  const title = finding.message || finding.rule_id || "Finding";
  const location = locationLabel(finding);
  return location ? `${title} at ${location}` : title;
}

function FindingCard({ finding }: { finding: Finding }) {
  const context = findingContext(finding);
  const rows: Array<[string, string | null]> = [
    ["What could happen", finding.what_could_happen],
    ["Where", finding.where],
    ["How to fix", finding.how_to_fix],
    ["Reviewer note", finding.reason],
  ];
  const explanation = rows.filter(([, value]) => Boolean(value));

  return (
    <article className="min-w-0 rounded-[18px] border border-edge bg-panel p-[clamp(18px,3vw,26px)]">
      <MetaChips finding={finding} />
      <h3 className="m-0 text-[19px] font-semibold leading-[1.35] tracking-[-0.01em] text-ink [overflow-wrap:anywhere]">
        {finding.message || finding.rule_id || "Finding"}
      </h3>

      {finding.snippet && (
        <div className="mt-3.5 overflow-hidden rounded-xl border border-edge bg-code">
          <div className="flex items-center justify-between gap-3 border-b border-edge px-3 py-1.5">
            <span className="font-mono text-xs uppercase tracking-[0.1em] text-ink-muted">
              Snippet
            </span>
            <CopyButton
              text={finding.snippet}
              label={`Copy snippet for ${context}`}
            />
          </div>
          <pre className="m-0 overflow-x-auto p-4 font-mono text-[13px] leading-[1.55] text-ink-soft">
            <code>{finding.snippet}</code>
          </pre>
        </div>
      )}

      {explanation.length > 0 && (
        <div className="mt-[18px] grid gap-4">
          {explanation.map(([label, value]) => (
            <div key={label} className="grid gap-1">
              <p className="m-0 font-mono text-xs uppercase tracking-[0.1em] text-ink-muted">
                {label}
              </p>
              <p className="m-0 whitespace-pre-line text-sm leading-[1.65] text-ink-soft [overflow-wrap:anywhere]">
                {value}
              </p>
            </div>
          ))}
        </div>
      )}

      {finding.label && (
        <p className="mt-4 flex items-start gap-2 text-[13px] leading-normal text-ink-muted">
          <Info className="mt-0.5 shrink-0" width={14} height={14} />
          <span>{finding.label}</span>
        </p>
      )}

      {finding.fix_prompt && (
        <div className="mt-[18px] border-t border-edge pt-4">
          <div className="mb-2.5 flex items-center justify-between gap-3">
            <span className="font-mono text-xs uppercase tracking-[0.1em] text-ink-muted">
              Copyable fix prompt
            </span>
            <CopyButton
              text={finding.fix_prompt}
              label={`Copy fix prompt for ${context}`}
            />
          </div>
          <pre className="m-0 whitespace-pre-wrap rounded-[10px] border border-edge bg-code p-3 font-mono text-xs leading-[1.55] text-ink-soft [overflow-wrap:anywhere]">
            <code>{finding.fix_prompt}</code>
          </pre>
        </div>
      )}
    </article>
  );
}

function DismissedItem({ finding }: { finding: Finding }) {
  return (
    <article className="rounded-xl border border-edge bg-panel/55 p-4">
      <h3 className="m-0 mb-1.5 text-[15px] font-medium text-ink">
        {finding.message || finding.rule_id || "Finding"}
      </h3>
      <MetaChips finding={finding} />
      {finding.reason && (
        <p className="m-0 whitespace-pre-line text-[13px] leading-[1.55] text-ink-muted [overflow-wrap:anywhere]">
          {finding.reason}
        </p>
      )}
    </article>
  );
}

function CoverageList({
  items,
  kind,
}: {
  items: string[];
  kind: "checked" | "dash";
}) {
  return (
    <ul className="m-0 grid list-none gap-2.5 p-0">
      {items.map((item) => (
        <li
          key={item}
          className="flex items-start gap-2.5 text-sm leading-normal text-ink-soft"
        >
          {kind === "checked" ? (
            <Check className="mt-[3px] shrink-0 text-run" width={15} height={15} />
          ) : (
            <Minus className="mt-[3px] shrink-0 text-ink-faint" width={15} height={15} />
          )}
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-edge px-5 py-[18px] last:border-b-0 sm:block sm:border-b-0 sm:border-r sm:last:border-r-0">
      <span className="mb-2 block font-mono text-xs uppercase tracking-[0.1em] text-ink-muted max-sm:mb-0">
        {label}
      </span>
      <span className="block text-[28px] font-semibold leading-[1.1] tracking-[-0.03em] tabular-nums text-ink">
        {value}
      </span>
    </div>
  );
}

function ReportView({ report }: { report: Report }) {
  const findings = Array.isArray(report.findings) ? report.findings : [];
  const dismissed = Array.isArray(report.dismissed) ? report.dismissed : [];
  const warnings = Array.isArray(report.warnings) ? report.warnings : [];
  const status = ["complete", "partial", "failed"].includes(report.status)
    ? report.status
    : "failed";
  const highCount = findings.filter((finding) => finding.urgency === "high").length;

  return (
    <div className="shell">
      <div className="mb-7 flex flex-wrap items-start justify-between gap-6">
        <div>
          <h1 className="m-0 mb-2.5 text-[clamp(2rem,5vw,3.25rem)] font-semibold leading-[1.08] tracking-[-0.04em] text-ink">
            Security report
          </h1>
          <p className="m-0 text-sm text-ink-muted">
            {report.generated_at ? `Generated ${formatDate(report.generated_at)}` : ""}
            {report.llm_enabled && report.llm_provider && (
              <span> · AI reviewer: {report.llm_provider}</span>
            )}
          </p>
        </div>
        <StatusBadge status={status} />
      </div>

      {warnings.length > 0 && (
        <div
          role="status"
          className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm leading-[1.55] text-amber-900"
        >
          <AlertTriangle className="mt-0.5 shrink-0" width={18} height={18} />
          <ul className="m-0 grid list-disc gap-1 pl-[18px]">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      <div
        className="mb-10 grid grid-cols-1 overflow-hidden rounded-2xl border border-edge bg-panel sm:grid-cols-3"
        aria-label="Report summary"
      >
        <Metric label="Active findings" value={String(findings.length)} />
        <Metric label="High priority" value={String(highCount)} />
        <Metric label="Dismissed" value={String(dismissed.length)} />
      </div>

      <section aria-labelledby="findings-heading">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2
            id="findings-heading"
            className="m-0 text-[22px] font-semibold tracking-[-0.025em] text-ink"
          >
            Findings
          </h2>
          <span className="font-mono text-xs text-ink-muted">
            {findings.length === 1 ? "1 active" : `${findings.length} active`}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-4">
          {findings.length === 0 ? (
            <div className="rounded-2xl border border-edge bg-panel px-6 py-7 text-[15px] leading-[1.6] text-ink-soft">
              No active findings in the checks that ran. That does not mean the
              app is secure.
            </div>
          ) : (
            findings.map((finding, index) => (
              <FindingCard key={`${finding.rule_id}-${index}`} finding={finding} />
            ))
          )}
        </div>
      </section>

      {dismissed.length > 0 && (
        <details className="group mt-8 rounded-2xl border border-edge bg-panel">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 px-[18px] py-3.5 text-sm text-ink-soft [&::-webkit-details-marker]:hidden">
            <ChevronRight
              className="shrink-0 text-ink-muted transition-transform duration-200 group-open:rotate-90"
              width={16}
              height={16}
            />
            <span>Checked and dismissed ({dismissed.length})</span>
          </summary>
          <div className="grid grid-cols-1 gap-3 px-[18px] pb-[18px]">
            {dismissed.map((finding, index) => (
              <DismissedItem
                key={`${finding.rule_id}-${index}`}
                finding={finding}
              />
            ))}
          </div>
        </details>
      )}

      <section
        className="mt-10 grid grid-cols-1 gap-6 border-t border-edge pt-7 md:grid-cols-2"
        aria-label="Scan coverage"
      >
        <div>
          <h2 className="m-0 mb-3.5 text-[15px] font-semibold text-ink">
            What was checked
          </h2>
          <CoverageList items={report.checked ?? []} kind="checked" />
        </div>
        <div>
          <h2 className="m-0 mb-3.5 text-[15px] font-semibold text-ink">
            What was not checked
          </h2>
          <CoverageList items={report.not_checked ?? []} kind="dash" />
        </div>
      </section>

      <footer className="mt-10 flex flex-wrap items-baseline justify-between gap-5 border-t border-edge pt-6 text-sm text-ink-muted">
        <p className="m-0 max-w-[60ch]">
          {report.disclaimer || "No findings does not mean the app is secure."}
        </p>
        <Link
          className="inline-flex min-h-11 items-center text-ink-muted underline-offset-4 hover:text-ink"
          to="/"
        >
          Install &amp; Scan
        </Link>
      </footer>
    </div>
  );
}

export default function ReportPage() {
  const { token } = useParams();
  const [state, setState] = useState<
    | { kind: "loading" }
    | { kind: "error"; message?: string }
    | { kind: "ready"; report: Report }
  >({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setState({
        kind: "error",
        message:
          "This report link is invalid or has expired. Run a scan to get a new report.",
      });
      return;
    }
    fetchReport(token)
      .then((report) => {
        if (!cancelled) setState({ kind: "ready", report });
      })
      .catch(() => {
        if (!cancelled) setState({ kind: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header mode="report" />

      <main
        id="main"
        className="pt-[clamp(96px,10vw,124px)] pb-12"
      >
        {state.kind === "loading" && (
          <div
            role="status"
            aria-live="polite"
            className="flex min-h-[50vh] items-center justify-center gap-3 text-[15px] text-ink-muted"
          >
            <Spinner className="h-5 w-5" />
            <span>Loading report…</span>
          </div>
        )}

        {state.kind === "error" && (
          <div className="mx-auto mt-[10vh] max-w-[560px] rounded-[22px] border border-red-200 bg-red-50 p-7 text-center">
            <h1 className="m-0 mb-2 text-[22px] font-semibold tracking-[-0.02em] text-ink">
              Report not found
            </h1>
            <p className="m-0 mb-[18px] text-sm text-ink-soft">
              {state.message ??
                "This report link is invalid or has expired. Run a scan to get a new report."}
            </p>
            <Link
              className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-edge-strong px-4 text-sm font-medium text-ink transition-colors hover:border-ink-muted hover:bg-canvas-deep"
              to="/"
            >
              Install &amp; Scan
            </Link>
          </div>
        )}

        {state.kind === "ready" && <ReportView report={state.report} />}
      </main>
    </>
  );
}
