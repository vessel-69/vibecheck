import { CopyButton } from "./Chrome";
import { ArrowUpRight, Check, Lock } from "./Icons";

const INSTALL_METHODS = [
  { label: "pip", command: "pip install vibecheck-api" },
  { label: "pipx", command: "pipx install vibecheck-api" },
  { label: "npm", command: "npm install -g vibecheck-api" },
];

const BUILD_COMMAND = "docker build -t vibecheck-scanner docker/scanner";
const RUN_COMMAND =
  "vibecheck scan https://github.com/owner/repo --no-llm --format json";

function CommandRow({ label, command }: { label: string; command: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-edge bg-panel-soft p-2.5">
      <span className="w-11 shrink-0 font-mono text-xs uppercase tracking-[0.1em] text-ink-muted">
        {label}
      </span>
      <code className="order-3 w-full min-w-0 break-words font-mono text-xs leading-[1.5] text-ink-soft sm:order-2 sm:w-auto sm:flex-1">
        {command}
      </code>
      <span className="order-2 ml-auto sm:order-3">
        <CopyButton text={command} label={`Copy ${label} command`} />
      </span>
    </div>
  );
}

export default function ScanForm() {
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
            VibeCheck on your machine with pip, pipx, or npm, then point it at a
            public GitHub repository or local directory.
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

        <div className="rounded-[22px] border border-edge bg-panel p-[clamp(22px,4vw,36px)] shadow-panel max-[560px]:rounded-[18px]">
          <p className="m-0 font-mono text-xs uppercase tracking-[0.14em] text-ink-muted">
            Install
          </p>
          <div className="mt-3 grid gap-2.5">
            {INSTALL_METHODS.map((method) => (
              <CommandRow
                key={method.label}
                label={method.label}
                command={method.command}
              />
            ))}
          </div>

          <div className="mt-5 border-t border-edge pt-4">
            <p className="m-0 font-mono text-xs uppercase tracking-[0.14em] text-ink-muted">
              Build once, then scan
            </p>
            <div className="mt-3 grid gap-2.5">
              <CommandRow label="docker" command={BUILD_COMMAND} />
              <CommandRow label="run" command={RUN_COMMAND} />
            </div>
          </div>

          <p
            id="scan-disclosure"
            className="mt-5 flex items-start gap-2.5 border-t border-edge pt-4 text-[13px] leading-[1.55] text-ink-muted"
          >
            <Lock
              className="mt-0.5 shrink-0 text-ink-faint"
              width={15}
              height={15}
            />
            <span>
              Scans run locally. With <code>--no-llm</code> nothing goes to an
              LLM; with an API key, only redacted finding snippets go to your
              chosen provider.
            </span>
          </p>

          <a
            className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-soft no-underline underline-offset-4 hover:text-ink hover:underline"
            href="https://github.com/vessel-69/vibecheck#readme"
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
