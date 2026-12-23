import { useSyncExternalStore } from "react";

const labels = {
  app: "Loading app…",
  devices: "Updating devices…",
  checks: "Starting checks…",
  cypress: "Opening Cypress…",
  control: "Updating run…",
  comment: "Saving comment…",
  report: "Preparing report…",
  custom: "Updating custom checks…",
  relay: "Checking connection…",
  sync: "Syncing session…",
};
type Task = keyof typeof labels;
const active = new Set<Task>();
const listeners = new Set<() => void>();
const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => { listeners.delete(notify); };
};
function notify() {
  listeners.forEach(fn => fn());
}

export function usePending(...tasks: Task[]) {
  return useSyncExternalStore(subscribe, () =>
    tasks.some(task => active.has(task) || [...requests.values()].includes(task))
  );
}

// Claim the action synchronously, even before React paints disabled buttons.
export function guarded<T extends unknown[]>(task: Task, action: (...args: T) => Promise<void>) {
  return async (...args: T) => {
    if (active.has(task)) return;
    active.add(task);
    notify();
    try {
      await action(...args);
    } finally {
      active.delete(task);
      notify();
    }
  };
}

const requests = new Map<symbol, Task>();
export async function loadData(task: Task, url: string, options?: RequestInit) {
  const id = Symbol();
  requests.set(id, task);
  notify();
  try {
    return await fetch(url, options);
  } finally {
    requests.delete(id);
    notify();
  }
}

function currentTask() {
  const tasks = [...active, ...requests.values()];
  return tasks.find(task => task !== "sync") ?? tasks[0];
}

export function Progress() {
  const task = useSyncExternalStore(subscribe, currentTask);
  if (!task) return null;
  if (task === "sync") return <progress className="fixed inset-x-0 top-0 z-50 h-1 w-full" aria-label={labels.sync}/>;
  return <div role="status" className="pointer-events-none fixed inset-x-0 top-2 z-50 mx-auto flex w-fit max-w-[95vw] items-center gap-3 rounded-xl border border-cyan-500 bg-slate-950 px-4 py-2 text-sm text-white shadow-xl">
    <span className="size-4 rounded-full border-2 border-cyan-300 border-t-transparent motion-safe:animate-spin"/>
    {labels[task]}
  </div>;
}

export function motion(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
}

export function reveal(id: string) {
  requestAnimationFrame(() => {
    const target = document.getElementById(id);
    if (!target?.getClientRects().length || target.closest(".is-inactive")) return;
    const header = document.querySelector("header.sticky");
    window.scrollTo({
      top: window.scrollY + target.getBoundingClientRect().top - (header?.getBoundingClientRect().bottom ?? 0) - 12,
      behavior: motion(),
    });
  });
}
