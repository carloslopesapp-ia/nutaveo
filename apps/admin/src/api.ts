/** Ligação à API. A sessão é um cookie seguro de api.nutaveo.com (igual à app). */
export const API_URL: string =
  import.meta.env.VITE_API_URL ?? (location.hostname === "localhost" ? "http://localhost:8787" : "https://api.nutaveo.com");

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public detail?: string,
  ) {
    super(code);
  }
}

export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(API_URL + path, {
    method,
    credentials: "include",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as { code?: string; error?: string; detail?: string } | null;
  if (!res.ok) throw new ApiError(res.status, data?.code ?? data?.error ?? "unknown", data?.detail);
  return data as T;
}

/** Envia um ficheiro tal como está (corpo binário). */
export async function upload(path: string, file: File): Promise<void> {
  const res = await fetch(API_URL + path, { method: "PUT", credentials: "include", headers: { "Content-Type": file.type }, body: file });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new ApiError(res.status, data?.error ?? "unknown");
  }
}
