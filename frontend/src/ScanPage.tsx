import { useEffect, useLayoutEffect } from "react";
import { Band, SiteFooter } from "./Band";
import Checks from "./Checks";
import { Header } from "./Chrome";
import Hero from "./Hero";
import Process from "./Process";
import Proof from "./Proof";
import ScanForm from "./ScanForm";
import { usePrefersReducedMotion } from "./useReducedMotion";

export default function ScanPage() {
  const reduced = usePrefersReducedMotion();

  useLayoutEffect(() => {
    const navigation = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    if (navigation?.type !== "reload") return;
    if (window.location.hash) {
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search
      );
    }
    window.scrollTo(0, 0);
    const frame = window.requestAnimationFrame(() => window.scrollTo(0, 0));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const elements = Array.from(
      document.querySelectorAll<HTMLElement>("[data-reveal]")
    );
    if (reduced || typeof IntersectionObserver === "undefined") {
      elements.forEach((el) => el.classList.add("in"));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.2, rootMargin: "0px 0px -6% 0px" }
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [reduced]);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header mode="home" />
      <main id="main">
        <Hero reduced={reduced} />
        <ScanForm />
        <Proof />
        <Checks reduced={reduced} />
        <Process reduced={reduced} />
        <Band reduced={reduced} />
      </main>
      <SiteFooter />
    </>
  );
}
