"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { platformRequest } from "@/app/lib/platform-session";
import WorkspaceStyles from "./styles";

type Step = { key: string; target: string; title: string; text: string };
type ChecklistItem = { key: string; label: string; done: boolean; permission: string; href: string };
type Onboarding = {
  state: { tour_completed: boolean; tour_step: number; tour_dismissed?: boolean; checklist: Record<string, boolean> };
  steps: Step[];
  checklist: ChecklistItem[];
};

export const TOUR_EVENT = "aihub-start-tour";

export function startGuidedTour() {
  window.dispatchEvent(new Event(TOUR_EVENT));
}

function save(body: Record<string, unknown>) {
  return platformRequest("/api/workspace/onboarding", { method: "PUT", body }).catch(() => undefined);
}

/** First-run guided tour. Progress is stored per user and the tour can be replayed from the profile menu. */
export function GuidedTour() {
  const [data, setData] = useState<Onboarding | null>(null);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await platformRequest<Onboarding>("/api/workspace/onboarding");
      setData(res);
      return res;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load().then((res) => {
        if (res && !res.state.tour_completed && !res.state.tour_dismissed) {
          setIndex(Math.min(res.state.tour_step || 0, Math.max(0, res.steps.length - 1)));
          setOpen(true);
        }
      });
    }, 0);
    const replay = () => {
      void load().then(() => {
        setIndex(0);
        setOpen(true);
      });
    };
    window.addEventListener(TOUR_EVENT, replay);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(TOUR_EVENT, replay);
    };
  }, [load]);

  const step = data?.steps[index];

  useEffect(() => {
    if (!open || !step) return;
    const measure = () => {
      const el = document.querySelector(step.target);
      setRect(el ? el.getBoundingClientRect() : null);
    };
    measure();
    window.addEventListener("resize", measure);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        void save({ tourDismissed: true });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, step]);

  if (!open || !data || !step) return null;
  const last = index === data.steps.length - 1;

  const next = () => {
    if (last) {
      setOpen(false);
      void save({ tourCompleted: true, tourStep: 0 });
      return;
    }
    setIndex(index + 1);
    void save({ tourStep: index + 1 });
  };

  const cardStyle: React.CSSProperties = rect
    ? {
        position: "fixed",
        top: Math.min(window.innerHeight - 200, Math.max(12, rect.top + Math.min(rect.height, 80))),
        left: Math.min(window.innerWidth - 340, rect.right + 16),
      }
    : { position: "fixed", top: "40%", left: "50%", transform: "translate(-50%, -50%)" };

  return (
    <div className="aihub-root" role="dialog" aria-label="Guided tour" style={{ position: "fixed", inset: 0, zIndex: 1000, pointerEvents: "none" }}>
      <WorkspaceStyles />
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.35)", pointerEvents: "auto" }} />
      {rect && (
        <div
          style={{
            position: "fixed",
            top: rect.top - 4,
            left: rect.left - 4,
            width: rect.width + 8,
            height: rect.height + 8,
            border: "2px solid var(--purple)",
            borderRadius: 10,
            boxShadow: "0 0 0 9999px rgba(0,0,0,0.35)",
            background: "transparent",
          }}
        />
      )}
      <div className="aihub-card" style={{ ...cardStyle, width: 320, pointerEvents: "auto", marginBottom: 0, position: cardStyle.position }}>
        <div className="aihub-helper">
          Step {index + 1} of {data.steps.length}
        </div>
        <h3>{step.title}</h3>
        <div style={{ fontSize: 13, margin: "6px 0 14px" }}>{step.text}</div>
        <div className="aihub-actions" style={{ justifyContent: "space-between" }}>
          <button
            type="button"
            className="aihub-btn ghost small"
            onClick={() => {
              setOpen(false);
              void save({ tourDismissed: true });
            }}
          >
            Skip
          </button>
          <div className="aihub-actions">
            {index > 0 && (
              <button type="button" className="aihub-btn ghost small" onClick={() => setIndex(index - 1)}>
                Back
              </button>
            )}
            <button type="button" className="aihub-btn primary small" onClick={next}>
              {last ? "Done" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Role-aware getting started checklist. */
export function GettingStarted() {
  const [data, setData] = useState<Onboarding | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    platformRequest<Onboarding>("/api/workspace/onboarding")
      .then(setData)
      .catch(() => undefined);
  }, []);

  if (!data || hidden || data.checklist.length === 0) return null;
  if (data.state.checklist?.hidden) return null;
  const done = data.checklist.filter((item) => item.done || data.state.checklist?.[item.key]).length;
  if (done === data.checklist.length) return null;

  return (
    <div className="aihub-root" style={{ marginTop: 24 }}>
      <WorkspaceStyles />
      <div className="aihub-card">
        <div className="aihub-topbar" style={{ marginBottom: 8 }}>
          <div>
            <h3>Getting started</h3>
            <div className="hint" style={{ marginBottom: 0 }}>
              {done} of {data.checklist.length} complete
            </div>
          </div>
          <button
            type="button"
            className="aihub-btn ghost small"
            onClick={() => {
              setHidden(true);
              void save({ checklist: { hidden: true } });
            }}
          >
            Hide
          </button>
        </div>
        {data.checklist.map((item) => {
          const complete = item.done || Boolean(data.state.checklist?.[item.key]);
          return (
            <div key={item.key} className="aihub-check" style={{ justifyContent: "space-between", borderBottom: "1px solid var(--line)", padding: "8px 0" }}>
              <span style={{ textDecoration: complete ? "line-through" : undefined, color: complete ? "var(--gray)" : undefined }}>
                {complete ? "\u2713 " : "\u25CB "}
                {item.label}
              </span>
              {!complete && (
                <Link href={item.href} className="aihub-btn outline small">
                  Start
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
