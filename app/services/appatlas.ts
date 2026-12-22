"use client";

import type { IPublicClientApplication, AccountInfo } from "@azure/msal-browser";
import { getFreshIdToken, getGraphAccessToken } from "@/app/lib/auth-client";
import { siteOrigin } from "@/app/config/urls";
import { runtimeValue } from "@/app/lib/runtime-config";
import type {
  AtlasConfig,
  AtlasSettings,
  Canvas,
  CanvasCicd,
  CanvasClarifications,
  CanvasGithub,
  CanvasTeams,
  CicdPipeline,
  CicdRun,
  CicdSnippets,
  PipelineRun,
  PresenceUser,
  CanvasSummary,
  FigmaAudit,
  JiraProject,
  SessionSnapshot,
  SitDeadAudit,
  SitEpic,
  SitJob,
  SitJobsList,
  SitModelStatus,
  SitWorkbook,
  SecurityFinding,
  SecurityScan,
  TicketNote,
} from "@/app/interfaces/appatlas";
import type { StartSessionOptions } from "@/app/lib/session-emulation";
import type {
  DevicePresetPayload,
  NetworkPresetPayload,
  PresetKind,
  SetupPresetPayload,
  UserRecordingPreset,
} from "@/app/lib/user-recording-presets";
import { isLocalAuthBypassEnabled } from "@/app/lib/auth-bypass";

type PresetPayload = DevicePresetPayload | NetworkPresetPayload | SetupPresetPayload;

const configuredAppatlasApi = () =>
  (String(runtimeValue("appatlasApi") || "") || "/atlas-api").replace(/\/$/, "");

/** When local auth bypass is on, route through /api/dev-atlas (server injects X-Proxy-Auth). */
export function atlasApiBase(): string {
  if (typeof window !== "undefined" && isLocalAuthBypassEnabled()) return "/api/dev-atlas";
  return siteOrigin() ? `${siteOrigin()}/atlas-api` : configuredAppatlasApi();
}

/** Lazy base URL (re-evaluates bypass on each access). */
export const APPATLAS_API = {
  toString() {
    return atlasApiBase();
  },
  valueOf() {
    return atlasApiBase();
  },
  [Symbol.toPrimitive]() {
    return atlasApiBase();
  },
} as unknown as string;

export class AtlasError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

type Msal = { instance: IPublicClientApplication; accounts: AccountInfo[] };

export function atlasClient({ instance, accounts }: Msal) {
  /** `base` "" targets this app's own /api routes (Jira, which needs the server-side cookies). */
  const request = async <T>(path: string, init: RequestInit = {}, retried = false, base?: string): Promise<T> => {
    const api = base ?? atlasApiBase();
    const bypass = isLocalAuthBypassEnabled();
    const token = bypass ? null : await getFreshIdToken(instance, accounts, retried);
    const res = await fetch(`${api}${path}`, {
      ...init,
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    });
    if (res.status === 401 && !retried && !bypass) return request<T>(path, init, true, api);
    if (res.status === 204) return undefined as T;
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new AtlasError(body.error ?? res.statusText, res.status);
    return body as T;
  };

  const json = (method: string, body?: unknown): RequestInit => ({
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  return {
    getConfig: (projectId?: string) =>
      request<AtlasConfig>(projectId ? `/config?projectId=${encodeURIComponent(projectId)}` : "/config"),
    getProjectFeatures: (projectId: string) =>
      request<{
        projectId: string;
        features: {
          persona: boolean;
          replay: boolean;
          health: boolean;
          simulate?: boolean;
          jiraBug?: boolean;
          savedLogins?: boolean;
          visualDiff?: boolean;
          responsiveSheet?: boolean;
          shareExport?: boolean;
          securityPassive?: boolean;
        };
        environment?: string;
        securityTargetHosts?: string[];
        defaults: {
          persona: boolean;
          replay: boolean;
          health: boolean;
          simulate?: boolean;
          jiraBug?: boolean;
          savedLogins?: boolean;
          visualDiff?: boolean;
          responsiveSheet?: boolean;
          shareExport?: boolean;
          securityPassive?: boolean;
        };
      }>(`/project-features/${encodeURIComponent(projectId)}`),
    setProjectFeatures: (
      projectId: string,
      body: Partial<{
        persona: boolean;
        replay: boolean;
        health: boolean;
        simulate: boolean;
        jiraBug: boolean;
        savedLogins: boolean;
        visualDiff: boolean;
        responsiveSheet: boolean;
        shareExport: boolean;
        securityPassive: boolean;
        securityTargetHosts: string[];
        environment: string;
      }>,
    ) =>
      request<{
        projectId: string;
        features: {
          persona: boolean;
          replay: boolean;
          health: boolean;
          simulate: boolean;
          jiraBug: boolean;
          savedLogins: boolean;
          visualDiff: boolean;
          responsiveSheet: boolean;
          shareExport: boolean;
          securityPassive: boolean;
        };
        environment: string;
        securityTargetHosts?: string[];
      }>(`/project-features/${encodeURIComponent(projectId)}`, json("PUT", body)),
    armSimulate: (sessionId: string, body: { method: string; path: string; mode: string }) =>
      request<import("@/app/interfaces/appatlas").SessionSnapshot>(
        `/sessions/${sessionId}/simulate/arm`,
        json("POST", body),
      ),
    disarmSimulate: (sessionId: string) =>
      request<import("@/app/interfaces/appatlas").SessionSnapshot>(
        `/sessions/${sessionId}/simulate/disarm`,
        json("POST", {}),
      ),
    listSavedLogins: () =>
      request<{ items: Array<{ id: string; roleLabel: string; origin: string; expiresInLabel: string }> }>(
        "/saved-logins",
      ).then((r) => r.items),
    getSavedLogin: (id: string) =>
      request<{ id: string; roleLabel: string; origin: string; expiresInLabel: string }>(`/saved-logins/${id}`),
    deleteSavedLogin: (id: string) => request<void>(`/saved-logins/${id}`, json("DELETE")),
    saveSessionLogin: (
      sessionId: string,
      body: { roleLabel?: string; confirmUnauthenticated?: boolean } = {},
    ) =>
      request<{ id: string; roleLabel: string; origin: string; expiresInLabel: string }>(
        `/sessions/${sessionId}/saved-login`,
        json("POST", body),
      ),
    previewBug: (body: Record<string, unknown>) => request<Record<string, unknown>>("/bugs/preview", json("POST", body)),
    similarBugs: (body: Record<string, unknown>) =>
      request<{ similar: Array<{ key: string; summary: string }>; jql: string }>("/bugs/similar", json("POST", body)),
    createBug: (body: Record<string, unknown>) =>
      request<{ key?: string; error?: string; livePath?: string; liveTested?: boolean }>("/bugs", json("POST", body)),
    listRecordingPresets: () =>
      request<{ items: UserRecordingPreset[] }>("/recording-presets").then((r) => r.items),
    createRecordingPreset: (body: { kind: PresetKind; name: string; payload: PresetPayload }) =>
      request<UserRecordingPreset>("/recording-presets", json("POST", body)),
    updateRecordingPreset: (id: string, body: { name?: string; payload?: PresetPayload }) =>
      request<UserRecordingPreset>(`/recording-presets/${id}`, json("PATCH", body)),
    deleteRecordingPreset: (id: string) => request<void>(`/recording-presets/${id}`, json("DELETE")),
    setRecordingPresetDefault: (id: string) =>
      request<UserRecordingPreset>(`/recording-presets/${id}/default`, json("POST")),
    /** Live Start-recording preview JPEG (project URL resolved server-side; never pass a client URL). */
    previewScreenshot: async (body: {
      projectId: string;
      width: number;
      height: number;
      orientation: string;
      network?: string;
      devicePreset?: string;
      colorScheme?: string;
      locale?: string;
    }) => {
      const bypass = isLocalAuthBypassEnabled();
      const token = bypass ? null : await getFreshIdToken(instance, accounts);
      const res = await fetch(`${atlasApiBase()}/preview`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new AtlasError((err as { error?: string }).error ?? res.statusText, res.status);
      }
      return res.blob();
    },
    startSession: (body: StartSessionOptions) => request<SessionSnapshot>("/sessions", json("POST", body)),
    getSession: (id: string) => request<SessionSnapshot>(`/sessions/${id}`),
    finishSession: (id: string) => request<SessionSnapshot>(`/sessions/${id}/finish`, json("POST")),
    discardSession: (id: string) => request<void>(`/sessions/${id}`, json("DELETE")),
    /** Guided Security: read URL / JWT / page text from the remote browser (same as Canvas). */
    sessionPageState: (id: string) =>
      request<{ url: string; token: string; bodyText: string }>(`/sessions/${id}/page-state`),
    /** Guided Security: navigate the remote browser while the user watches the center pane. */
    sessionGoto: (id: string, url: string) =>
      request<{ url: string; token: string; bodyText: string }>(`/sessions/${id}/goto`, json("POST", { url })),
    /** Guided Security: probe API from inside the remote browser (resolves demo hosts the laptop can’t). */
    sessionHttpProbe: (
      id: string,
      body: { url: string; method?: string; authorization?: string; jsonBody?: Record<string, unknown> },
    ) =>
      request<{ status: number; body: unknown; bodyPreview: string }>(`/sessions/${id}/http-probe`, json("POST", body)),
    listCanvases: (opts?: { mine?: boolean; q?: string; limit?: number }) => {
      const q = new URLSearchParams();
      if (opts?.mine) q.set("mine", "1");
      if (opts?.q) q.set("q", opts.q);
      if (opts?.limit) q.set("limit", String(opts.limit));
      const qs = q.toString();
      return request<CanvasSummary[]>(`/canvases${qs ? `?${qs}` : ""}`);
    },
    getCanvas: (id: string, opts?: { view?: "lite" | "full" }) => {
      const view = opts?.view === "full" ? "full" : "lite";
      return request<Canvas>(`/canvases/${id}?view=${view}`);
    },
    saveCanvas: (body: { sessionId: string; name: string; description?: string; projectId?: string }) =>
      request<Canvas>("/canvases", json("POST", body)),
    gitSyncAvailability: () =>
      request<{ available: boolean; reason?: "master_off" | "not_configured" }>("/git-sync/availability"),
    gitSyncAllowedRepos: () =>
      request<{ repos: string[]; wildcardOwners: string[] }>("/git-sync/allowed-repos"),
    getProjectGit: (projectId: string) =>
      request<{
        connected: boolean;
        owner?: string;
        repo?: string;
        branch?: string;
        autoNewCanvases?: boolean;
        folderPrefix?: string;
      }>(`/projects/${encodeURIComponent(projectId)}/git`),
    putProjectGit: (
      projectId: string,
      body: {
        owner?: string;
        repo?: string;
        branch?: string;
        autoNewCanvases?: boolean;
        confirmPublic?: boolean;
      },
    ) => request(`/projects/${encodeURIComponent(projectId)}/git`, json("PUT", body)),
    deleteProjectGit: (projectId: string) =>
      request<{ ok: boolean }>(`/projects/${encodeURIComponent(projectId)}/git`, json("DELETE")),
    getCanvasGit: (canvasId: string) =>
      request<{
        connected: boolean;
        projectId: string | null;
        repo: string | null;
        owner: string | null;
        branch: string | null;
        folder: string | null;
        lastStatus: string | null;
        lastError: string | null;
        lastSyncedAt: number | null;
        lastCommitSha: string | null;
        dirty: boolean;
        syncing: boolean;
      }>(`/canvases/${encodeURIComponent(canvasId)}/git`),
    connectCanvasGit: (
      canvasId: string,
      body: {
        projectId?: string;
        owner?: string;
        repo?: string;
        branch?: string;
        autoNewCanvases?: boolean;
        confirmPublic?: boolean;
      },
    ) => request(`/canvases/${encodeURIComponent(canvasId)}/git`, json("PUT", body)),
    disconnectCanvasGit: (canvasId: string) =>
      request<{ connected: boolean }>(`/canvases/${encodeURIComponent(canvasId)}/git`, json("DELETE")),
    renameCanvas: (id: string, body: { name?: string; description?: string }) =>
      request<Canvas>(`/canvases/${id}`, json("PATCH", body)),
    deleteCanvas: (id: string) => request<void>(`/canvases/${id}`, json("DELETE")),
    listJiraProjects: () =>
      request<{ projects: JiraProject[] }>("/api/app-atlas/jira/projects", {}, false, "").then((r) => r.projects),
    /**
     * Starts async Jira map (202 + jobId), polls until done, then returns the canvas.
     * `regenerate` re-asks the clarification agent for every ticket instead of keeping unchanged ones.
     */
    connectJira: async (canvasId: string, projectKey: string, regenerate = false) => {
      const started = await request<{ jobId?: string; status?: string } | Canvas>(
        `/api/app-atlas/canvases/${canvasId}/jira`,
        json("POST", { projectKey, regenerate }),
        false,
        "",
      );
      if (started && typeof started === "object" && "nodes" in started) {
        return started as Canvas;
      }
      const jobId = (started as { jobId?: string }).jobId;
      if (!jobId) throw new AtlasError("Jira map did not return a job id", 502);
      const deadline = Date.now() + 5 * 60_000;
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 1500));
        const job = await request<{ status: string; error?: string | null }>(
          `/api/app-atlas/canvases/${canvasId}/jira/jobs/${encodeURIComponent(jobId)}`,
          {},
          false,
          "",
        );
        if (job.status === "done") return request<Canvas>(`/canvases/${canvasId}?view=lite`);
        if (job.status === "failed") throw new AtlasError(job.error || "Jira mapping failed", 502);
      }
      throw new AtlasError("Jira mapping timed out. Refresh and check the canvas.", 504);
    },
    disconnectJira: (canvasId: string) =>
      request<Canvas>(`/api/app-atlas/canvases/${canvasId}/jira`, json("DELETE"), false, ""),
    /** Binds a swagger URL to the canvas; App Atlas builds/reuses the org-wide API chain. */
    connectSwagger: (canvasId: string, body: { specUrl: string; title?: string | null; force?: boolean }) =>
      request<Canvas>(`/api/app-atlas/canvases/${canvasId}/swagger`, json("POST", body), false, ""),
    disconnectSwagger: (canvasId: string) =>
      request<Canvas>(`/api/app-atlas/canvases/${canvasId}/swagger`, json("DELETE"), false, ""),
    connectFigma: (canvasId: string, body: { fileUrl?: string; fileKey?: string; fileName?: string | null }) =>
      request<Canvas>(`/api/app-atlas/canvases/${canvasId}/figma`, json("POST", body), false, ""),
    disconnectFigma: (canvasId: string) =>
      request<Canvas>(`/api/app-atlas/canvases/${canvasId}/figma`, json("DELETE"), false, ""),
    startFigmaPairing: (body: { canvasId?: string } = {}) =>
      request<{ code: string; expiresAt: number; canvasId: string | null }>(
        "/api/app-atlas/figma/pairing/start",
        json("POST", body),
        false,
        "",
      ),
    listFigmaAudits: (canvasId: string) =>
      request<{ items: FigmaAudit[] }>(
        `/api/app-atlas/figma/canvases/${canvasId}/audits`,
        undefined,
        false,
        "",
      ),
    getFigmaAudit: (canvasId: string, auditId: string) =>
      request<FigmaAudit>(
        `/api/app-atlas/figma/canvases/${canvasId}/audits/${auditId}`,
        undefined,
        false,
        "",
      ),
    dryRunFigmaFindingJira: (canvasId: string, auditId: string, findingId: string) =>
      request<{ dryRun: true; issue: { summary: string; description: string; labels: string[] } }>(
        `/api/app-atlas/figma/canvases/${canvasId}/audits/${auditId}/findings/${findingId}/jira-dry-run`,
        json("POST", {}),
        false,
        "",
      ),
    figmaVisualDiff: (
      canvasId: string,
      body: {
        nodeId: string;
        stateId?: string | null;
        figmaImageUrl: string;
        frameId?: string | null;
        frameName?: string | null;
        threshold?: number;
      },
    ) =>
      request<{
        canvasId: string;
        nodeId: string;
        stateId: string | null;
        frameId: string | null;
        frameName: string | null;
        percentChanged: number;
        changed: boolean;
        figmaUrl: string;
        recordedUrl: string;
        diffUrl: string;
        width: number;
        height: number;
      }>(`/api/app-atlas/canvases/${canvasId}/figma/visual-diff`, json("POST", body), false, ""),
    listFigmaThumbs: (canvasId: string) =>
      request<{
        syncedAt: number | null;
        items: Array<{
          frameId: string;
          frameName: string | null;
          pageId: string | null;
          pageName: string | null;
          url: string;
          updatedAt: number;
        }>;
      }>(`/api/app-atlas/canvases/${canvasId}/figma/thumbs`, undefined, false, ""),
    saveFigmaThumbs: (
      canvasId: string,
      body: {
        items: Array<{
          frameId: string;
          imageBase64: string;
          frameName?: string;
          pageId?: string;
          pageName?: string;
          width?: number | null;
          height?: number | null;
        }>;
      },
    ) =>
      request<{ syncedAt: number; saved: number; items: Array<{ frameId: string; url: string }> }>(
        `/api/app-atlas/canvases/${canvasId}/figma/thumbs`,
        json("POST", body),
        false,
        "",
      ),

    /** Heartbeat: marks the caller present in `room` and returns everyone there. Optional own photo data-URL for peers. */
    presence: (room: string, leaving = false, photo?: string | null) =>
      request<{ users: PresenceUser[] }>(
        "/presence",
        json("POST", { room, leaving, ...(photo ? { photo } : {}) }),
      ),
    getClarifications: (canvasId: string) => request<CanvasClarifications>(`/canvases/${canvasId}/clarifications`),
    /** Owner only. No issueKey = every failed ticket; `force` regenerates a ticket that already has questions. */
    retryClarifications: (canvasId: string, body: { issueKey?: string; force?: boolean } = {}) =>
      request<CanvasClarifications>(`/canvases/${canvasId}/clarifications/retry`, json("POST", body)),
    /** Owner only; stored per canvas and ticket in App Atlas, never sent to Jira. */
    saveTicketNote: (canvasId: string, issueKey: string, text: string) =>
      request<TicketNote>(`/canvases/${canvasId}/notes/${encodeURIComponent(issueKey)}`, json("PUT", { text })),
    /** Pin / unpin tickets on a screen. `issueKeys: null` resets that screen to the matcher. */
    setNodeTickets: (canvasId: string, nodeId: string, body: { issueKeys: string[] | null; note?: string }) =>
      request<Canvas>(`/canvases/${canvasId}/nodes/${encodeURIComponent(nodeId)}`, json("PUT", body)),
    /** EventSource can't send headers, so the token goes in the query string. */
    openEvents: async (id: string) => {
      const bypass = isLocalAuthBypassEnabled();
      const token = bypass ? "bypass" : await getFreshIdToken(instance, accounts);
      return new EventSource(
        `${atlasApiBase()}/sessions/${id}/events?access_token=${encodeURIComponent(token ?? "")}`,
      );
    },

    /** SIT Testing: epics/tickets (canvas Jira). */
    listSitTickets: (canvasId?: string | null) => {
      const q = canvasId ? `?canvasId=${encodeURIComponent(canvasId)}` : "";
      return request<{
        source: "jira" | "none";
        projectKey: string | null;
        epics: SitEpic[];
        note?: string;
        model?: SitModelStatus;
      }>(`/sit/tickets${q}`);
    },
    getSitModelStatus: () => request<SitModelStatus>("/sit/model"),
    generateSitWorkbook: (body: {
      issueKey?: string;
      issueKeys?: string[];
      canvasId?: string | null;
      useTemplate?: boolean;
    }) => request<SitWorkbook>("/sit/generate", json("POST", body)),
    enqueueSitGenerateJobs: (body: { issueKey?: string; issueKeys?: string[]; canvasId?: string | null }) =>
      request<{ batchId: string; jobs: SitJob[] }>("/sit/jobs/generate", json("POST", body)),
    enqueueSitReassessJobs: (body: { workbookId: string; issueKeys?: string[]; canvasId?: string | null }) =>
      request<{ batchId: string; jobs: SitJob[] }>("/sit/jobs/reassess", json("POST", body)),
    listSitJobs: (canvasId?: string | null) => {
      const q = canvasId ? `?canvasId=${encodeURIComponent(canvasId)}` : "";
      return request<SitJobsList>(`/sit/jobs${q}`);
    },
    getSitJob: (id: string) => request<SitJob>(`/sit/jobs/${id}`),
    cancelSitJob: (id: string) => request<SitJob>(`/sit/jobs/${id}/cancel`, json("POST", {})),
    dismissSitJob: (id: string) => request<{ ok: true }>(`/sit/jobs/${id}/dismiss`, json("POST", {})),
    dismissAllSitFailedJobs: (canvasId?: string | null) =>
      request<{ dismissed: number }>("/sit/jobs/dismiss-all", json("POST", canvasId ? { canvasId } : {})),
    listSitWorkbooks: (canvasId?: string | null) => {
      const q = canvasId ? `?canvasId=${encodeURIComponent(canvasId)}` : "";
      return request<{ items: SitWorkbook[] }>(`/sit/workbooks${q}`);
    },
    getSitWorkbook: (id: string) => request<SitWorkbook>(`/sit/workbooks/${id}`),
    getSitWorkbookAudit: (id: string, canvasId?: string | null) => {
      const q = canvasId ? `?canvasId=${encodeURIComponent(canvasId)}` : "";
      return request<SitDeadAudit>(`/sit/workbooks/${id}/audit${q}`);
    },
    reassessSitWorkbook: (body: { workbookId: string; issueKeys?: string[]; canvasId?: string | null }) =>
      request<{ workbook: SitWorkbook; stats: { modelCalls: number; cases: number; model: string } }>(
        "/sit/reassess",
        json("POST", body),
      ),
    improveSitCase: (workbookId: string, rowId: string) =>
      request<{
        status: "proposal" | "no_improvement";
        proposal?: Record<string, string>;
        fixed?: string[];
        remaining?: string[];
        reason?: string;
        issuesBefore?: number;
        issuesAfter?: number;
      }>(`/sit/workbooks/${workbookId}/cases/${rowId}/improve`, json("POST", {})),
    patchSitCase: (
      workbookId: string,
      rowId: string,
      body: {
        priority?: string;
        severity?: string;
        testType?: string;
        scenario?: string;
        module?: string;
        feature?: string;
        note?: string;
        executionStatus?: string;
        actualResult?: string;
        userNote?: string;
        eisenhower?: string;
        cells?: Record<string, string>;
        softDelete?: boolean;
        undelete?: boolean;
        revertAi?: boolean;
        revertField?: string;
      },
    ) => request<SitWorkbook>(`/sit/workbooks/${workbookId}/cases/${rowId}`, json("PATCH", body)),
    addSitCase: (
      workbookId: string,
      ticketKey: string,
      opts?: { ticketSummary?: string; epicSummary?: string },
    ) =>
      request<{ workbook: SitWorkbook; row: { id: string; cells: Record<string, string> } }>(
        `/sit/workbooks/${workbookId}/cases`,
        json("POST", {
          ticketKey,
          ticketSummary: opts?.ticketSummary,
          epicSummary: opts?.epicSummary,
        }),
      ),
    /**
     * SIT v2 SSE generate. Calls onEvent for each SSE payload.
     * Returns when the stream ends. Abort via signal.
     */
    streamSitGenerate: async (
      body: {
        canvasId: string;
        tickets: Array<{ issueKey: string; mode: "new" | "append" | "open" | "template"; workbookId?: string }>;
        useTemplate?: boolean;
      },
      onEvent: (event: string, data: unknown) => void,
      signal?: AbortSignal,
    ) => {
      const bypass = isLocalAuthBypassEnabled();
      const token = bypass ? null : await getFreshIdToken(instance, accounts);
      const res = await fetch(`${atlasApiBase()}/sit/generate-stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(bypass ? { "X-Proxy-Auth": "bypass" } : {}),
        },
        body: JSON.stringify(body),
        signal,
      });
      if (!res.ok || !res.body) {
        const text = await res.text().catch(() => "");
        throw new AtlasError(text || `Generate stream failed (${res.status})`, res.status);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let currentEvent = "message";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const chunks = buf.split("\n\n");
        buf = chunks.pop() || "";
        for (const chunk of chunks) {
          const lines = chunk.split("\n");
          let dataLine = "";
          for (const line of lines) {
            if (line.startsWith("event:")) currentEvent = line.slice(6).trim();
            else if (line.startsWith("data:")) dataLine += line.slice(5).trim();
            else if (line.startsWith(":")) {
              /* heartbeat */
            }
          }
          if (!dataLine) continue;
          try {
            onEvent(currentEvent, JSON.parse(dataLine));
          } catch {
            onEvent(currentEvent, dataLine);
          }
          currentEvent = "message";
        }
      }
    },
    getSitRiskRubric: () => request<Record<string, unknown>>("/sit/risk-rubric"),
    getSitRiskEval: (workbookId: string) =>
      request<Record<string, unknown>>(`/sit/risk-eval?workbookId=${encodeURIComponent(workbookId)}`),
    sitCoverage: (canvasId?: string | null) => {
      const q = canvasId ? `?canvasId=${encodeURIComponent(canvasId)}` : "";
      return request<{
        tickets: Record<
          string,
          {
            tests: number;
            byType: Record<string, number>;
            byPriority?: Record<string, number>;
            bySeverity?: Record<string, number>;
            byQuadrant?: Record<string, number>;
            byExecutionStatus?: Record<string, number>;
            notAssessed?: number;
            automationYes?: number;
            workbookId: string;
            generator: string;
            updatedAt: number;
            summary?: string | null;
            deadFlags?: number;
          }
        >;
        workbookCount?: number;
      }>(`/sit/coverage${q}`);
    },

    /** Phase C1: visual diff vs a baseline / release canvas (match by path). */
    visualDiff: (
      canvasId: string,
      body: {
        rightCanvasId: string;
        releaseLabel?: string;
        threshold?: number;
        ignoreRegions?: Array<{ x: number; y: number; width: number; height: number }>;
        nodeIds?: string[];
      },
    ) =>
      request<{
        leftCanvasId: string;
        rightCanvasId: string;
        releaseLabel: string | null;
        pairs: Array<{
          path: string;
          leftNodeId: string;
          rightNodeId: string;
          leftUrl: string;
          rightUrl: string;
          diffUrl: string;
          percentChanged: number;
          changed: boolean;
          width: number;
          height: number;
        }>;
        changedNodeIds: string[];
        summary: { compared: number; changed: number; skipped: number };
      }>(`/canvases/${canvasId}/visual-diff`, json("POST", body)),
    /** Phase C2: probe whether a Run engine exists, then build phone/tablet/laptop sheet. */
    responsiveSheetEngine: (canvasId: string) =>
      request<{
        engine: {
          actionRun: boolean;
          videoReplay: boolean;
          scriptedDrive: boolean;
          contactSheetStrategy: string;
          note: string;
        };
      }>(`/canvases/${canvasId}/responsive-sheet`),
    responsiveSheet: (canvasId: string, body: { maxScreens?: number; savedLoginId?: string } = {}) =>
      request<{
        canvasId: string;
        engine: { actionRun: boolean; note: string };
        rows: Array<{
          nodeId: string;
          path: string;
          url: string;
          frames: Array<{
            presetId: string;
            label: string;
            category: string;
            width: number;
            height: number;
            screenshotUrl: string;
            warnings: Array<{ kind: string; message: string; detail?: string }>;
          }>;
        }>;
        posterPngUrl: string | null;
        posterPdfUrl?: string | null;
        createdAt: number;
      }>(`/canvases/${canvasId}/responsive-sheet`, json("POST", body)),
    /** Phase C3: read-only share link + PDF poster. */
    createShareLink: (canvasId: string, body: { expiresInHours?: number } = {}) =>
      request<{ token: string; urlPath: string; expiresAt: number }>(
        `/canvases/${canvasId}/share`,
        json("POST", body),
      ),
    exportCanvasPoster: (canvasId: string) =>
      request<{ pdfUrl: string; bytes: number }>(`/canvases/${canvasId}/poster`, json("POST", {})),

    /** Teams Phase 1: store team/channel ids on the canvas (config, not a second login). */
    connectTeams: (canvasId: string, body: { teamId: string; channelId: string; teamName?: string; channelName?: string }) =>
      request<Canvas>(`/canvases/${canvasId}/teams`, json("POST", body)),
    disconnectTeams: (canvasId: string) => request<Canvas>(`/canvases/${canvasId}/teams`, json("DELETE")),
    listJoinedTeams: async () => {
      const graph = await getGraphAccessToken(instance, accounts);
      return request<{ items: Array<{ id: string; displayName: string }> }>("/teams", {
        headers: { "X-Graph-Access-Token": graph },
      });
    },
    listTeamChannels: async (teamId: string) => {
      const graph = await getGraphAccessToken(instance, accounts);
      return request<{ items: Array<{ id: string; displayName: string }> }>(
        `/teams/${encodeURIComponent(teamId)}/channels`,
        { headers: { "X-Graph-Access-Token": graph } },
      );
    },
    listCanvasTeamMembers: async (canvasId: string) => {
      const graph = await getGraphAccessToken(instance, accounts);
      return request<{ items: Array<{ id: string; displayName: string; email: string | null }> }>(
        `/canvases/${canvasId}/teams/members`,
        { headers: { "X-Graph-Access-Token": graph } },
      );
    },
    /** Posts with Graph access token (ChannelMessage.Send); AppAtlas still uses the ID token. */
    sendTeamsMessage: async (
      canvasId: string,
      body: {
        text: string;
        subject?: string;
        replyToId?: string;
        issueKey?: string;
        mentions?: Array<{ id: string; displayName: string }>;
      },
    ) => {
      const graph = await getGraphAccessToken(instance, accounts);
      return request<{ graphMessageId: string; id: string }>(
        `/canvases/${canvasId}/teams/messages`,
        {
          ...json("POST", { ...body, graphAccessToken: graph }),
          headers: { "X-Graph-Access-Token": graph },
        },
      );
    },

    getSettings: () => request<AtlasSettings>("/settings"),

    listSecurityScans: (canvasId: string) =>
      request<{ items: SecurityScan[] }>(`/canvases/${encodeURIComponent(canvasId)}/security/scans`),
    runSecurityScan: (canvasId: string, body: { sample?: boolean; sessionId?: string } = {}) =>
      request<{ scan: SecurityScan; findings: SecurityFinding[] }>(
        `/canvases/${encodeURIComponent(canvasId)}/security/scans`,
        json("POST", body),
      ),
    listSecurityFindings: (canvasId: string, scanId?: string) =>
      request<{ items: SecurityFinding[] }>(
        `/canvases/${encodeURIComponent(canvasId)}/security/findings${scanId ? `?scanId=${encodeURIComponent(scanId)}` : ""}`,
      ),
    patchSecurityFinding: (canvasId: string, findingId: string, body: { status: string }) =>
      request<SecurityFinding>(
        `/canvases/${encodeURIComponent(canvasId)}/security/findings/${encodeURIComponent(findingId)}`,
        json("PATCH", body),
      ),
    getSecurityDiff: (canvasId: string) =>
      request<{
        previous: SecurityScan | null;
        latest: SecurityScan | null;
        diff: { added: SecurityFinding[]; fixed: SecurityFinding[]; unchanged: SecurityFinding[] } | null;
      }>(`/canvases/${encodeURIComponent(canvasId)}/security/diff`),
    dryRunSecurityFindingJira: (canvasId: string, findingId: string) =>
      request<{ dryRun: true; issue: { summary: string; description: string; labels: string[] } }>(
        `/canvases/${encodeURIComponent(canvasId)}/security/findings/${encodeURIComponent(findingId)}/jira-dry-run`,
        json("POST", {}),
      ),

    listSecurityPasses: (canvasId: string) =>
      request<{
        passes: Array<{
          id: string;
          title: string;
          kind: string;
          built: boolean;
          unlockCount: number;
          description: string;
          coverage?: {
            covers: number;
            fullyVerifies: number;
            partiallyObserves: number;
            cannotAutomate: number;
            cannotReasons?: string[];
            byCategory?: Record<string, string[]>;
            checkIds?: string[];
            overlapsWithPass1?: string[];
          } | null;
        }>;
        jobs: Array<{
          id: string;
          passId: string;
          status: string;
          progress: Record<string, unknown>;
          summary?: Record<string, unknown>;
          error?: string | null;
          startedAt?: number | null;
          finishedAt?: number | null;
          heartbeatAt?: number | null;
          createdByName?: string | null;
        }>;
        roadmap?: Record<string, number>;
        overlaps?: string[];
        totals?: Record<string, number>;
        tooltip?: string;
      }>(`/canvases/${encodeURIComponent(canvasId)}/security/passes`),
    enqueueSecurityPass: (canvasId: string, passId: string) =>
      request<Record<string, unknown>>(
        `/canvases/${encodeURIComponent(canvasId)}/security/passes/${encodeURIComponent(passId)}`,
        json("POST", {}),
      ),
    enqueueSecurityRunAll: (canvasId: string) =>
      request<{ runId: string; batchId: string; jobs: unknown[] }>(
        `/canvases/${encodeURIComponent(canvasId)}/security/passes/run-all`,
        json("POST", {}),
      ),
    cancelSecurityPassJob: (canvasId: string, jobId: string) =>
      request<Record<string, unknown>>(
        `/canvases/${encodeURIComponent(canvasId)}/security/jobs/${encodeURIComponent(jobId)}/cancel`,
        json("POST", {}),
      ),
    retrySecurityPass: (canvasId: string, passId: string) =>
      request<Record<string, unknown>>(
        `/canvases/${encodeURIComponent(canvasId)}/security/passes/${encodeURIComponent(passId)}/retry`,
        json("POST", {}),
      ),
    listSecurityJobEvents: (canvasId: string, jobId: string, after = 0) =>
      request<{ items: Array<{ id: number; at: number; step: string; detail: string | null; url: string | null; detector: string | null; result: string | null }> }>(
        `/canvases/${encodeURIComponent(canvasId)}/security/jobs/${encodeURIComponent(jobId)}/events?after=${after}`,
      ),
    getSecurityReport: (canvasId: string) =>
      request<Record<string, unknown>>(`/canvases/${encodeURIComponent(canvasId)}/security/report`),
    getSecurityResults: (canvasId: string) =>
      request<{ items: unknown[]; tally: Record<string, number>; inventory: unknown }>(
        `/canvases/${encodeURIComponent(canvasId)}/security/results`,
      ),
    attestSecurityCheck: (
      canvasId: string,
      checkId: string,
      body: { humanStatus: "pass" | "fail" | "na"; notes?: string; evidenceBase64?: string; evidenceFilename?: string },
    ) =>
      request<Record<string, unknown>>(
        `/canvases/${encodeURIComponent(canvasId)}/security/checks/${encodeURIComponent(checkId)}/attest`,
        json("POST", body),
      ),
    ingestSecurityAgentRun: (
      canvasId: string,
      body: { checkName: string; runId: string; verdict: string; detail?: string; notes?: string },
    ) =>
      request<{ checkId: string; status: string; coveredCheckIds: string[] }>(
        `/canvases/${encodeURIComponent(canvasId)}/security/agent-ingest`,
        json("POST", body),
      ),
    exportSecurityReport: async (canvasId: string, format: "json" | "html" | "xlsx") => {
      const bypass = isLocalAuthBypassEnabled();
      const token = bypass ? null : await getFreshIdToken(instance, accounts);
      const res = await fetch(
        `${atlasApiBase()}/canvases/${encodeURIComponent(canvasId)}/security/export/${format}`,
        { headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) } },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new AtlasError((err as { error?: string }).error ?? res.statusText, res.status);
      }
      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition") || "";
      const match = /filename="([^"]+)"/.exec(cd);
      return { blob, filename: match?.[1] || `security-report.${format}` };
    },

    /** Canvas GitHub trial (logs `cicdCanvasTrial`)  -  secondary; prefer CI/CD page. */
    connectGithub: (
      canvasId: string,
      body: { owner: string; repo: string; openapiPath?: string; smokeBaseUrl?: string },
    ) =>
      request<Canvas & { github: CanvasGithub; webhookPath: string }>(
        `/canvases/${canvasId}/github`,
        json("POST", body),
      ),
    disconnectGithub: (canvasId: string) => request<Canvas>(`/canvases/${canvasId}/github`, json("DELETE")),

    /** CI/CD page: enable trigger secret for Jenkins/Actions (uses canvas Swagger). */
    enableCicd: (canvasId: string, body: { smokeBaseUrl?: string } = {}) =>
      request<Canvas & { cicd: CanvasCicd; triggerPath: string; snippets: CicdSnippets }>(
        `/canvases/${canvasId}/cicd`,
        json("POST", body),
      ),
    disableCicd: (canvasId: string) => request<Canvas>(`/canvases/${canvasId}/cicd`, json("DELETE")),
    rotateCicdSecret: (canvasId: string) =>
      request<Canvas & { cicd: CanvasCicd; snippets: CicdSnippets }>(
        `/canvases/${canvasId}/cicd/rotate`,
        json("POST", {}),
      ),
    listCicdRuns: (canvasId: string) =>
      request<{ items: CicdRun[]; cicd: CanvasCicd | null }>(`/canvases/${canvasId}/cicd/runs`),
    getCicdRun: (canvasId: string, runId: string) => request<CicdRun>(`/canvases/${canvasId}/cicd/runs/${runId}`),
    startCicdRun: (canvasId: string, body: { ref?: string; title?: string } = {}) =>
      request<CicdRun>(`/canvases/${canvasId}/cicd/run`, json("POST", body)),

    /** Standalone pipelines (base URL + Swagger  -  no canvas required). */
    listCicdPipelines: () => request<{ items: CicdPipeline[] }>("/cicd/pipelines"),
    createCicdPipeline: (body: { name: string; baseUrl: string; swaggerUrl: string; mode?: "live" | "demo" }) =>
      request<{ pipeline: CicdPipeline; triggerSecret: string; snippets: CicdSnippets }>(
        "/cicd/pipelines",
        json("POST", body),
      ),
    createWalletCicdDemo: () =>
      request<{
        pipeline: CicdPipeline;
        triggerSecret: string;
        snippets: CicdSnippets;
        runs: PipelineRun[];
      }>("/cicd/pipelines/demo/wallet", json("POST", {})),
    deleteCicdPipeline: (id: string) => request<void>(`/cicd/pipelines/${id}`, json("DELETE")),
    listPipelineRuns: (id: string) => request<{ items: PipelineRun[] }>(`/cicd/pipelines/${id}/runs`),
    getPipelineRun: (pipelineId: string, runId: string) =>
      request<PipelineRun>(`/cicd/pipelines/${pipelineId}/runs/${runId}`),
    startPipelineRun: (id: string, body: { title?: string; event?: string; branch?: string } = {}) =>
      request<PipelineRun>(`/cicd/pipelines/${id}/run`, json("POST", body)),
    rotatePipelineSecret: (id: string) =>
      request<{ triggerSecret: string; snippets: CicdSnippets }>(`/cicd/pipelines/${id}/rotate`, json("POST", {})),
  };
}

export type AtlasClient = ReturnType<typeof atlasClient>;

/** Viewer and screenshot URLs may be relative to the API, or absolute on a backend host under /atlas-api. */
export const atlasUrl = (url: string) => {
  const api = atlasApiBase();
  if (!/^https?:/.test(url)) return `${api}${url}`;
  try {
    const parsed = new URL(url);
    if (parsed.pathname === "/atlas-api" || parsed.pathname.startsWith("/atlas-api/")) {
      return `${api}${parsed.pathname.slice("/atlas-api".length)}${parsed.search}`;
    }
  } catch {
    return url;
  }
  return url;
};
