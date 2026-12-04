/**
 * Onde ficam as fotos dos pratos: Cloudflare R2, bucket "nutaveo-plates" (jurisdição UE), privado.
 * Só a API lê e escreve. Chave = "<userId>/<readingId>", para apagar tudo de uma conta de uma vez.
 */
export type PhotoStore = {
  put(key: string, bytes: Uint8Array, type: string): Promise<void>;
  /** `range` só serve para vídeos (o Safari pede-os aos bocados). Devolve o tamanho total e o pedaço enviado. */
  get(key: string, range?: ByteRange): Promise<StoredFile | null>;
  delete(keys: string[]): Promise<void>;
  /** O ficheiro existe? (sem o descarregar) */
  exists(key: string): Promise<boolean>;
  /** Apaga todas as fotos de uma conta. */
  deleteUser(userId: string): Promise<void>;
};

export type ByteRange = { offset: number; length?: number };
export type StoredFile = { body: ReadableStream | Uint8Array; type: string; size?: number; range?: { offset: number; length: number } };

export const photoKey = (userId: string, readingId: string) => `${userId}/${readingId}`;

export function r2Store(bucket: R2Bucket): PhotoStore {
  return {
    async put(key, bytes, type) {
      await bucket.put(key, bytes, { httpMetadata: { contentType: type } });
    },
    async get(key, range) {
      const o = await bucket.get(key, range ? { range } : undefined);
      if (!o) return null;
      const r = range && o.range && "offset" in o.range ? { offset: o.range.offset ?? 0, length: o.range.length ?? o.size - (o.range.offset ?? 0) } : undefined;
      return { body: o.body, type: o.httpMetadata?.contentType ?? "image/jpeg", size: o.size, range: r };
    },
    async exists(key) {
      return (await bucket.head(key)) !== null;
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
    async get(key, range) {
      const f = files.get(key);
      if (!f) return null;
      if (!range) return { body: f.bytes, type: f.type, size: f.bytes.length };
      const length = Math.min(range.length ?? f.bytes.length - range.offset, f.bytes.length - range.offset);
      return { body: f.bytes.slice(range.offset, range.offset + length), type: f.type, size: f.bytes.length, range: { offset: range.offset, length } };
    },
    async exists(key) {
      return files.has(key);
    },
    async delete(keys) {
      for (const k of keys) files.delete(k);
    },
    async deleteUser(userId) {
      for (const k of [...files.keys()]) if (k.startsWith(`${userId}/`)) files.delete(k);
    },
  };
}
