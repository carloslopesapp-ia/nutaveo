/**
 * Onde ficam as fotos dos pratos: Cloudflare R2, bucket "nutaveo-plates" (jurisdição UE), privado.
 * Só a API lê e escreve. Chave = "<userId>/<readingId>", para apagar tudo de uma conta de uma vez.
 */
export type PhotoStore = {
  put(key: string, bytes: Uint8Array, type: string): Promise<void>;
  get(key: string): Promise<{ body: ReadableStream | Uint8Array; type: string } | null>;
  delete(keys: string[]): Promise<void>;
  /** Apaga todas as fotos de uma conta. */
  deleteUser(userId: string): Promise<void>;
};

export const photoKey = (userId: string, readingId: string) => `${userId}/${readingId}`;

export function r2Store(bucket: R2Bucket): PhotoStore {
  return {
    async put(key, bytes, type) {
      await bucket.put(key, bytes, { httpMetadata: { contentType: type } });
    },
    async get(key) {
      const o = await bucket.get(key);
      return o ? { body: o.body, type: o.httpMetadata?.contentType ?? "image/jpeg" } : null;
    },
    async delete(keys) {
      for (let i = 0; i < keys.length; i += 1000) await bucket.delete(keys.slice(i, i + 1000));
    },
    async deleteUser(userId) {
      let cursor: string | undefined;
      do {
        const list = await bucket.list({ prefix: `${userId}/`, cursor });
        if (list.objects.length) await bucket.delete(list.objects.map((o) => o.key));
        cursor = list.truncated ? list.cursor : undefined;
      } while (cursor);
    },
  };
}

/** Fotos em memória (testes e computador). */
export function memoryStore(): PhotoStore & { files: Map<string, { bytes: Uint8Array; type: string }> } {
  const files = new Map<string, { bytes: Uint8Array; type: string }>();
  return {
    files,
    async put(key, bytes, type) {
      files.set(key, { bytes, type });
    },
    async get(key) {
      const f = files.get(key);
      return f ? { body: f.bytes, type: f.type } : null;
    },
    async delete(keys) {
      for (const k of keys) files.delete(k);
    },
    async deleteUser(userId) {
      for (const k of [...files.keys()]) if (k.startsWith(`${userId}/`)) files.delete(k);
    },
  };
}
