/**
 * Клиент API. Сервер отвечает ошибками в едином формате (ARCHITECTURE §5.1):
 * {"error": {"code": "...", "message": "...", "fields": {...}}}
 */
export interface ApiErrorBody {
  code: string;
  message: string;
  fields?: Record<string, string>;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string>;

  constructor(status: number, body: ApiErrorBody) {
    super(body.message);
    this.name = "ApiError";
    this.status = status;
    this.code = body.code;
    this.fields = body.fields ?? {};
  }
}

const NETWORK_MESSAGE = "Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.";

function isErrorEnvelope(x: unknown): x is { error: ApiErrorBody } {
  if (typeof x !== "object" || x === null || !("error" in x)) return false;
  const e = (x as { error: unknown }).error;
  return typeof e === "object" && e !== null && typeof (e as ApiErrorBody).code === "string" && typeof (e as ApiErrorBody).message === "string";
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { credentials: "same-origin", ...init, headers });
  } catch {
    throw new ApiError(0, { code: "network_error", message: NETWORK_MESSAGE });
  }
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    if (isErrorEnvelope(data)) throw new ApiError(res.status, data.error);
    throw new ApiError(res.status, { code: "http_error", message: `Ошибка сервера (${res.status}). Попробуйте позже.` });
  }
  return data as T;
}

export interface Health {
  status: "ok" | "degraded";
  database: "ok" | "unavailable";
  version: string;
}

export const getHealth = () => apiFetch<Health>("/health");
