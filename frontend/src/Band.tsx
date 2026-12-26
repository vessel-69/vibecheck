import { useEffect, useRef } from "react";
import { BrandMark } from "./Chrome";
import { ArrowUpRight } from "./Icons";
import { getRuntimeConfig, llmDisclosure } from "./lib";

function hash(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function drawBandArt(canvas: HTMLCanvasElement) {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#f1f1ee";
  ctx.fillRect(0, 0, w, h);

  const cell = Math.max(12, w / 100);
  for (let gy = cell / 2; gy < h; gy += cell) {
    for (let gx = cell / 2; gx < w; gx += cell) {
      const u = gx / w;
      const v = gy / h;
      const wave =
        0.5 +
        0.5 *
          Math.sin(u * 11 + v * 5 + Math.sin(v * 7) * 1.2);
      const noise = hash(
        Math.floor(gx / cell) * 0.73 + 3.1,
        Math.floor(gy / cell) * 1.17 + 6.4
      );
      const leftFade = Math.min(1, Math.max(0, (u - 0.26) / 0.36));
      const bottomBoost = 0.55 + 0.45 * v;
      const intensity =
        Math.max(0, wave * 0.55 + noise * 0.45 - 0.38) *
        1.8 *
        leftFade *
        bottomBoost;
      if (intensity <= 0.02) continue;
      const r = cell * 0.34 * Math.min(1, intensity * 1.15);
      if (r < 0.5) continue;
      ctx.fillStyle = `rgba(17,17,17,${(0.08 + Math.min(1, intensity) * 0.28).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(gx, gy, r, 0, 6.2832);
      ctx.fill();
    }
  }
}

export function Band({ reduced }: { reduced: boolean }) {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawBandArt(canvas);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => drawBandArt(canvas));
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (reduced) return;
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section || !canvas) return;
    let raf = 0;
    const loop = () => {
      const rect = section.getBoundingClientRect();
      if (rect.bottom > -120 && rect.top < window.innerHeight + 120) {
        canvas.style.transform = `translate3d(0, ${(rect.top * 0.05).toFixed(1)}px, 0)`;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [reduced]);

  return (
    <section
      id="band"
      ref={sectionRef}
      className="band scroll-mt-24"
      aria-labelledby="band-title"
    >
      <canvas ref={canvasRef} className="band-bg" aria-hidden="true" />
      <div className="band-shade" aria-hidden="true" />
      <div className="shell relative flex h-full flex-col justify-end gap-10 pb-[clamp(40px,7vh,72px)] pt-28 md:flex-row md:items-end md:justify-between">
        <div className="rv max-w-[760px]" data-reveal>
          <p className="m-0 text-[12px] font-medium uppercase tracking-[0.16em] text-ink-muted">
            Static scan · JS / TS repos
          </p>
          <h2
            id="band-title"
            className="mt-4 mb-7 text-[clamp(3rem,8.4vw,7rem)] font-medium uppercase leading-[0.92] tracking-[-0.045em]"
          >
            <span className="mask-line">
              <span className="text-[#8b8b8b]">Before you</span>
            </span>
            <span className="mask-line">
              <span className="text-ink">share it.</span>
            </span>
          </h2>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
            <div className="glow-cta">
              <a href="#scan">Run a scan</a>
            </div>
            <a
              className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-soft no-underline transition-colors hover:text-ink"
              href="https://github.com/vessel-69/vibecheck"
              target="_blank"
              rel="noreferrer noopener"
            >
              View the code
              <ArrowUpRight width={14} height={14} />
            </a>
          </div>
        </div>

        <div
          className="rv shrink-0 text-left md:text-right"
          data-reveal
          style={{ transitionDelay: "120ms" }}
        >
          <p className="m-0 text-[clamp(2.8rem,5vw,4.2rem)] font-medium leading-none tracking-[-0.05em] text-ink">
            3
          </p>
          <p className="mt-2 mb-0 text-[12px] font-medium uppercase leading-[1.6] tracking-[0.16em] text-ink-muted">
            Scanners
            <br />
            One report
          </p>
        </div>
      </div>
    </section>
  );
}

const FOOTER_GROUPS = [
  {
    title: "Scan",
    links: [
      { label: "What it checks", href: "#checks", external: false },
      { label: "How it works", href: "#process", external: false },
      { label: "Start a scan", href: "#scan", external: false },
    ],
  },
  {
    title: "Project",
    links: [
      {
        label: "README",
        href: "https://github.com/vessel-69/vibecheck#readme",
        external: true,
      },
      {
        label: "Agent guide",
        href: "https://github.com/vessel-69/vibecheck/blob/main/AGENTS.md",
        external: true,
      },
      {
        label: "Security policy",
        href: "https://github.com/vessel-69/vibecheck/blob/main/SECURITY.md",
        external: true,
      },
      {
        label: "MIT license",
        href: "https://github.com/vessel-69/vibecheck/blob/main/LICENSE",
        external: true,
      },
    ],
  },
  {
    title: "Connect",
    links: [
      {
        label: "GitHub",
        href: "https://github.com/vessel-69/vibecheck",
        external: true,
      },
      {
        label: "Issues",
        href: "https://github.com/vessel-69/vibecheck/issues",
        external: true,
      },
      {
        label: "Report a vulnerability",
        href: "https://github.com/vessel-69/vibecheck/security/advisories/new",
        external: true,
      },
    ],
  },
];

export function SiteFooter() {
  const config = getRuntimeConfig();
  return (
    <footer
      id="footer"
      className="relative overflow-hidden border-t border-edge bg-canvas"
    >
      <div className="shell pt-[clamp(44px,5vw,72px)]">
        <div className="flex flex-col gap-7 rounded-[20px] border border-edge bg-panel p-[clamp(22px,3.4vw,38px)] shadow-[0_1px_2px_rgba(17,17,17,0.04)] md:flex-row md:items-center md:justify-between">
          <div>
            <p className="m-0 text-[clamp(1.15rem,1.9vw,1.45rem)] font-medium tracking-[-0.025em] text-ink">
              Scan before you share.
            </p>
            <p className="mt-2.5 mb-0 max-w-[46ch] text-sm leading-[1.55] text-ink-muted">
              Leaked secrets, vulnerable packages, and risky patterns, checked
              before you ship. One report, raw or explained.
            </p>
          </div>
          <a
            className="inline-flex min-h-11 shrink-0 items-center justify-center self-start rounded-full bg-ink px-5 text-[13.5px] font-medium text-white no-underline transition-transform duration-200 hover:-translate-y-px md:self-auto"
            href="#scan"
          >
            Run a scan
          </a>
        </div>

        <div className="mt-[clamp(48px,6vw,76px)] grid gap-10 md:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))] lg:gap-14">
          <div>
            <a
              className="inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-ink no-underline"
              href="#hero"
              aria-label="VibeCheck back to top"
            >
              <BrandMark width={18} height={20} />
              VibeCheck
            </a>
            <p className="mt-3 mb-0 max-w-[28ch] text-sm leading-[1.6] text-ink-muted">
              Static security scans for JavaScript and TypeScript apps.
            </p>
            <p className="mt-2.5 mb-0 text-sm text-ink-muted">
              © 2026 VibeCheck
            </p>
          </div>

          <nav aria-label="Footer" className="contents">
            {FOOTER_GROUPS.map((group) => (
              <div key={group.title}>
                <h3 className="m-0 text-[13px] font-medium text-ink-faint">
                  {group.title}
                </h3>
                <ul className="mt-3 grid list-none gap-0.5 p-0">
                  {group.links.map((link) => (
                    <li key={link.label}>
                      <a
                        className="inline-flex min-h-11 items-center text-sm text-ink-soft no-underline transition-colors hover:text-ink"
                        href={link.href}
                        {...(link.external
                          ? { target: "_blank", rel: "noreferrer noopener" }
                          : {})}
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-[clamp(40px,5vw,64px)] grid gap-6 border-t border-edge pt-7 md:grid-cols-2 md:gap-12">
          <div id="disclaimer" className="scroll-mt-24">
            <p className="m-0 text-[12px] font-medium uppercase tracking-[0.14em] text-ink-faint">
              Disclaimer
            </p>
            <p className="mt-2 mb-0 max-w-[50ch] text-[13px] leading-[1.6] text-ink-muted">
              No findings does not mean the app is secure. VibeCheck is a
              static scanner, not a penetration test.
            </p>
          </div>
          <div id="privacy" className="scroll-mt-24">
            <p className="m-0 text-[12px] font-medium uppercase tracking-[0.14em] text-ink-faint">
              Privacy
            </p>
            <p className="mt-2 mb-0 max-w-[52ch] text-[13px] leading-[1.6] text-ink-muted">
              {llmDisclosure(config)}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-x-6 text-[13px] text-ink-muted">
          <a
            className="inline-flex min-h-11 items-center no-underline transition-colors hover:text-ink"
            href="#privacy"
          >
            Privacy
          </a>
          <a
            className="inline-flex min-h-11 items-center no-underline transition-colors hover:text-ink"
            href="#disclaimer"
          >
            Disclaimer
          </a>
          <a
            className="inline-flex min-h-11 items-center no-underline transition-colors hover:text-ink"
            href="https://github.com/vessel-69/vibecheck/blob/main/SECURITY.md"
            target="_blank"
            rel="noreferrer noopener"
          >
            Security
          </a>
          <a
            className="inline-flex min-h-11 items-center no-underline transition-colors hover:text-ink"
            href="https://github.com/vessel-69/vibecheck/blob/main/LICENSE"
            target="_blank"
            rel="noreferrer noopener"
          >
            License
          </a>
        </div>
      </div>

      <div className="footer-wordmark" aria-hidden="true">
        <span className="footer-wordmark-base">vibecheck</span>
        <span className="footer-wordmark-dots">vibecheck</span>
      </div>
    </footer>
  );
}
