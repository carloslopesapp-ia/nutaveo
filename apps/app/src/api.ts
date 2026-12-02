/**
 * Ligação à API (api.nutaveo.com). A sessão vai num cookie seguro que o browser
 * envia sozinho (credentials: "include"); a app nunca vê a chave da sessão.
 */
import type { MessageKey } from "@nutaveo/i18n";

export const API_URL: string =
  import.meta.env.VITE_API_URL ?? (location.hostname === "localhost" ? "http://localhost:8787" : "https://api.nutaveo.com");

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    /** Corpo da resposta (ex.: { barcode } quando o código não existe). */
    public body: unknown = null,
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
  const data = (await res.json().catch(() => null)) as { code?: string; error?: string } | null;
  if (!res.ok) throw new ApiError(res.status, data?.code ?? data?.error ?? "unknown", data);
  return data as T;
}

/** Traduz um erro da API numa mensagem para a pessoa. */
export function errorMessage(e: unknown): MessageKey {
  if (!(e instanceof ApiError)) return "error.generic";
  if (e.status === 429) return "error.tooMany";
  switch (e.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
    case "INVALID_PASSWORD":
    case "INVALID_EMAIL":
      return "error.invalidCredentials";
    case "EMAIL_NOT_VERIFIED":
      return "error.emailNotVerified";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "error.userExists";
    case "PASSWORD_TOO_SHORT":
      return "error.weakPassword";
    case "INVALID_TOKEN":
    case "TOKEN_EXPIRED":
      return "error.invalidToken";
    case "invalid":
      return "error.invalidData";
    default:
      return "error.generic";
  }
}

/** Para onde voltam os links dos emails. */
export const appUrl = (path: string) => location.origin + path;

/** Envia uma foto (corpo binário). Módulo 3. */
export async function apiUpload<T = unknown>(path: string, blob: Blob, method: "POST" | "PUT" = "POST"): Promise<T> {
  const res = await fetch(API_URL + path, { method, credentials: "include", headers: { "Content-Type": blob.type }, body: blob });
  const data = (await res.json().catch(() => null)) as { error?: string } | null;
  if (!res.ok) throw new ApiError(res.status, data?.error ?? "unknown", data);
  return data as T;
}

/** Descarrega uma imagem privada (com a sessão) e devolve um endereço local para <img>. */
export async function apiImage(path: string): Promise<string | null> {
  const res = await fetch(API_URL + path, { credentials: "include" });
  if (!res.ok) return null;
  return URL.createObjectURL(await res.blob());
}
