export type Urgency = "high" | "medium" | "low";

export interface Finding {
  scanner: string;
  rule_id: string;
  severity: string;
  file: string | null;
  line: number | null;
  snippet: string;
  message: string;
  package: string | null;
  version: string | null;
  urgency: Urgency;
  verdict: string | null;
  what_could_happen: string | null;
  where: string | null;
  how_to_fix: string | null;
  reason: string | null;
  fix_prompt: string;
  label: string | null;
}

export interface Report {
  status: string;
  generated_at: string;
  findings: Finding[];
  dismissed: Finding[];
  checked: string[];
  not_checked: string[];
  warnings: string[];
  disclaimer: string;
  llm_enabled: boolean;
  llm_provider: string | null;
}

export interface ScanStatus {
  status: string;
  stage?: string | null;
  error?: string | null;
}

export interface SubmitResponse {
  status_url: string;
  report_url: string;
}

export interface RuntimeConfig {
  llm_enabled: boolean;
  llm_provider: string | null;
}

declare global {
  interface Window {
    __VIBECHECK__?: RuntimeConfig;
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function readError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { detail?: unknown };
    if (typeof data.detail === "string") return data.detail;
    if (Array.isArray(data.detail) && data.detail[0]?.msg) {
      return String(data.detail[0].msg);
    }
  } catch {
    /* non-JSON error body */
  }
  if (response.status === 404 || response.status === 405) {
    return "Hosted scanning isn't connected on this deployment yet. Run VibeCheck locally from the README.";
  }
  if (response.status === 429) {
    return "Daily scan limit reached. Try again tomorrow.";
  }
  if (response.status >= 500) {
    return "The scan service failed before starting. Try again later or run VibeCheck locally.";
  }
  return "The scan could not be started. Check the repository URL and try again.";
}

export async function scanServiceAvailable(): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch("/healthz", {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) return false;
    const type = response.headers.get("content-type") ?? "";
    if (!type.includes("application/json")) return false;
    const data = (await response.json()) as { ok?: unknown };
    return data.ok === true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function submitScan(repoUrl: string): Promise<SubmitResponse> {
  const response = await fetch("/api/scans", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ repo_url: repoUrl, owns_code: true }),
  });
  if (!response.ok) {
    throw new ApiError(await readError(response), response.status);
  }
  let data: SubmitResponse;
  try {
    data = (await response.json()) as SubmitResponse;
  } catch {
    throw new ApiError(
      "Hosted scanning isn't connected on this deployment yet. Run VibeCheck locally from the README.",
      response.status
    );
  }
  if (!data.status_url || !data.report_url) {
    throw new ApiError("The scan service returned an unexpected response.", 500);
  }
  return data;
}

export async function fetchScanStatus(statusUrl: string): Promise<ScanStatus> {
  const response = await fetch(statusUrl, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) {
    throw new ApiError("status request failed", response.status);
  }
  return (await response.json()) as ScanStatus;
}

export async function fetchReport(token: string): Promise<Report> {
  const response = await fetch(`/r/${encodeURIComponent(token)}?format=json`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) {
    throw new ApiError("Report not found", response.status);
  }
  return (await response.json()) as Report;
}

export function getRuntimeConfig(): RuntimeConfig {
  if (typeof window !== "undefined" && window.__VIBECHECK__) {
    return window.__VIBECHECK__;
  }
  return {
    llm_enabled: document.body.dataset.llmEnabled === "true",
    llm_provider: document.body.dataset.llmProvider || null,
  };
}

export function llmDisclosure(config: RuntimeConfig): string {
  return config.llm_enabled
    ? `Code snippets are sent to an LLM provider (${config.llm_provider ?? "the configured provider"}). Free AI services may keep or train on them.`
    : "No code leaves this server: AI explanations are off.";
}

export function formatDate(value: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function scannerLabel(scanner: string): string {
  const names: Record<string, string> = {
    gitleaks: "Gitleaks",
    semgrep: "Semgrep",
    osv: "OSV",
  };
  return names[scanner] ?? scanner ?? "Scanner";
}

export function urgencyLabel(urgency: string): string {
  const labels: Record<string, string> = {
    high: "High priority",
    medium: "Medium priority",
    low: "Low priority",
  };
  return labels[urgency] ?? "Priority";
}

export function locationLabel(finding: Finding): string {
  if (finding.file) {
    return finding.line != null
      ? `${finding.file}:${finding.line}`
      : finding.file;
  }
  if (finding.package) {
    return finding.version
      ? `${finding.package}@${finding.version}`
      : finding.package;
  }
  return "";
}
