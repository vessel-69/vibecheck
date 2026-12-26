import { useLayoutEffect, useRef, useState } from "react";
import { useMediaQuery } from "./useReducedMotion";

type StageKind = "fetch" | "scan" | "explain" | "report";

type Stage = {
  badge: string;
  label: string;
  title: [string, string];
  body: string;
  items: string[];
  kind: StageKind;
  caption: [string, string];
};

const STAGES: Stage[] = [
  {
    badge: "01",
    label: "Stage / Fetch",
    title: ["Clone the repo,", "then delete it."],
    body: "VibeCheck clones the public repo at depth 1 into a temporary directory, checks its size against the limit, and deletes it when the scan finishes.",
    items: ["Depth-1 clone", "100 MB default cap", "Deleted after scan"],
    kind: "fetch",
    caption: ["Workspace", "Temporary copy"],
  },
  {
    badge: "02",
    label: "Stage / Scan",
    title: ["Run three scanners,", "no network."],
    body: "Gitleaks, Semgrep, and OSV-Scanner run in a container with no network, a read-only source mount, and all capabilities dropped.",
    items: ["Gitleaks secrets", "Semgrep patterns", "OSV-Scanner lockfiles"],
    kind: "scan",
    caption: ["Container", "No network"],
  },
  {
    badge: "03",
    label: "Stage / Explain",
    title: ["Mask secrets,", "then explain."],
    body: "Secrets are masked as [REDACTED:<rule_id>] first. If AI is enabled, one batched request turns findings into plain language and fix prompts. If that request fails, the report keeps the raw findings.",
    items: ["Secrets masked", "One batched request", "Raw fallback on error"],
    kind: "explain",
    caption: ["AI reviewer", "Optional"],
  },
  {
    badge: "04",
    label: "Stage / Report",
    title: ["Rank findings,", "add fix prompts."],
    body: "Findings are ordered by urgency with file, line, and a copyable fix prompt. If a scanner fails or skips a check, the report shows a warning.",
    items: ["Priority ordered", "Copyable fix prompts", "Warnings never hidden"],
    kind: "report",
    caption: ["Report", "Share by link"],
  },
];

function StageVisual({ kind }: { kind: StageKind }) {
  if (kind === "fetch") {
    return (
      <div className="sv" aria-hidden="true">
        <div className="sv-bar">
          <span className="sv-dots">
            <i />
            <i />
            <i />
          </span>
          <span>fetch / clone</span>
        </div>
        <div className="sv-body">
          <p className="sv-cmd">
            <span className="sv-prompt">$</span> vibecheck scan{" "}
            <span className="sv-arg">https://github.com/you/app</span>
          </p>
          <div className="sv-progress">
            <span />
          </div>
          <ul className="sv-log">
            <li>Cloning depth 1…</li>
            <li>Checking size cap…</li>
            <li>Preparing read-only mount…</li>
          </ul>
          <div className="sv-foot">
            <span>temp workspace</span>
            <span>cleaned on exit</span>
          </div>
        </div>
      </div>
    );
  }

  if (kind === "scan") {
    return (
      <div className="sv" aria-hidden="true">
        <div className="sv-bar">
          <span className="sv-dots">
            <i />
            <i />
            <i />
          </span>
          <span>scan / container</span>
          <span className="sv-pill">network none</span>
        </div>
        <div className="sv-body">
          <div className="sv-scanners">
            {[
              ["Gitleaks", "secrets"],
              ["Semgrep", "patterns"],
              ["OSV-Scanner", "lockfiles"],
            ].map(([name, scope]) => (
              <div className="sv-scanner-row" key={name}>
                <span className="sv-dot" />
                <span className="sv-scanner-name">{name}</span>
                <span className="sv-scanner-scope">{scope}</span>
                <span className="sv-check">ok</span>
              </div>
            ))}
          </div>
          <pre className="sv-code">
            {`const apiKey = `}
            <mark>[REDACTED:generic-api-key]</mark>
            {`;`}
          </pre>
          <p className="sv-note">
            Source mounted read-only · capabilities dropped · memory and CPU
            capped
          </p>
        </div>
      </div>
    );
  }

  if (kind === "explain") {
    return (
      <div className="sv" aria-hidden="true">
        <div className="sv-bar">
          <span className="sv-dots">
            <i />
            <i />
            <i />
          </span>
          <span>explain / AI layer</span>
          <span className="sv-pill">optional</span>
        </div>
        <div className="sv-body">
          <div className="sv-compare">
            <div className="sv-panel">
              <span className="sv-mini">Raw finding</span>
              <p>Hardcoded secret in src/config.ts:3</p>
            </div>
            <span className="sv-arrow">↓</span>
            <div className="sv-panel">
              <span className="sv-mini">Plain language</span>
              <p>
                This key is visible to anyone with the repo. Revoke and replace
                it first, then move it into an environment variable.
              </p>
            </div>
          </div>
          <p className="sv-note">
            Secrets masked before the request · one batch · one retry
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="sv sv-report" aria-hidden="true">
      <div className="sv-bar">
        <span className="sv-dots">
          <i />
          <i />
          <i />
        </span>
        <span>report / link ready</span>
        <span className="sv-pill sv-pill-run">complete</span>
      </div>
      <div className="sv-body">
        <div className="sv-report-summary">
          <div>
            <span className="sv-report-num">3</span>
            <span className="sv-report-label">Findings</span>
          </div>
          <div>
            <span className="sv-report-num">1</span>
            <span className="sv-report-label">High priority</span>
          </div>
          <div>
            <span className="sv-report-num">3</span>
            <span className="sv-report-label">Fix prompts</span>
          </div>
        </div>

        <div className="sv-report-head">
          <span>Findings</span>
          <span>Ranked by urgency</span>
        </div>

        <div className="sv-report-list">
          <div className="sv-report-row sv-report-row-high">
            <span className="sv-urg sv-urg-high">High</span>
            <div>
              <strong>Hardcoded secret</strong>
              <span>src/config.ts:3</span>
            </div>
            <span className="sv-report-tool">Gitleaks</span>
          </div>
          <div className="sv-report-row sv-report-row-med">
            <span className="sv-urg sv-urg-med">Medium</span>
            <div>
              <strong>Vulnerable package</strong>
              <span>demo-package@1.0.0</span>
            </div>
            <span className="sv-report-tool">OSV</span>
          </div>
          <div className="sv-report-row sv-report-row-low">
            <span className="sv-urg sv-urg-low">Low</span>
            <div>
              <strong>Risky pattern</strong>
              <span>src/render.ts:4</span>
            </div>
            <span className="sv-report-tool">Semgrep</span>
          </div>
        </div>

        <div className="sv-fix">
          <div className="sv-fix-head">
            <span className="sv-mini">Copyable fix prompt</span>
            <span className="sv-fix-copy">Copy</span>
          </div>
          <p>Revoke and replace this key first. Deleting it from the code is not enough.</p>
        </div>
      </div>
    </div>
  );
}

function StageCopy({ stage }: { stage: Stage }) {
  return (
    <>
      <div className="stage-badge-row">
        <span className="stage-badge">{stage.badge}</span>
        <span className="stage-label">{stage.label}</span>
      </div>
      <h3 className="stage-title m-0">
        <span className="mask-line">
          <span>{stage.title[0]}</span>
        </span>
        <span className="mask-line" style={{ transitionDelay: "70ms" }}>
          <span>{stage.title[1]}</span>
        </span>
      </h3>
      <p className="stage-body m-0">{stage.body}</p>
      <ul className="stage-list m-0">
        {stage.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </>
  );
}

function StaticProcess() {
  return (
    <section
      id="process"
      className="border-t border-edge bg-canvas py-[clamp(76px,10vw,128px)]"
      aria-labelledby="process-title"
    >
      <div className="shell">
        <div className="flex flex-col gap-7 md:flex-row md:items-end md:justify-between">
          <h2
            id="process-title"
            className="m-0 max-w-[16ch] text-[clamp(2.2rem,4.4vw,3.6rem)] font-semibold leading-[1.04] tracking-[-0.04em] text-ink"
          >
            <span className="mask-line">
              <span>From raw repo</span>
            </span>
            <span className="mask-line">
              <span className="font-light text-ink-muted">
                to a clear <span className="text-run">next step.</span>
              </span>
            </span>
          </h2>
          <p className="m-0 max-w-[42ch] text-[15px] leading-[1.7] text-ink-muted md:text-right">
            A scan goes through four stages, from cloning the repo to producing
            the report. The container does the scanning. AI explanations are
            optional and only see redacted findings.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2">
          {STAGES.map((stage) => (
            <article
              key={stage.badge}
              className="static-process-card rounded-[18px] border border-edge bg-panel/45 p-6"
            >
              <StageCopy stage={stage} />
              <div className="static-stage-visual mt-6">
                <StageVisual kind={stage.kind} />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function PinnedProcess() {
  const stageRefs = useRef<Array<HTMLElement | null>>([]);
  const activeRef = useRef(0);
  const [active, setActive] = useState(0);

  useLayoutEffect(() => {
    let raf = 0;
    const loop = () => {
      const small = window.innerWidth <= 820;
      const mid = window.innerHeight / 2;
      let best = 0;
      let bestDist = Number.POSITIVE_INFINITY;
      stageRefs.current.forEach((el, i) => {
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const refPoint = small
          ? rect.top + window.innerHeight * 0.7
          : rect.top + rect.height / 2;
        const dist = Math.abs(refPoint - mid);
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
        }
      });
      if (best !== activeRef.current) {
        activeRef.current = best;
        setActive(best);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <section
      id="process"
      className="process border-t border-edge bg-canvas"
      aria-labelledby="process-title"
    >
      <div className="shell">
        <div className="flex flex-col gap-7 py-[clamp(84px,11vw,148px)] md:flex-row md:items-end md:justify-between">
          <h2
            id="process-title"
            data-reveal
            className="rv m-0 max-w-[18ch] text-[clamp(2.4rem,4.8vw,4rem)] font-semibold leading-[1.03] tracking-[-0.045em] text-ink"
          >
            <span className="mask-line">
              <span>From raw repo</span>
            </span>
            <span className="mask-line" style={{ transitionDelay: "80ms" }}>
              <span className="font-light text-ink-muted">
                to a clear <span className="text-run">next step.</span>
              </span>
            </span>
          </h2>
          <p
            data-reveal
            className="rv m-0 max-w-[40ch] text-[15px] leading-[1.72] text-ink-muted md:text-right"
          >
            A scan goes through four stages, from cloning the repo to producing
            the report. The container does the scanning. AI explanations are
            optional and only see redacted findings.
          </p>
        </div>
      </div>

      <div className="proc">
        <div className="proc-stages">
          {STAGES.map((stage, i) => (
            <article
              key={stage.badge}
              ref={(el) => {
                stageRefs.current[i] = el;
              }}
              className="stage"
            >
              <div className="stage-inner">
                <StageCopy stage={stage} />
              </div>
            </article>
          ))}
        </div>

        <div className="pcol">
          <div className="pcard">
            {STAGES.map((stage, i) => (
              <div
                key={stage.badge}
                className="proc-layer"
                style={{
                  clipPath:
                    i <= active ? "inset(0 0 0 0)" : "inset(0 0 0 100%)",
                }}
                aria-hidden="true"
              >
                <StageVisual kind={stage.kind} />
                <div className="stage-cap">
                  <span>{stage.caption[0]}</span>
                  <span>{stage.caption[1]}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Process({ reduced }: { reduced: boolean }) {
  const narrow = useMediaQuery("(max-width: 820px)");
  if (reduced || narrow) return <StaticProcess />;
  return <PinnedProcess />;
}
