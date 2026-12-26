import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Check, Copy, ShieldCheck } from "./Icons";

export function Header({ mode }: { mode: "home" | "report" }) {
  return (
    <header className="sticky top-0 z-10 border-b border-white/10 bg-canvas/80 backdrop-blur-md">
      <div className="shell flex min-h-[70px] items-center justify-between gap-4 max-[560px]:min-h-[62px]">
        <Link
          className="inline-flex min-h-11 items-center gap-2.5 text-ink no-underline hover:text-ink"
          to="/"
          aria-label="VibeCheck home"
        >
          <span className="grid h-[30px] w-[30px] place-items-center rounded-[9px] border border-run/30 bg-run/10 text-run">
            <ShieldCheck width={18} height={18} />
          </span>
          <span className="text-[17px] font-semibold tracking-[-0.02em]">
            VibeCheck
          </span>
        </Link>

        {mode === "home" ? (
          <a
            className="inline-flex min-h-11 items-center gap-1.5 px-1 text-sm text-ink-muted no-underline transition-colors hover:text-ink"
            href="https://github.com/vessel-69/vibecheck"
            target="_blank"
            rel="noreferrer noopener"
          >
            GitHub
            <ArrowUpRight width={13} height={13} />
          </a>
        ) : (
          <Link
            className="inline-flex min-h-11 items-center gap-1.5 px-1 text-sm text-ink-muted no-underline transition-colors hover:text-ink"
            to="/"
          >
            New scan
            <ArrowRight width={15} height={15} />
          </Link>
        )}
      </div>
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
          ? "border-run/40 text-green-300"
          : "border-edge text-ink-soft hover:border-ink-muted hover:text-ink"
      }`}
    >
      {copied ? (
        <Check width={13} height={13} />
      ) : (
        <Copy width={13} height={13} />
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
      className={`inline-block shrink-0 animate-spin rounded-full border-2 border-white/15 border-t-run ${className}`}
    />
  );
}
