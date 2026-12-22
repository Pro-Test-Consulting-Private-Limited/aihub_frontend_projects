"use client";
import { runtimeValue } from "@/app/lib/runtime-config";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMsal } from "@azure/msal-react";
import {
  TbChartLine,
  TbChevronDown,
  TbHistory,
  TbLayoutGrid,
  TbNetwork,
  TbReportSearch,
  TbShieldCheck,
  TbBrandSpeedtest,
  TbWorld,
  TbListCheck,
  TbGitBranch,
  TbLoader2,
  TbPhoto,
  TbAccessible,
} from "react-icons/tb";
import { useProjects } from "@/app/lib/projectsStore";
import type { Canvas, CanvasSummary, PresenceUser, SessionSnapshot } from "@/app/interfaces/appatlas";
import { AtlasError, atlasClient } from "@/app/services/appatlas";
import { CanvasFlow } from "./canvas-flow";
import { Explorer } from "./explorer";
import { ConnectAppsModal } from "./connect-apps-modal";
import { JiraPanel } from "./jira-panel";
import { SaveExecutionModal } from "./save-execution-modal";
import { SessionSetupModal } from "./session-setup-modal";
import { RecordingView } from "./recording-view";
import { ReplayPlayer } from "./replay-player";
import {
  emulationBodyFromPrefs,
  loadEmulationPrefs,
  type SessionEmulationPrefs,
} from "@/app/lib/session-emulation";
import { useApiSpec, useApiSpecView } from "@/app/hooks/use-api-spec";
import { clearCanvasSwagger, getCanvasSwagger, setCanvasSwagger, type CanvasSwagger } from "@/app/lib/canvas-swagger";
import { getCanvasFigma, setCanvasFigma, type CanvasFigma } from "@/app/lib/canvas-figma";
import { isLocalAuthBypassEnabled } from "@/app/lib/auth-bypass";
import { isSitUiV2Enabled } from "@/app/lib/sit-ui-v2";
import { UserProfileMenu } from "@/app/components/user-profile-menu";
import { fetchGraphProfilePhotoDataUrl, msalSelfKeys } from "@/app/lib/auth-client";

const FIGMA_DV_ENABLED = runtimeValue("figmaIntegration") === true;

const tabFallback = (
  <div className="flex h-full items-center justify-center gap-2 text-[13px] text-[#7E7E7E]">
    <TbLoader2 className="animate-spin" size={16} /> Loading…
  </div>
);

const ApiTestingView = dynamic(() => import("./api-testing-view").then((m) => m.ApiTestingView), {
  ssr: false,
  loading: () => tabFallback,
});
const CicdView = dynamic(() => import("./cicd-view").then((m) => m.CicdView), {
  ssr: false,
  loading: () => tabFallback,
});
const SitTestingView = dynamic(() => import("./sit-testing-view").then((m) => m.SitTestingView), {
  ssr: false,
  loading: () => tabFallback,
});
const SitTestingViewV2 = dynamic(() => import("./sit-v2/sit-v2-view").then((m) => m.SitTestingViewV2), {
  ssr: false,
  loading: () => tabFallback,
});
const CoverageOverview = dynamic(() => import("./coverage-overview").then((m) => m.CoverageOverview), {
  ssr: false,
  loading: () => tabFallback,
});
const ReportsView = dynamic(() => import("./reports-view").then((m) => m.ReportsView), {
  ssr: false,
  loading: () => tabFallback,
});
const SecurityOverview = dynamic(() => import("./security-overview").then((m) => m.SecurityOverview), {
  ssr: false,
  loading: () => tabFallback,
});
const PerformanceView = dynamic(() => import("./performance-view").then((m) => m.PerformanceView), {
  ssr: false,
  loading: () => tabFallback,
});
const DesignValidationView = dynamic(
  () => import("./design-validation-view").then((m) => m.DesignValidationView),
  { ssr: false, loading: () => tabFallback },
);
const AccessibilityView = dynamic(
  () => import("./accessibility-view").then((m) => m.AccessibilityView),
  { ssr: false, loading: () => tabFallback },
);

/** Order: Canvas, API, SIT, Visual Testing, Accessibility, CI/CD, Coverage, Security, Performance, Reports */
const BASE_TABS = [
  { id: "canvas", label: "Canvas", icon: TbLayoutGrid },
  { id: "api", label: "API Testing", icon: TbNetwork },
  { id: "sit", label: "SIT Testing", icon: TbListCheck },
  ...(FIGMA_DV_ENABLED
    ? ([{ id: "visual", label: "Visual Testing", icon: TbPhoto }] as const)
    : []),
  { id: "accessibility", label: "Accessibility", icon: TbAccessible },
  { id: "cicd", label: "CI/CD", icon: TbGitBranch, trial: "cicdPage" as const },
  { id: "coverage", label: "Coverage", icon: TbChartLine },
  { id: "security", label: "Security", icon: TbShieldCheck },
  { id: "performance", label: "Performance", icon: TbBrandSpeedtest },
  { id: "reports", label: "Reports", icon: TbReportSearch },
] as const;

type TabId = (typeof BASE_TABS)[number]["id"];

const hostOf = (url: string) => {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return "";
  }
};

const initials = (name: string) =>
  name
    .split(/[\s.@_-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

/** Only the id is kept: the snapshot's viewer URL carries a one-time login. */
const ACTIVE_SESSION_KEY = "appatlas-active-session";
/** "vnc" once the user picked the compatible viewer (their network blocks neko's WebRTC port). */
const VIEWER_PREF_KEY = "appatlas-viewer";
const LIVE_STATUSES: SessionSnapshot["status"][] = ["starting", "recording", "finishing"];

const AVATAR_COLORS = ["bg-[#3B82F6]", "bg-[#22C55E]", "bg-[#8664F2]", "bg-[#E1962E]"];

export default function AtlasWorkspace() {
  const { instance, accounts } = useMsal();
  const client = useMemo(() => atlasClient({ instance, accounts }), [instance, accounts]);
  /** Resolve once per mount (not inline in JSX) so minifiers cannot negate an IIFE flag check. */
  const sitUiV2 = useMemo(() => isSitUiV2Enabled(), []);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { projects, loading: projectsLoading } = useProjects();

  const projectId = searchParams.get("projectId");
  const project =
    projects.find((p) => p.id === projectId) ?? projects.find((p) => p.applicationUrl?.trim()) ?? projects[0] ?? null;
  const appUrl = project?.applicationUrl?.trim() ?? "";
  const host = hostOf(appUrl);

  const [tab, setTab] = useState<TabId>("canvas");
  const [projectMenu, setProjectMenu] = useState(false);
  const [explorerOpen, setExplorerOpen] = useState(true);
  const [mineOnly, setMineOnly] = useState(false);

  const [canvases, setCanvases] = useState<CanvasSummary[]>([]);
  const [canvasesLoading, setCanvasesLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [canvas, setCanvas] = useState<Canvas | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [recording, setRecording] = useState<SessionSnapshot | null>(null);
  const [unsaved, setUnsaved] = useState<SessionSnapshot | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupUrl, setSetupUrl] = useState<string | null>(null);
  const [replayOpen, setReplayOpen] = useState(false);

  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);
  const [panelNodeId, setPanelNodeId] = useState<string | null>(null);
  const [connectFor, setConnectFor] = useState<CanvasSummary | null>(null);
  const [phaseCFlags, setPhaseCFlags] = useState({
    visualDiff: false,
    responsiveSheet: false,
    shareExport: false,
  });
  const [changedNodeIds, setChangedNodeIds] = useState<string[]>([]);
  const [changedSinceRelease, setChangedSinceRelease] = useState<string | null>(null);
  const [postureByNode, setPostureByNode] = useState<
    Record<string, { worst: "info" | "low" | "medium" | "high" | "critical"; count: number }>
  >({});

  // Swagger is connected per canvas and is independent of Jira (canvas.jiraProjectKey).
  const [swagger, setSwagger] = useState<CanvasSwagger | null>(null);
  const [figma, setFigma] = useState<CanvasFigma | null>(null);
  const [gitConnected, setGitConnected] = useState(false);
  const [gitCard, setGitCard] = useState<{
    repo: string | null;
    branch: string | null;
    lastStatus: string | null;
    lastSyncedAt: number | null;
    lastError: string | null;
    dirty: boolean;
    syncing: boolean;
    masterOff: boolean;
  } | null>(null);
  const [view, setView] = useState<"screens" | "api" | "sit">("screens");
  const [sitFocus, setSitFocus] = useState<{ workbookId?: string; ticketKey?: string; testType?: string } | null>(null);
  const [cicdPageTrial, setCicdPageTrial] = useState(false);
  const apiSpec = useApiSpec(swagger?.specUrl ?? null);
  const apiSpecView = useApiSpecView(apiSpec);

  const TABS = useMemo(
    () => BASE_TABS.filter((t) => !("trial" in t && t.trial === "cicdPage") || cicdPageTrial),
    [cicdPageTrial],
  );

  useEffect(() => {
    let cancelled = false;
    client
      .getSettings()
      .then((s) => {
        if (!cancelled) setCicdPageTrial(!!s.cicdPageTrial);
      })
      .catch(() => {
        if (!cancelled) setCicdPageTrial(false);
      });
    return () => {
      cancelled = true;
    };
  }, [client]);

  useEffect(() => {
    if (tab === "cicd" && !cicdPageTrial) setTab("canvas");
  }, [tab, cicdPageTrial]);

  useEffect(() => {
    setSwagger(selectedId ? getCanvasSwagger(selectedId) : null);
    setFigma(selectedId ? getCanvasFigma(selectedId) : null);
    setView("screens");
    setChangedNodeIds([]);
    setChangedSinceRelease(null);
  }, [selectedId]);

  const refreshGitStatus = useCallback(
    (canvasId: string | null) => {
      if (!canvasId) {
        setGitConnected(false);
        setGitCard(null);
        return;
      }
      void Promise.all([
        client.getCanvasGit(canvasId),
        client.gitSyncAvailability().catch(() => ({ available: true as boolean })),
      ])
        .then(([st, avail]) => {
          const masterOff = avail.available === false;
          setGitConnected(Boolean(st.connected));
          setGitCard({
            repo: st.repo,
            branch: st.branch,
            lastStatus: st.lastStatus,
            lastSyncedAt: st.lastSyncedAt,
            lastError: st.lastError,
            dirty: Boolean(st.dirty),
            syncing: Boolean(st.syncing),
            masterOff,
          });
        })
        .catch(() => {
          setGitConnected(false);
          setGitCard(null);
        });
    },
    [client],
  );

  useEffect(() => {
    refreshGitStatus(selectedId);
  }, [selectedId, refreshGitStatus]);

  useEffect(() => {
    const pid = project?.id || projectId;
    if (!pid) return;
    let cancelled = false;
    void client
      .getProjectFeatures(pid)
      .then((r) => {
        if (cancelled) return;
        setPhaseCFlags({
          visualDiff: Boolean(r.features.visualDiff),
          responsiveSheet: Boolean(r.features.responsiveSheet),
          shareExport: Boolean(r.features.shareExport),
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [client, project?.id, projectId]);

  const onSwaggerChange = (conn: CanvasSwagger | null) => {
    if (connectFor?.id === selectedId) {
      setSwagger(conn);
      setView(conn ? "api" : "screens");
    }
    setConnectFor(null);
  };

  const clarifying = canvas?.clarifications?.some((c) => c.status === "queued" || c.status === "running") ?? false;
  const canvasId = canvas?.id;

  const mergeClarifications = useCallback((id: string, items: Canvas["clarifications"]) => {
    setCanvas((prev) => (prev && prev.id === id ? { ...prev, clarifications: items } : prev));
  }, []);

  useEffect(() => {
    if (!canvasId || !clarifying) return;
    const timer = setInterval(() => {
      client
        .getClarifications(canvasId)
        .then((r) => mergeClarifications(canvasId, r.items))
        .catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [canvasId, clarifying, client, mergeClarifications]);

  useEffect(() => {
    if (!canvasId) {
      setPostureByNode({});
      return;
    }
    let cancelled = false;
    client
      .listSecurityScans(canvasId)
      .then((r) => {
        const ready = r.items.find((s) => s.status === "ready");
        const map: Record<string, { worst: "info" | "low" | "medium" | "high" | "critical"; count: number }> = {};
        for (const row of ready?.summary?.perScreen || []) {
          map[row.nodeId] = { worst: row.worst, count: row.count };
        }
        if (!cancelled) setPostureByNode(map);
      })
      .catch(() => {
        if (!cancelled) setPostureByNode({});
      });
    return () => {
      cancelled = true;
    };
  }, [canvasId, client, tab]);

  const onJiraConnected = (updated: Canvas) => {
    setCanvases((prev) => prev.map((x) => (x.id === updated.id ? { ...x, jiraProjectKey: updated.jiraProjectKey } : x)));
    if (canvas?.id === updated.id) setCanvas(updated);
    setConnectFor(null);
  };

  const loadCanvases = useCallback(async () => {
    setCanvasesLoading(true);
    try {
      setCanvases(await client.listCanvases());
    } catch (err) {
      setNotice(err instanceof Error ? `Could not load canvases: ${err.message}` : "Could not load canvases.");
    } finally {
      setCanvasesLoading(false);
    }
  }, [client]);

  const bypass = isLocalAuthBypassEnabled();
  useEffect(() => {
    if (accounts.length || bypass) loadCanvases();
  }, [accounts.length, bypass, loadCanvases]);

  const visible = useMemo(
    () => canvases.filter((c) => (!host || hostOf(c.startUrl) === host) && (!mineOnly || c.isMine)),
    [canvases, host, mineOnly],
  );

  const [online, setOnline] = useState<PresenceUser[]>([]);
  const [myPresencePhoto, setMyPresencePhoto] = useState<string | null>(null);
  const presenceRoom = project ? `app-atlas:${project.id}` : null;

  // Publish our own Graph face on presence so peers (e.g. BD seeing MS) get a photo, not just initials.
  useEffect(() => {
    let cancelled = false;
    if (!accounts.length) {
      setMyPresencePhoto(null);
      return;
    }
    void fetchGraphProfilePhotoDataUrl(instance, accounts)
      .then((url) => {
        if (!cancelled) setMyPresencePhoto(url);
      })
      .catch(() => {
        if (!cancelled) setMyPresencePhoto(null);
      });
    return () => {
      cancelled = true;
    };
  }, [instance, accounts, accounts[0]?.homeAccountId, accounts[0]?.localAccountId]);

  useEffect(() => {
    if (!presenceRoom || !accounts.length) return;
    let stopped = false;
    const beat = () =>
      client
        .presence(presenceRoom, false, myPresencePhoto)
        .then((r) => !stopped && setOnline(r.users))
        .catch(() => {});
    beat();
    const timer = setInterval(beat, 15_000);
    return () => {
      stopped = true;
      clearInterval(timer);
      setOnline([]);
      client.presence(presenceRoom, true).catch(() => {});
    };
  }, [presenceRoom, accounts.length, client, myPresencePhoto]);

  const selectCanvas = useCallback(
    async (id: string | null) => {
      setSelectedId(id);
      setFocusNodeId(null);
      setPanelNodeId(null);
      if (!id) return setCanvas(null);
      if (canvas?.id === id) return;
      setCanvas(null);
      try {
        const full = await client.getCanvas(id);
        setCanvas(full);
        // Hydrate browser mirror from App Atlas swagger binding.
        if (full.swagger?.specUrl) {
          const conn = setCanvasSwagger(id, {
            specUrl: full.swagger.specUrl,
            title: full.swagger.title,
            connectedAt: full.swagger.connectedAt,
            swaggerKey: full.swagger.swaggerKey,
            specHash: full.swagger.specHash,
          });
          setSwagger(conn);
        }
        if (full.figma?.fileKey) {
          const conn = setCanvasFigma(id, {
            fileKey: full.figma.fileKey,
            fileName: full.figma.fileName,
            fileUrl: full.figma.fileUrl,
            connectedAt: full.figma.connectedAt,
          });
          setFigma(conn);
        } else {
          setFigma(getCanvasFigma(id));
        }
      } catch (err) {
        if (err instanceof AtlasError && err.status === 404) {
          setNotice("That canvas was deleted.");
          setSelectedId(null);
          loadCanvases();
        } else {
          setNotice(err instanceof Error ? err.message : "Could not open the canvas.");
        }
      }
    },
    [canvas?.id, client, loadCanvases],
  );

  // Jira panel needs full issue text; upgrade from lite GET when a node is opened.
  useEffect(() => {
    if (!panelNodeId || !selectedId) return;
    let cancelled = false;
    void client
      .getCanvas(selectedId, { view: "full" })
      .then((full) => {
        if (!cancelled) setCanvas(full);
      })
      .catch(() => {
        /* keep lite canvas */
      });
    return () => {
      cancelled = true;
    };
  }, [panelNodeId, selectedId, client]);

  // Switching app clears a selection that belongs to another app.
  useEffect(() => {
    if (selectedId && !visible.some((c) => c.id === selectedId)) {
      setSelectedId(null);
      setCanvas(null);
    }
  }, [visible, selectedId]);

  const startRecording = (snap: SessionSnapshot) => {
    setExplorerOpen(false);
    localStorage.setItem(ACTIVE_SESSION_KEY, snap.id);
    setUnsaved(null);
    setRecording(snap);
    setTab("canvas");
  };

  // A reload mid-recording reattaches to the running session, or offers to save it if it already stopped.
  // Local AUTH_BYPASS has no MSAL accounts  -  still resume so Phase B harness / localhost can reattach.
  useEffect(() => {
    if (!accounts.length && !bypass) return;
    const id = localStorage.getItem(ACTIVE_SESSION_KEY);
    if (!id) return;
    let cancelled = false;
    client
      .getSession(id)
      .then((snap) => {
        if (cancelled) return;
        if (LIVE_STATUSES.includes(snap.status)) {
          setRecording(snap);
          setTab("canvas");
          setExplorerOpen(false);
        } else {
          localStorage.removeItem(ACTIVE_SESSION_KEY);
          if (snap.status !== "error" && snap.nodes.length) {
            setUnsaved(snap);
            setNotice("Your last recording stopped while you were away. Save it below or start a new one.");
          }
        }
      })
      .catch(() => {
        if (!cancelled) localStorage.removeItem(ACTIVE_SESSION_KEY);
      });
    return () => {
      cancelled = true;
    };
  }, [accounts.length, bypass, client]);

  const openSessionSetup = (url?: string) => {
    if (!(url || appUrl)) return;
    setSetupUrl(url || appUrl);
    setSetupOpen(true);
  };

  const startSessionWithPrefs = async (
    prefs: SessionEmulationPrefs,
    url = setupUrl || appUrl,
    personaFields?: Parameters<typeof emulationBodyFromPrefs>[1],
  ) => {
    if (!url) return;
    setStarting(true);
    try {
      const viewer = localStorage.getItem(VIEWER_PREF_KEY) === "vnc" ? "vnc" : "auto";
      startRecording(
        await client.startSession({
          url,
          viewer,
          projectId: project?.id || projectId || undefined,
          ...emulationBodyFromPrefs(prefs, personaFields),
          ...((personaFields as { savedLoginId?: string } | undefined)?.savedLoginId
            ? { savedLoginId: String((personaFields as { savedLoginId?: string }).savedLoginId) }
            : {}),
        }),
      );
      setSetupOpen(false);
      setSetupUrl(null);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not start the browser.");
    } finally {
      setStarting(false);
    }
  };

  const runQuick = () => openSessionSetup();

  const switchViewer = async (to: "vnc" | "auto") => {
    if (!recording) return;
    if (to === "vnc") localStorage.setItem(VIEWER_PREF_KEY, "vnc");
    else localStorage.removeItem(VIEWER_PREF_KEY);
    const resumeUrl = recording.startUrl || appUrl;
    await client.discardSession(recording.id).catch(() => undefined);
    localStorage.removeItem(ACTIVE_SESSION_KEY);
    setRecording(null);
    await startSessionWithPrefs(loadEmulationPrefs(), resumeUrl);
  };

  const onRecordingDone = useCallback((snap: SessionSnapshot) => {
    localStorage.removeItem(ACTIVE_SESSION_KEY);
    setRecording(null);
    if (snap.status === "error") {
      setNotice(snap.error ? `Recording failed: ${snap.error}` : "Recording failed.");
      return;
    }
    if (!snap.nodes.length) {
      setNotice("Nothing was recorded.");
      return;
    }
    setUnsaved(snap);
    setSaveOpen(true);
  }, []);

  const save = async (name: string, description: string) => {
    if (!unsaved) return;
    const created = await client.saveCanvas({
      sessionId: unsaved.id,
      name,
      description: description || undefined,
      projectId: project?.id || projectId || undefined,
    });
    setSaveOpen(false);
    setUnsaved(null);
    setCanvases((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
    setSelectedId(created.id);
    setCanvas(created);
  };

  const rename = async (c: CanvasSummary) => {
    const name = window.prompt("Canvas name", c.name)?.trim();
    if (!name || name === c.name) return;
    try {
      const updated = await client.renameCanvas(c.id, { name });
      setCanvases((prev) => prev.map((x) => (x.id === c.id ? { ...x, name: updated.name } : x)));
      if (canvas?.id === c.id) setCanvas(updated);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not rename the canvas.");
    }
  };

  const remove = async (c: CanvasSummary) => {
    if (!window.confirm(`Delete "${c.name}"? Its screenshots are deleted too. This can't be undone.`)) return;
    try {
      await client.deleteCanvas(c.id);
      clearCanvasSwagger(c.id);
      setCanvases((prev) => prev.filter((x) => x.id !== c.id));
      if (selectedId === c.id) {
        setSelectedId(null);
        setCanvas(null);
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not delete the canvas.");
    }
  };

  const canStart = !!appUrl && !recording && !starting;
  const tabLabel = TABS.find((t) => t.id === tab)?.label ?? BASE_TABS.find((t) => t.id === tab)?.label ?? "App Atlas";
  const apiSummary =
    apiSpec.status === "ready" && apiSpec.data
      ? `${apiSpecView.modules.length} Modules, ${apiSpec.data.endpoints.length} End-Points`
      : apiSpec.status === "error"
        ? "Unavailable"
        : "Loading…";

  return (
    <div className="flex h-full flex-col bg-[#F7F7FA] dark:bg-[#0a0a0a]">
      <div className="flex h-[56px] shrink-0 items-center justify-between gap-3 border-b border-[#EEE] bg-white px-4 dark:border-[#1a1a1a] dark:bg-[#0a0a0a]">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <div className="relative min-w-0 shrink">
            <button
              type="button"
              onClick={() => setProjectMenu((o) => !o)}
              className="flex h-[34px] max-w-full items-center gap-2 rounded-[8px] border border-[#E5E7EB] bg-[#F5F6F6] px-3 text-[13px] text-[#1F1F1F] dark:border-[#2a2a2a] dark:bg-[#141414] dark:text-[#ededed]"
              style={{ maxWidth: "min(720px, max(280px, 42vw))" }}
              title={
                project
                  ? `${project.name}${appUrl ? ` · ${appUrl}` : ""}`
                  : appUrl || "No application URL"
              }
            >
              <TbWorld size={15} className="shrink-0 text-[#5E6066] dark:text-[#9ca3af]" />
              <span className="flex min-w-0 items-baseline gap-1.5">
                {project ? (
                  <>
                    {/* Name stays fully visible whenever the picker has room; host may shrink. */}
                    <span className="shrink-0 font-medium whitespace-nowrap">{project.name}</span>
                    {host && (
                      <span className="min-w-0 truncate text-[#7E7E7E]" title={appUrl || host}>
                        · {host}
                      </span>
                    )}
                  </>
                ) : projectsLoading ? (
                  "Loading…"
                ) : (
                  "No projects yet"
                )}
              </span>
              <TbChevronDown size={14} className="shrink-0 text-[#5E6066] dark:text-[#9ca3af]" />
            </button>
            {projectMenu && (
              <div className="absolute top-10 left-0 z-40 w-[min(480px,90vw)] rounded-[10px] border border-[#E6E1F5] bg-white py-1 shadow-lg dark:border-[#2a2a2a] dark:bg-[#141414]">
                {projects.length === 0 && <div className="px-3 py-2 text-[12px] text-[#7E7E7E]">No projects yet.</div>}
                {projects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setProjectMenu(false);
                      router.replace(`/app-atlas?projectId=${p.id}`);
                    }}
                    className={`block w-full px-3 py-2 text-left hover:bg-[#F9FAFC] dark:hover:bg-[#1a1a1a] ${p.id === project?.id ? "bg-[#F2EBFB] dark:bg-[#2a2440]" : ""}`}
                  >
                    <div className="break-words text-[12.5px] font-medium text-[#1F1F1F] dark:text-[#ededed]">{p.name}</div>
                    <div className="break-all text-[11px] text-[#7E7E7E]">{p.applicationUrl?.trim() || "No Application URL"}</div>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => router.push("/projects")}
                  className="mt-1 block w-full border-t border-[#EEE] px-3 py-2 text-left text-[12px] text-[#8664F2] dark:border-[#2a2a2a]"
                >
                  Set up a project URL →
                </button>
              </div>
            )}
          </div>
          <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  if (id === "sit") setView("sit");
                  else if (id === "api") setView("api");
                  else if (id === "canvas") setView((v) => (v === "sit" || v === "api" ? "screens" : v));
                }}
                className={`flex h-[32px] items-center gap-1.5 rounded-[8px] px-3 text-[13px] ${
                  tab === id
                    ? "bg-[#F2EBFB] text-[#8664F2] dark:bg-[#2a2440]"
                    : "text-[#1F1F1F] hover:text-[#8664F2] dark:text-[#ededed]"
                }`}
              >
                <Icon size={15} />
                {label}
              </button>
            ))}
          </nav>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-[13px] text-[#1F1F1F] dark:text-[#ededed]">
          <div className="mx-1 h-[24px] w-px bg-[#E5E7EB] dark:bg-[#2a2a2a]" />
          <button
            type="button"
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-[#F4EFFE] hover:text-[#8664F2] ${mineOnly ? "bg-[#F4EFFE] text-[#8664F2]" : ""}`}
            onClick={() => setMineOnly((m) => !m)}
            title={mineOnly ? "Showing only your canvases — click for all" : "Show only your canvases"}
            aria-label={mineOnly ? "My History on" : "History"}
            aria-pressed={mineOnly}
          >
            <TbHistory size={16} />
          </button>
          {(() => {
            // Presence User.id is Entra oid — match MSAL oid/localAccountId/email/name so you never appear twice.
            const meIds = msalSelfKeys(instance.getActiveAccount() || accounts[0]);
            const others = online.filter((u) => {
              const id = (u.id || "").toLowerCase();
              const email = (u.email || "").toLowerCase();
              const name = (u.name || "").toLowerCase();
              return !meIds.has(id) && !meIds.has(email) && !meIds.has(name);
            });
            const AVATAR = 32;
            if (!others.length) return null;
            return (
              <div
                className="flex items-center -space-x-2"
                title={others.map((u) => u.name || "Someone").filter(Boolean).join(", ")}
              >
                {others.slice(0, 2).map((u, i) => (
                  <span
                    key={u.id}
                    title={u.name || "On this page"}
                    className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white text-[10px] font-semibold text-white dark:border-[#0a0a0a] ${u.photo ? "bg-[#E5E7EB]" : AVATAR_COLORS[i % AVATAR_COLORS.length]}`}
                    style={{ width: AVATAR, height: AVATAR, minWidth: AVATAR, minHeight: AVATAR }}
                  >
                    {u.photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={u.photo} alt="" className="h-full w-full object-cover" />
                    ) : (
                      initials(u.name || "U")
                    )}
                    <span className="absolute -right-0.5 -bottom-0.5 h-[8px] w-[8px] rounded-full border-[1.5px] border-white bg-[#22C55E] dark:border-[#0a0a0a]" />
                  </span>
                ))}
                {others.length > 2 ? (
                  <span
                    className="inline-flex shrink-0 items-center justify-center rounded-full border-2 border-white bg-[#E5E7EB] text-[10px] font-semibold text-[#4B5563] dark:border-[#0a0a0a]"
                    style={{ width: AVATAR, height: AVATAR, minWidth: AVATAR, minHeight: AVATAR }}
                    title={others
                      .slice(2)
                      .map((u) => u.name || "Someone")
                      .join(", ")}
                  >
                    +{others.length - 2}
                  </span>
                ) : null}
              </div>
            );
          })()}
          <UserProfileMenu size={32} />
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between bg-[#FFFBEB] px-4 py-2 text-[12px] text-[#92400E]">
          {notice}
          <button type="button" onClick={() => setNotice(null)} className="ml-4">✕</button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {(tab === "canvas" || tab === "sit" || tab === "api") && !recording && (
          <Explorer
            canvases={visible}
            loading={canvasesLoading}
            selectedId={selectedId}
            canvas={canvas}
            canStart={canStart}
            canReplay={Boolean(
              canvas &&
                (canvas.replay?.mp4Url ||
                  canvas.replay?.gifUrl ||
                  canvas.nodes.some(
                    (n) => n.screenshotUrl || n.states.some((s) => s.screenshotUrl),
                  )),
            )}
            onSelect={(id) => selectCanvas(id === selectedId ? null : id)}
            onRename={rename}
            onDelete={remove}
            onNew={runQuick}
            onReplay={() => {
              setTab("canvas");
              setView("screens");
              setReplayOpen(true);
            }}
            onCollapse={() => setExplorerOpen(false)}
            onExpand={() => setExplorerOpen(true)}
            collapsed={!explorerOpen}
            onFocusNode={setFocusNodeId}
            onConnect={setConnectFor}
            swagger={swagger}
            figma={figma}
            gitConnected={gitConnected}
            gitCard={gitCard}
            view={view}
            apiSummary={apiSummary}
            onView={(v) => {
              setView(v);
              if (v === "sit") setTab("sit");
              else if (v === "api") setTab("api");
              else setTab("canvas");
            }}
          />
        )}

        <div className="relative min-w-0 flex-1">
          {tab === "cicd" ? (
            <CicdView client={client} canvasId={canvas?.id ?? null} />
          ) : tab === "sit" || (tab === "canvas" && view === "sit") ? (
            sitUiV2 ? (
              <SitTestingViewV2
                client={client}
                canvasId={canvas?.id ?? selectedId}
                canvasName={canvas?.name}
                projectName={project?.name}
                canEdit={!!canvas?.isMine}
              />
            ) : (
              <SitTestingView
                client={client}
                canvasId={canvas?.id ?? selectedId}
                canvasName={canvas?.name}
                focusWorkbookId={sitFocus?.workbookId}
                focusTicketKey={sitFocus?.ticketKey}
                focusTestType={sitFocus?.testType}
              />
            )
          ) : tab === "api" || (tab === "canvas" && view === "api") ? (
            swagger ? (
              <ApiTestingView spec={apiSpec} onReload={apiSpec.reload} specUrl={swagger.specUrl} />
            ) : (
              <EmptyState
                title="Connect Swagger to test APIs"
                body={
                  canvas
                    ? "This canvas has no OpenAPI spec yet. Connect Swagger from the Explorer, then open API Testing again."
                    : "Select a canvas in the Explorer, connect Swagger, then come back to API Testing."
                }
                action={
                  canvas
                    ? { label: "Connect apps", onClick: () => setConnectFor(canvas) }
                    : undefined
                }
              />
            )
          ) : tab === "coverage" ? (
            <CoverageOverview
              client={client}
              canvasId={canvas?.id ?? null}
              canvas={canvas}
              endpoints={apiSpec.status === "ready" && apiSpec.data ? apiSpec.data.endpoints : []}
              onOpenSit={(opts) => {
                setSitFocus(opts ?? null);
                setTab("sit");
              }}
              onFocusNode={(nodeId) => {
                setFocusNodeId(nodeId);
                setPanelNodeId(nodeId);
                setTab("canvas");
              }}
            />
          ) : tab === "visual" ? (
            <DesignValidationView
              client={client}
              canvas={canvas}
              figma={figma}
              onConnectApps={() => canvas && setConnectFor(canvas)}
              panel="visual"
            />
          ) : tab === "accessibility" ? (
            <AccessibilityView
              client={client}
              canvas={canvas}
              figma={figma}
              canvases={canvases}
              phaseCFlags={phaseCFlags}
              onConnectApps={() => canvas && setConnectFor(canvas)}
              onChangedNodes={(ids, label) => {
                setChangedNodeIds(ids);
                setChangedSinceRelease(label);
              }}
            />
          ) : tab === "security" ? (
            <SecurityOverview
              targetUrl={appUrl}
              projectName={project?.name}
              client={client}
              canvasId={canvas?.id ?? selectedId}
              projectId={project?.id ?? projectId}
              onFocusNode={(nodeId) => {
                setFocusNodeId(nodeId);
                setPanelNodeId(nodeId);
                setTab("canvas");
              }}
            />
          ) : tab === "performance" ? (
            <PerformanceView canvas={canvas} />
          ) : tab === "reports" ? (
            <ReportsView
              client={client}
              canvasId={canvas?.id ?? null}
              onOpenCoverage={() => setTab("coverage")}
              onOpenSit={(opts) => {
                setSitFocus(opts ?? null);
                setTab("sit");
              }}
            />
          ) : tab !== "canvas" ? (
            <EmptyState title={`${tabLabel} is coming soon`} body="This part of AppAtlas isn't available yet. Use Canvas to record and map your app." />
          ) : recording ? (
            <RecordingView
              key={recording.id}
              client={client}
              initial={recording}
              onFinished={onRecordingDone}
              onSwitchViewer={switchViewer}
              onEditSetup={() => setSetupOpen(true)}
              onDiscarded={() => {
                localStorage.removeItem(ACTIVE_SESSION_KEY);
                setRecording(null);
              }}
            />
          ) : canvas ? (
            <>
              <CanvasFlow
                key={canvas.id}
                nodes={canvas.nodes}
                edges={canvas.edges}
                editable={canvas.isMine}
                focusNodeId={focusNodeId}
                changedNodeIds={changedNodeIds}
                changedSinceRelease={changedSinceRelease}
                selectedNodeId={panelNodeId}
                onSelectNode={setPanelNodeId}
                postureByNode={postureByNode}
              />
              <div className="absolute top-3 left-4 z-10 flex items-center gap-2 rounded-[8px] bg-white/90 px-3 py-1.5 text-[11px] text-[#5E6066] shadow-sm dark:bg-[#141414]/90 dark:text-[#9ca3af]">
                <span className="font-medium text-[#1F1F1F] dark:text-[#ededed]">{canvas.name}</span> · {canvas.owner.name}
                {!canvas.isMine && " · view only"}
              </div>
              {panelNodeId && (
                <JiraPanel
                  key={panelNodeId}
                  canvas={canvas}
                  nodeId={panelNodeId}
                  editable={canvas.isMine}
                  onClose={() => setPanelNodeId(null)}
                  onConnect={canvas.isMine ? () => setConnectFor(canvas) : undefined}
                  onPostToTeams={
                    canvas.isMine
                      ? async (payload) => {
                          await client.sendTeamsMessage(canvas.id, {
                            issueKey: payload.issueKey,
                            subject: payload.subject,
                            text: payload.text,
                            mentions: payload.mentions.map((m) => ({
                              id: m.id,
                              displayName: m.displayName,
                            })),
                          });
                        }
                      : undefined
                  }
                  loadTeamsMembers={
                    canvas.isMine
                      ? async () => (await client.listCanvasTeamMembers(canvas.id)).items
                      : undefined
                  }
                  onSaveNote={async (issueKey, text) => {
                    const note = await client.saveTicketNote(canvas.id, issueKey, text);
                    setCanvas((prev) =>
                      prev && prev.id === canvas.id
                        ? {
                            ...prev,
                            clarifications: (prev.clarifications ?? []).map((c) => (c.issueKey === issueKey ? { ...c, notes: note } : c)),
                          }
                        : prev,
                    );
                    return note;
                  }}
                  onSetNodeTickets={
                    canvas.isMine
                      ? async (nid, issueKeys, note) => {
                          const next = await client.setNodeTickets(canvas.id, nid, { issueKeys, note });
                          setCanvas((prev) => (prev && prev.id === canvas.id ? { ...prev, ...next, clarifications: prev.clarifications } : prev));
                        }
                      : undefined
                  }
                />
              )}
            </>
          ) : selectedId ? (
            <EmptyState title="Loading canvas…" body="" />
          ) : unsaved ? (
            <EmptyState title="Recording finished" body="Save it to turn it into a canvas, or start a new one." action={{ label: "Save Execution", onClick: () => setSaveOpen(true) }} />
          ) : (
            <EmptyState
              title="No app crawled yet"
              body={
                appUrl
                  ? "Click + in the Explorer or Run AppAtlas to open your app in a remote browser and map every screen you visit."
                  : project
                    ? `"${project.name}" has no Application URL yet. Add one in the project setup, then come back here.`
                    : "Create a project with an Application URL, then open it here."
              }
              action={
                appUrl
                  ? { label: starting ? "Starting…" : "Run AppAtlas", onClick: runQuick, disabled: !canStart }
                  : { label: project ? "Open project setup" : "Go to Projects", onClick: () => router.push(project ? `/projects/${project.id}` : "/projects") }
              }
            />
          )}
          {replayOpen && canvas && <ReplayPlayer canvas={canvas} onClose={() => setReplayOpen(false)} />}
        </div>
      </div>

      {saveOpen && unsaved && <SaveExecutionModal onSave={save} onClose={() => setSaveOpen(false)} />}
      {setupOpen && (
        <SessionSetupModal
          appUrl={setupUrl || appUrl}
          projectId={project?.id ?? projectId}
          canvasId={selectedId}
          userId={accounts[0]?.localAccountId || accounts[0]?.homeAccountId || accounts[0]?.username || "anonymous"}
          client={client}
          loadConfig={() => client.getConfig()}
          starting={starting}
          onStart={(prefs, personaFields) => void startSessionWithPrefs(prefs, setupUrl || appUrl, personaFields)}
          onClose={() => {
            if (starting) return;
            setSetupOpen(false);
            setSetupUrl(null);
          }}
        />
      )}
      {connectFor && (
        <ConnectAppsModal
          client={client}
          canvas={connectFor}
          swagger={getCanvasSwagger(connectFor.id)}
          onSwaggerChange={onSwaggerChange}
          figma={getCanvasFigma(connectFor.id)}
          onFigmaChange={(conn) => {
            setFigma(conn);
            if (connectFor.id === selectedId && canvas) {
              setCanvas({
                ...canvas,
                figma: conn
                  ? {
                      fileKey: conn.fileKey,
                      fileName: conn.fileName,
                      fileUrl: conn.fileUrl,
                      connectedAt: conn.connectedAt,
                    }
                  : null,
              });
            }
          }}
          onConnected={onJiraConnected}
          onClose={() => setConnectFor(null)}
          projectId={project?.id || projectId}
          gitConnected={connectFor.id === selectedId ? gitConnected : false}
          onGitChange={() => {
            refreshGitStatus(connectFor.id);
            setConnectFor(null);
          }}
        />
      )}
    </div>
  );
}

function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: { label: string; onClick: () => void; disabled?: boolean };
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 text-center">
      <TbReportSearch size={44} className="mb-4 text-[#8664F2]" />
      <h2 className="mb-2 text-[24px] font-medium text-[#1F1F1F] dark:text-[#ededed]">{title}</h2>
      {body && <p className="max-w-[420px] text-[14px] leading-relaxed text-[#5E6066] dark:text-[#9ca3af]">{body}</p>}
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          disabled={action.disabled}
          className="mt-5 rounded-[8px] bg-[#8664F2] px-5 py-2 text-[13px] font-medium text-white hover:bg-[#7451e8] disabled:opacity-60"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
