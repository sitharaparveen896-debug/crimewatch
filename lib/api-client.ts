/** Small typed fetch wrapper for client components calling our JSON API. */
export interface ApiError {
  error: string;
  fieldErrors?: Record<string, string>;
  status: number;
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

export async function apiFetch<T>(url: string, init: RequestInit & { json?: unknown } = {}): Promise<ApiResult<T>> {
  const { json, headers, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(url, {
      ...rest,
      headers: json !== undefined ? { "Content-Type": "application/json", ...headers } : headers,
      body: json !== undefined ? JSON.stringify(json) : rest.body,
      credentials: "same-origin",
    });
  } catch {
    return { ok: false, error: { error: "Network error. Check your connection and try again.", status: 0 } };
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* empty body */
  }
  if (!res.ok) {
    const b = (body ?? {}) as Partial<ApiError>;
    return {
      ok: false,
      error: { error: b.error ?? `Request failed (${res.status}).`, fieldErrors: b.fieldErrors, status: res.status },
    };
  }
  return { ok: true, data: body as T };
}
