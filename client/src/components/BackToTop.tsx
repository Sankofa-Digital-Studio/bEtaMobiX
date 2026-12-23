import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { motion } from "../interaction";

export function BackToTop() {
  const [state, setState] = useState<"hidden" | "faint" | "visible">("hidden");

  useEffect(() => {
    let stopped: number;
    let fade: number;
    function cancel() {
      window.clearTimeout(stopped);
      window.clearTimeout(fade);
    }
    function onScroll() {
      cancel();
      if (window.scrollY < 48) {
        setState("hidden");
        return;
      }
      setState("faint");
      stopped = window.setTimeout(() => {
        setState("visible");
        fade = window.setTimeout(() => setState("faint"), 2000);
      }, 120);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancel();
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  if (state === "hidden") return null;
  return (
    <button type="button" aria-label="Back to top" title="Back to top"
      className="studio-top" data-state={state}
      onClick={() => {
        document.querySelector<HTMLButtonElement>("header button")?.focus({ preventScroll: true });
        window.scrollTo({ top: 0, behavior: motion() });
      }}>
      <ArrowUp size={24} aria-hidden="true" />
    </button>
  );
}
