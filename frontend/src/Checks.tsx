import { useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "./Icons";

type Check = {
  id: "secrets" | "deps" | "patterns";
  index: string;
  title: [string, string];
  tool: string;
  body: string;
};

const CHECKS: Check[] = [
  {
    id: "secrets",
    index: "01",
    title: ["Hardcoded", "secrets"],
    tool: "Gitleaks",
    body: "Finds API keys, tokens, and credentials left in source files. Anything that looks like a secret is masked as [REDACTED:<rule_id>] before it is stored or sent to an LLM.",
  },
  {
    id: "deps",
    index: "02",
    title: ["Vulnerable", "packages"],
    tool: "OSV-Scanner",
    body: "Reads lockfiles and checks installed package versions against the OSV database. If the database is stale or a lockfile is missing, the report says so instead of guessing.",
  },
  {
    id: "patterns",
    index: "03",
    title: ["Risky code", "patterns"],
    tool: "Semgrep",
    body: "Runs a fixed Semgrep ruleset for common JavaScript and TypeScript risks. The report lists what was checked and what was not, so the gaps stay visible.",
  },
];

function CheckVisual({ kind }: { kind: Check["id"] }) {
  if (kind === "secrets") {
    return (
      <div className="cv cv-secrets" aria-hidden="true">
        <div className="cv-bar">
          <span className="cv-dots">
            <i />
            <i />
            <i />
          </span>
          <span>src/config.ts</span>
        </div>
        <pre className="cv-code">
          {`const client = createClient({\n  projectId: "app-prod",\n  apiKey: `}
          <mark>[REDACTED:generic-api-key]</mark>
          {`,\n  region: "eu-west",\n});`}
        </pre>
        <div className="cv-caption">
          <span className="cv-pill cv-pill-run">secret masked</span>
          <span>before storage</span>
        </div>
      </div>
    );
  }

  if (kind === "deps") {
    return (
      <div className="cv cv-deps" aria-hidden="true">
        <div className="cv-bar">
          <span className="cv-dots">
            <i />
            <i />
            <i />
          </span>
          <span>package-lock.json</span>
        </div>
        <div className="cv-table">
          <div className="cv-tr cv-head">
            <span>package</span>
            <span>version</span>
            <span>status</span>
          </div>
          <div className="cv-tr">
            <span>api-router</span>
            <span>2.4.0</span>
            <span className="cv-ok">ok</span>
          </div>
          <div className="cv-tr cv-hit">
            <span>demo-package</span>
            <span>1.0.0</span>
            <span className="cv-warn">advisory match</span>
          </div>
          <div className="cv-tr">
            <span>schema-kit</span>
            <span>3.1.2</span>
            <span className="cv-ok">ok</span>
          </div>
        </div>
        <div className="cv-caption">
          <span className="cv-pill cv-pill-warn">OSV match</span>
          <span>checked against advisory DB</span>
        </div>
      </div>
    );
  }

  return (
    <div className="cv cv-patterns" aria-hidden="true">
      <div className="cv-bar">
        <span className="cv-dots">
          <i />
          <i />
          <i />
        </span>
        <span>src/render.ts</span>
      </div>
      <pre className="cv-code">
        {`export function render(input: string) {\n  `}
        <mark>eval(input)</mark>
        {`;\n  target.innerHTML = input;\n}`}
      </pre>
      <div className="cv-caption">
        <span className="cv-pill cv-pill-run">pattern match</span>
        <span>fixed Semgrep ruleset</span>
      </div>
    </div>
  );
}

function CheckBody({
  check,
  tabIndex,
}: {
  check: Check;
  tabIndex?: number;
}) {
  return (
    <>
      <p className="check-eyebrow m-0">Check {check.index} / 03</p>
      <h3 className="check-title m-0">
        {check.title[0]}
        <br />
        {check.title[1]}
      </h3>
      <div className="check-rule" aria-hidden="true" />
      <p className="check-tool-label m-0">Handled by</p>
      <p className="check-tool m-0">{check.tool}</p>
      <p className="check-body m-0">{check.body}</p>
      <a className="check-link" href="#scan" tabIndex={tabIndex}>
        Start a scan
        <ArrowRight width={13} height={13} />
      </a>
    </>
  );
}

function StaticChecks() {
  return (
    <section
      id="checks"
      className="scroll-mt-24 border-t border-edge bg-canvas-deep py-[clamp(76px,10vw,128px)]"
      aria-labelledby="checks-static-title"
    >
      <div className="shell">
        <p className="m-0 font-mono text-xs uppercase tracking-[0.18em] text-run">
          What gets checked
        </p>
        <h2
          id="checks-static-title"
          className="mt-4 mb-10 max-w-[16ch] text-[clamp(2.2rem,4.4vw,3.6rem)] font-semibold leading-[1.03] tracking-[-0.04em] text-ink"
        >
          Three scanners.{" "}
          <span className="font-normal text-ink-muted">One report.</span>
        </h2>
        <div className="grid gap-5 md:grid-cols-3">
          {CHECKS.map((check) => (
            <article
              key={check.id}
              className="static-check flex flex-col rounded-[18px] border border-edge bg-panel p-6"
            >
              <CheckBody check={check} />
              <div className="relative mt-6 h-[240px] overflow-hidden rounded-[14px]">
                <CheckVisual kind={check.id} />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function PinnedChecks() {
  const sectionRef = useRef<HTMLElement>(null);
  const slideRefs = useRef<Array<HTMLElement | null>>([]);
  const textRefs = useRef<Array<HTMLDivElement | null>>([]);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const fillRef = useRef<HTMLSpanElement>(null);
  const activeRef = useRef(0);
  const [active, setActive] = useState(0);
  const count = CHECKS.length;

  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const metrics = () => {
      const w = window.innerWidth;
      const small = w <= 820;
      const pitch = small ? w : w * 0.8;
      const travel = pitch * (count - 1) * (small ? 1.06 : 1);
      return { w, small, pitch, travel };
    };

    const size = () => {
      const { travel } = metrics();
      section.style.height = `${window.innerHeight + travel}px`;
    };
    size();

    let raf = 0;
    const loop = () => {
      const { pitch, travel, w } = metrics();
      const rect = section.getBoundingClientRect();
      const total = Math.max(1, section.offsetHeight - window.innerHeight);
      const p = Math.max(0, Math.min(1, -rect.top / total));
      const x = -p * travel;

      for (let i = 0; i < count; i++) {
        const slideX = i * pitch + x;
        const slide = slideRefs.current[i];
        if (slide) {
          slide.style.transform = `translate3d(${slideX.toFixed(2)}px, 0, 0)`;
        }
        const text = textRefs.current[i];
        if (text) {
          const opacity = Math.max(
            0.12,
            Math.min(1, 1 - (Math.abs(slideX) / pitch) * 1.1)
          );
          text.style.opacity = opacity.toFixed(3);
        }
        const card = cardRefs.current[i];
        if (card) {
          const d = slideX / w;
          const rot = Math.max(
            -62,
            Math.min(32, d < 0 ? d * 120 : d * 70)
          );
          card.style.transform = `perspective(${Math.round(
            w * 0.9
          )}px) rotateY(${rot.toFixed(2)}deg)`;
          card.style.transformOrigin = d < 0 ? "100% 50%" : "0% 50%";
        }
      }

      if (fillRef.current) {
        fillRef.current.style.width = `${(p * 100).toFixed(2)}%`;
      }

      const next = Math.max(0, Math.min(count - 1, Math.round(p * (count - 1))));
      if (next !== activeRef.current) {
        activeRef.current = next;
        setActive(next);
      }
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    window.addEventListener("resize", size);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", size);
    };
  }, [count]);

  function goTo(index: number) {
    const section = sectionRef.current;
    if (!section) return;
    const target = Math.max(0, Math.min(count - 1, index));
    const top = section.getBoundingClientRect().top + window.scrollY;
    const total = Math.max(1, section.offsetHeight - window.innerHeight);
    const p = target / (count - 1);
    window.scrollTo({ top: top + p * total, behavior: "smooth" });
  }

  return (
    <section
      id="checks"
      ref={sectionRef}
      className="checks scroll-mt-24"
      aria-label="What VibeCheck checks"
    >
      <h2 className="sr-only">What VibeCheck checks</h2>
      <div className="checks-stick">
        <div className="checks-track">
          {CHECKS.map((check, i) => (
            <article
              key={check.id}
              ref={(el) => {
                slideRefs.current[i] = el;
              }}
              className="check-slide"
            >
              <div
                ref={(el) => {
                  textRefs.current[i] = el;
                }}
                className="check-txt"
              >
                <CheckBody check={check} tabIndex={i === active ? undefined : -1} />
              </div>
              <div
                ref={(el) => {
                  cardRefs.current[i] = el;
                }}
                className="check-card"
              >
                <CheckVisual kind={check.id} />
              </div>
            </article>
          ))}
        </div>

        <div className="checks-progress" aria-hidden="true">
          <span ref={fillRef} />
        </div>

        <button
          type="button"
          className="checks-arrow checks-arrow-prev"
          onClick={() => goTo(active - 1)}
          disabled={active === 0}
          aria-label="Previous check"
        >
          <ChevronLeft width={22} height={22} />
        </button>
        <button
          type="button"
          className="checks-arrow checks-arrow-next"
          onClick={() => goTo(active + 1)}
          disabled={active === count - 1}
          aria-label="Next check"
        >
          <ChevronRight width={22} height={22} />
        </button>
      </div>
    </section>
  );
}

export default function Checks({ reduced }: { reduced: boolean }) {
  if (reduced) return <StaticChecks />;
  return <PinnedChecks />;
}
