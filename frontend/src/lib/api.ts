import { clearAuthSession, getAuthToken } from "@/lib/auth-session";
import type {
  AnalyticsSummary,
  AuthUser,
  DamageTicketResponse,
  HTTPValidationError,
  ImageReportResultResponse,
  LoginRequest,
  NearbyBundleResponse,
  OfficialCreateRequest,
  ProofOfRepairVerificationResponse,
  RegisterRequest,
  TicketListParams,
  TicketListResponse,
  TicketPriorityUpdate,
  TicketStatus,
  TicketUpdate,
  TokenResponse,
  ValidationError,
  VideoReportResultResponse,
} from "@/types/api";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL?.trim() ||
  "https://backend-cep-os.vercel.app"
).replace(/\/+$/, "");

export function resolveMediaUrl(
  url: string | null | undefined,
): string | null {
  if (!url) {
    return null;
  }

  if (url.startsWith("http://") || url.startsWith("https://")) {
    return url;
  }

  const normalizedPath = url.startsWith("/") ? url : `/${url}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

export class ApiError extends Error {
  status: number;
  detail: string;
  raw?: unknown;

  constructor(status: number, detail: string, raw?: unknown) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
    this.raw = raw;
  }
}

function isValidationErrorItem(item: unknown): item is ValidationError {
  return (
    typeof item === "object" &&
    item !== null &&
    "msg" in item &&
    typeof (item as { msg: unknown }).msg === "string"
  );
}

function isHtmlPayload(body: string, contentType: string): boolean {
  const lowerContentType = contentType.toLowerCase();
  if (lowerContentType.includes("text/html")) {
    return true;
  }
  const trimmed = body.trim().toLowerCase();
  return trimmed.startsWith("<!doctype") || trimmed.startsWith("<html");
}

function extractErrorDetail(
  body: unknown,
  fallback: string,
  contentType: string,
): string {
  if (typeof body === "object" && body !== null && "detail" in body) {
    const detail = (body as { detail?: unknown }).detail;

    if (typeof detail === "string" && detail.trim().length > 0) {
      return isHtmlPayload(detail, contentType) ? fallback : detail;
    }

    if (Array.isArray(detail)) {
      const validationErrors = (body as HTTPValidationError).detail ?? [];
      const formatted = validationErrors
        .filter(isValidationErrorItem)
        .map((err) => {
          const location = Array.isArray(err.loc)
            ? err.loc.map(String).join(".")
            : "";
          return location ? `${location}: ${err.msg}` : err.msg;
        })
        .filter((msg) => msg.length > 0);

      if (formatted.length > 0) {
        return formatted.join("; ");
      }
    }
  }

  if (typeof body === "string" && body.trim().length > 0) {
    return isHtmlPayload(body, contentType) ? fallback : body;
  }

  return fallback;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${API_BASE_URL}${normalizedPath}`;

  const headers = new Headers(init?.headers);
  const token = getAuthToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers,
    });
  } catch (error) {
    const message =
      error instanceof Error && error.message
        ? error.message
        : "Network error reaching backend";
    throw new ApiError(0, message);
  }

  const contentType = response.headers.get("content-type") ?? "";
  const text = await response.text();
  let body: unknown = undefined;

  if (text.length > 0) {
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      body = text;
    }
  }

  if (!response.ok) {
    if (response.status === 401) {
      clearAuthSession();
    }
    const fallback = `HTTP ${response.status} ${response.statusText || "Request failed"}`.trim();
    const detail = extractErrorDetail(body, fallback, contentType);
    throw new ApiError(response.status, detail, body);
  }

  return (body ?? {}) as T;
}

export async function getHealth(): Promise<Record<string, unknown>> {
  return request<Record<string, unknown>>("/api/v1/health", {
    method: "GET",
  });
}

export async function submitImageReport(
  formData: FormData,
): Promise<ImageReportResultResponse> {
  return request<ImageReportResultResponse>("/api/v1/reports/image", {
    method: "POST",
    body: formData,
  });
}

export async function listTickets(
  params?: TicketListParams,
): Promise<TicketListResponse> {
  const searchParams = new URLSearchParams();

  if (params) {
    const entries = Object.entries(params) as [
      keyof TicketListParams,
      TicketListParams[keyof TicketListParams],
    ][];

    for (const [key, value] of entries) {
      if (value !== undefined && value !== null && String(value) !== "") {
        searchParams.append(key, String(value));
      }
    }
  }

  const query = searchParams.toString();
  const path = query ? `/api/v1/tickets/?${query}` : "/api/v1/tickets/";

  return request<TicketListResponse>(path, {
    method: "GET",
  });
}

export async function getTicket(
  ticketIdOrCode: string | number,
): Promise<DamageTicketResponse> {
  return request<DamageTicketResponse>(
    `/api/v1/tickets/${encodeURIComponent(String(ticketIdOrCode))}`,
    {
      method: "GET",
    },
  );
}

export async function updateTicket(
  ticketId: number,
  payload: TicketUpdate,
): Promise<DamageTicketResponse> {
  return request<DamageTicketResponse>(`/api/v1/tickets/${ticketId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

export async function updateTicketPriority(
  ticketId: number,
  payload: TicketPriorityUpdate,
): Promise<DamageTicketResponse> {
  return request<DamageTicketResponse>(`/api/v1/tickets/${ticketId}/priority`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

export async function deleteTicket(
  ticketId: number,
): Promise<Record<string, unknown>> {
  return request<Record<string, unknown>>(`/api/v1/tickets/${ticketId}`, {
    method: "DELETE",
  });
}

export async function getAnalyticsSummary(): Promise<AnalyticsSummary> {
  return request<AnalyticsSummary>("/api/v1/analytics/summary", {
    method: "GET",
  });
}

export async function seedDemoData(
  force = false,
): Promise<Record<string, unknown>> {
  return request<Record<string, unknown>>(`/api/v1/demo/seed?force=${force}`, {
    method: "POST",
  });
}

export async function getNearbyBundle(
  ticketId: number,
  radiusMeters = 1000,
): Promise<NearbyBundleResponse> {
  return request<NearbyBundleResponse>(
    `/api/v1/tickets/${ticketId}/nearby-bundle?radius_meters=${radiusMeters}`,
    {
      method: "GET",
    },
  );
}

export async function resolveTicketWithProof(
  ticketId: number,
  afterImageFile: File,
): Promise<ProofOfRepairVerificationResponse> {
  const formData = new FormData();
  formData.append("after_image", afterImageFile);

  return request<ProofOfRepairVerificationResponse>(
    `/api/v1/tickets/${ticketId}/resolve`,
    {
      method: "POST",
      body: formData,
    },
  );
}

export async function submitVideoReport(
  formData: FormData,
): Promise<VideoReportResultResponse> {
  return request<VideoReportResultResponse>("/api/v1/reports/video", {
    method: "POST",
    body: formData,
  });
}

export async function login(payload: LoginRequest): Promise<TokenResponse> {
  return request<TokenResponse>("/api/v1/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

export async function register(
  payload: RegisterRequest,
): Promise<TokenResponse> {
  return request<TokenResponse>("/api/v1/auth/register", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

export async function getCurrentUser(): Promise<AuthUser> {
  return request<AuthUser>("/api/v1/auth/me", {
    method: "GET",
  });
}

export async function createOfficial(
  payload: OfficialCreateRequest,
): Promise<AuthUser> {
  return request<AuthUser>("/api/v1/auth/officials", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

export async function updateTicketStatus(
  ticketId: number,
  status: TicketStatus,
): Promise<DamageTicketResponse> {
  const response = await request<
    DamageTicketResponse | { ticket?: DamageTicketResponse }
  >(`/api/v1/tickets/${ticketId}/status`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ status }),
  });

  if (
    typeof response === "object" &&
    response !== null &&
    "ticket" in response &&
    response.ticket
  ) {
    return response.ticket;
  }

  return response as DamageTicketResponse;
}
