/**
 * Cifra dos dados de saúde (AES-256-GCM, Web Crypto dos Workers).
 *
 * Analogia: a base de dados é o cofre; isto é um cofre dentro do cofre.
 * A chave (HEALTH_DATA_KEY, 32 bytes em base64) vive nos segredos da Cloudflare,
 * nunca na base de dados. O id do utilizador entra como "dados associados":
 * um texto cifrado copiado para outro utilizador deixa de abrir.
 */

const VERSION = "v1";

function b64encode(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function b64decode(text: string): Uint8Array {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

const keyCache = new Map<string, Promise<CryptoKey>>();

export function importKey(base64Key: string): Promise<CryptoKey> {
  let key = keyCache.get(base64Key);
  if (!key) {
    const raw = b64decode(base64Key);
    if (raw.length !== 32) throw new Error("HEALTH_DATA_KEY tem de ter 32 bytes (base64)");
    key = crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
    keyCache.set(base64Key, key);
  }
  return key;
}

export async function encryptJson(base64Key: string, userId: string, value: unknown): Promise<string> {
  const key = await importKey(base64Key);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(value));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(userId) }, key, data),
  );
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return `${VERSION}:${b64encode(out)}`;
}

export async function decryptJson<T>(base64Key: string, userId: string, payload: string): Promise<T> {
  const [version, body] = payload.split(":");
  if (version !== VERSION || !body) throw new Error("Formato de cifra desconhecido");
  const key = await importKey(base64Key);
  const bytes = b64decode(body);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.slice(0, 12), additionalData: new TextEncoder().encode(userId) },
    key,
    bytes.slice(12),
  );
  return JSON.parse(new TextDecoder().decode(plain)) as T;
}
