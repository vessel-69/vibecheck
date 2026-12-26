import { useEffect, useState } from "react";
import { CopyButton } from "./Chrome";
import { ArrowUpRight, Check, Lock } from "./Icons";
import { usePrefersReducedMotion } from "./useReducedMotion";

const INSTALL_METHODS = [
  {
    label: "pip",
    command: "pip install vibecheck-api",
    hint: "Installs the CLI from PyPI. Python 3.11+ and Docker are still required.",
  },
  {
    label: "pipx",
    command: "pipx install vibecheck-api",
    hint: "Installs the CLI in its own environment. Python 3.11+ and Docker are still required.",
  },
  {
    label: "npm",
    command: "npm install -g vibecheck-api",
    hint: "Installs the wrapper. It needs Python 3.11+, uv, and Docker.",
  },
  {
    label: "docker",
    command: "docker build -t vibecheck-scanner docker/scanner",
    hint: "Builds the scanner image from a VibeCheck checkout. Run it once before your first scan.",
  },
];

export default function ScanForm() {
  const reduced = usePrefersReducedMotion();
  const [active, setActive] = useState(0);
  const [typedLength, setTypedLength] = useState(0);
  const method = INSTALL_METHODS[active];

  useEffect(() => {
    if (reduced) return;
    setTypedLength(0);
    let count = 0;
    const timer = window.setInterval(() => {
      count += 1;
      setTypedLength(count);
      if (count >= method.command.length) window.clearInterval(timer);
    }, 38);
    return () => window.clearInterval(timer);
  }, [method.command, reduced]);

  const chars = reduced ? method.command.length : Math.min(typedLength, method.command.length);
  const typed = method.command.slice(0, chars);
  const done = reduced || chars >= method.command.length;

  function choose(index: number) {
    if (index === active) return;
    setTypedLength(0);
    setActive(index);
  }

  return (
    <section
      id="scan"
      className="relative border-t border-edge bg-canvas py-[clamp(76px,10vw,128px)]"
      aria-labelledby="scan-title"
    >
      <div className="shell grid gap-10 lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)] lg:items-start lg:gap-14">
        <div className="rv lg:sticky lg:top-28" data-reveal>
          <p className="m-0 font-mono text-xs uppercase tracking-[0.18em] text-run">
            Install &amp; run
          </p>
          <h2
            id="scan-title"
            className="mt-4 mb-5 text-[clamp(2rem,4vw,3.4rem)] font-semibold leading-[1.02] tracking-[-0.045em] text-ink"
          >
            <span className="mask-line">
              <span>Install locally.</span>
            </span>
            <span className="mask-line" style={{ transitionDelay: "70ms" }}>
              <span className="font-normal text-ink-muted">
                Scan any repo.
              </span>
            </span>
          </h2>
          <p className="m-0 max-w-[46ch] text-[15px] leading-[1.7] text-ink-muted">
            Hosted scanning is not connected on this deployment. Install
            VibeCheck with pip, pipx, or npm, then point it at a public GitHub
            repo or a local directory.
          </p>
          <ul className="mt-7 grid list-none gap-3 p-0">
            {[
              "Python 3.11+ and Docker with a running daemon",
              "Build the scanner image once before the first scan",
              "Use --no-llm to keep scans off any LLM provider",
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

        <div className="rounded-[22px] border border-white/10 bg-[linear-gradient(160deg,#111922_0%,#0b1117_100%)] p-[clamp(18px,2.6vw,26px)] text-white shadow-[0_30px_70px_-45px_rgba(17,17,17,0.85)] max-[560px]:rounded-[18px]">
          <div
            role="group"
            aria-label="Install method"
            className="flex flex-wrap items-center gap-0.5 border-b border-white/10"
          >
            {INSTALL_METHODS.map((item, index) => (
              <button
                key={item.label}
                type="button"
                aria-pressed={active === index}
                onClick={() => choose(index)}
                className={`relative px-3 py-2.5 font-mono text-[11px] uppercase tracking-[0.14em] transition-colors focus-visible:outline-[#f7f7f5] ${
                  active === index
                    ? "text-white"
                    : "text-white/40 hover:text-white/70"
                }`}
              >
                {item.label}
                {active === index && (
                  <span
                    className="absolute inset-x-3 bottom-0 h-px bg-[#f59e0b]"
                    aria-hidden="true"
                  />
                )}
              </button>
            ))}
          </div>

          <div className="mt-4 overflow-hidden rounded-[14px] border border-white/10 bg-[#070d12] shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.16em] text-white/35">
              <span>{method.label}</span>
              <span>bash</span>
            </div>
            <div className="flex min-h-[84px] items-center gap-3 px-4 py-4">
              <code className="min-w-0 flex-1 whitespace-pre-wrap break-words font-mono text-[13px] leading-[1.65] text-[#f4f4f5]">
                <span aria-hidden="true">
                  <span className="select-none text-[#f59e0b]">$ </span>
                  {typed}
                  {!done && <span className="terminal-cursor" aria-hidden="true" />}
                </span>
                <span className="sr-only">{method.command}</span>
              </code>
              <div className="flex w-9 shrink-0 items-center justify-center">
                {done && (
                  <div className="terminal-copy-in">
                    <CopyButton
                      text={method.command}
                      label={`Copy ${method.label} command`}
                      appearance="terminal"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          <p className="mt-3 min-h-[2.9em] max-w-[46ch] text-[13px] leading-[1.55] text-white/50">
            {method.hint}
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] leading-[1.6] text-white/35">
            <span className="uppercase tracking-[0.12em]">Then scan</span>
            <code className="text-white/65">
              vibecheck scan &lt;url|dir&gt; --no-llm --format json
            </code>
          </p>

          <p
            id="scan-disclosure"
            className="mt-5 flex items-start gap-2.5 border-t border-white/10 pt-4 text-[13px] leading-[1.55] text-white/50"
          >
            <Lock
              className="mt-0.5 shrink-0 text-white/35"
              width={15}
              height={15}
            />
            <span>
              Scans run locally. With{" "}
              <code className="rounded bg-white/10 px-1 py-0.5 font-mono text-[12px] text-white/75">
                --no-llm
              </code>
              , nothing goes to an LLM. With an API key, only redacted finding
              snippets go to your chosen provider.
            </span>
          </p>

          <a
            className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm text-white/70 no-underline underline-offset-4 transition-colors hover:text-white hover:underline focus-visible:outline-[#f7f7f5]"
            href="https://github.com/vessel-69/vibecheck/blob/main/SETUP.md"
            target="_blank"
            rel="noreferrer noopener"
          >
            Read setup docs
            <ArrowUpRight width={14} height={14} />
          </a>
        </div>
      </div>
    </section>
  );
}
