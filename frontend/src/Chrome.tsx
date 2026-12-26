import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, X } from "./Icons";

export function BrandMark({
  width = 17,
  height = 19,
}: {
  width?: number;
  height?: number;
}) {
  return (
    <svg
      viewBox="0 0 18 20"
      width={width}
      height={height}
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="currentColor"
        d="M9 1 1.5 4v6c0 4 3 7.5 7.5 9 4.5-1.5 7.5-5 7.5-9V4L9 1Z"
      />
      <path
        fill="#f7f7f5"
        d="m5.7 9.9 1.6 1.6 3.5-3.5 1.1 1.1-4.6 4.6-2.7-2.7z"
      />
    </svg>
  );
}

export function Header({ mode }: { mode: "home" | "report" }) {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-edge/70 bg-canvas/85 backdrop-blur-md">
      <nav
        aria-label="Primary"
        className={
          mode === "home"
            ? "mx-auto flex max-w-[1440px] items-center justify-center gap-[clamp(18px,2.6vw,40px)] px-4 pt-2 text-[13.5px] max-[760px]:justify-between max-[760px]:px-[18px]"
            : "shell flex items-center justify-between pt-2 text-[13.5px]"
        }
      >
        <Link
          className="mr-2.5 inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-ink no-underline max-[760px]:mr-0"
          to="/"
          aria-label="VibeCheck home"
        >
          <BrandMark />
          VibeCheck
        </Link>

        {mode === "home" ? (
          <>
            <a
              className="hidden min-h-11 items-center text-[#3a3a3a] no-underline transition-colors hover:text-black min-[761px]:inline-flex"
              href="#checks"
            >
              Checks
            </a>
            <a
              className="hidden min-h-11 items-center text-[#3a3a3a] no-underline transition-colors hover:text-black min-[761px]:inline-flex"
              href="#process"
            >
              Process
            </a>
            <a
              className="hidden min-h-11 items-center text-[#3a3a3a] no-underline transition-colors hover:text-black min-[761px]:inline-flex"
              href="#scan-disclosure"
            >
              Privacy
            </a>
            <a
              className="hidden min-h-11 items-center text-[#3a3a3a] no-underline transition-colors hover:text-black min-[761px]:inline-flex"
              href="https://github.com/vessel-69/vibecheck"
              target="_blank"
              rel="noreferrer noopener"
            >
              GitHub
            </a>
            <div className="flex items-center gap-2 min-[761px]:contents">
              <button
                type="button"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-edge text-ink-soft transition-colors hover:text-ink min-[761px]:hidden"
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                aria-expanded={menuOpen}
                aria-controls="mobile-menu"
                onClick={() => setMenuOpen((open) => !open)}
              >
                {menuOpen ? (
                  <X width={18} height={18} />
                ) : (
                  <svg
                    viewBox="0 0 24 24"
                    width={18}
                    height={18}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d="M4 7h16M4 12h16M4 17h16" />
                  </svg>
                )}
              </button>
              <a
                className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-ink px-[21px] py-[10px] font-medium text-white no-underline transition-transform duration-200 hover:-translate-y-px"
                href="#scan"
                onClick={closeMenu}
              >
                Run a scan
              </a>
            </div>
          </>
        ) : (
          <Link
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-ink px-[21px] py-[10px] font-medium text-white no-underline transition-transform duration-200 hover:-translate-y-px"
            to="/"
          >
            New scan
          </Link>
        )}
      </nav>

      {mode === "home" && menuOpen && (
        <div
          id="mobile-menu"
          className="mx-4 mt-1 rounded-[18px] border border-edge bg-canvas p-2 text-sm shadow-[0_18px_50px_-24px_rgba(0,0,0,0.9)] min-[761px]:hidden"
        >
          <ul className="m-0 grid list-none gap-0.5 p-0">
            {[
              ["Checks", "#checks"],
              ["Process", "#process"],
              ["Privacy", "#scan-disclosure"],
            ].map(([label, href]) => (
              <li key={label}>
                <a
                  className="flex min-h-11 items-center rounded-xl px-3 text-ink-soft no-underline transition-colors hover:bg-canvas-deep hover:text-ink"
                  href={href}
                  onClick={closeMenu}
                >
                  {label}
                </a>
              </li>
            ))}
            <li>
              <a
                className="flex min-h-11 items-center rounded-xl px-3 text-ink-soft no-underline transition-colors hover:bg-canvas-deep hover:text-ink"
                href="https://github.com/vessel-69/vibecheck"
                target="_blank"
                rel="noreferrer noopener"
                onClick={closeMenu}
              >
                GitHub
              </a>
            </li>
          </ul>
        </div>
      )}
    </header>
  );
}

export function CopyButton({
  text,
  label = "Copy",
}: {
  text: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    []
  );

  async function copy() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      area.remove();
    }
    if (!ok) return;
    setCopied(true);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setCopied(false);
      timer.current = undefined;
    }, 1600);
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? "Copied" : label}
      className={`inline-flex min-h-11 min-w-11 items-center gap-1.5 rounded-lg border bg-transparent px-3 text-xs font-medium transition-colors ${
        copied
          ? "border-ink/30 text-ink"
          : "border-edge text-ink-soft hover:border-ink-muted hover:text-ink"
      }`}
    >
      {copied ? (
        <Check width={13} height={13} />
      ) : (
        <svg
          viewBox="0 0 24 24"
          width={13}
          height={13}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M8 8h12v12H8z" />
          <path d="M16 8V4H4v12h4" />
        </svg>
      )}
      <span>{copied ? "Copied" : "Copy"}</span>
      <span className="sr-only" role="status">
        {copied ? "Copied to clipboard." : ""}
      </span>
    </button>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 animate-spin rounded-full border-2 border-ink/15 border-t-ink ${className}`}
    />
  );
}
