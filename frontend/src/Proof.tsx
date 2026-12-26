const STATS = [
  { value: "3", label: "Scanners in one pass" },
  { value: "0", label: "Lines of repo code executed" },
  { value: "1", label: "Batched AI request per scan" },
  { value: "7 days", label: "Report retention" },
];

export default function Proof() {
  return (
    <section
      id="proof"
      className="relative scroll-mt-24 border-t border-edge bg-canvas-deep py-[clamp(88px,12vw,154px)]"
      aria-labelledby="proof-title"
    >
      <div className="shell">
        <div className="grid gap-8 md:grid-cols-[1.15fr_0.85fr] md:items-end md:gap-12">
          <h2
            id="proof-title"
            data-reveal
            className="rv m-0 text-[clamp(2.5rem,5.2vw,4.6rem)] font-semibold leading-[1.02] tracking-[-0.045em] text-ink"
          >
            <span className="mask-line">
              <span>Reads your code.</span>
            </span>
            <span
              className="mask-line"
              style={{ transitionDelay: "80ms" }}
            >
              <span className="font-light text-ink-muted">
                Never runs it.
              </span>
            </span>
          </h2>
          <p
            data-reveal
            className="rv m-0 max-w-[48ch] text-[15px] leading-[1.72] text-ink-muted md:justify-self-end"
          >
            Gitleaks, Semgrep and OSV-Scanner run inside a locked-down
            container: no network, a read-only source mount, and all
            capabilities dropped. The temporary copy is deleted when the scan
            ends, and failures stay visible instead of turning into a clean
            result.
          </p>
        </div>

        <div
          data-reveal
          className="rv mt-[clamp(48px,7vw,84px)] grid grid-cols-2 overflow-hidden rounded-[16px] border border-edge lg:grid-cols-4"
          aria-label="Default scan limits"
        >
          {STATS.map((stat, index) => (
            <div
              key={stat.label}
              className={`flex flex-col gap-2 px-[clamp(16px,2.2vw,28px)] py-[clamp(20px,2.4vw,30px)] ${
                index % 2 === 1 ? "border-l border-edge" : ""
              } ${index > 1 ? "border-t border-edge lg:border-t-0" : ""} ${
                index > 0 ? "lg:border-l lg:border-edge" : ""
              }`}
            >
              <span className="text-[clamp(1.7rem,2.8vw,2.35rem)] font-medium leading-none tracking-[-0.04em] tabular-nums text-ink">
                {stat.value}
              </span>
              <span className="font-mono text-[12px] uppercase leading-[1.5] tracking-[0.15em] text-ink-muted">
                {stat.label}
              </span>
            </div>
          ))}
        </div>
        <p
          data-reveal
          className="rv mt-4 font-mono text-xs leading-normal text-ink-faint"
        >
          Default limits. Every cap can be changed with environment variables.
        </p>
      </div>
    </section>
  );
}
