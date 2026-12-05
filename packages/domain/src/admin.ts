/**
 * Painel de administração (admin.nutaveo.com): regras partilhadas pela API e pelo painel.
 *
 * Fase 1: imagens e vídeos dos conteúdos que já existem (receitas, exercícios, desperdício).
 * Analogia: cada conteúdo tem "molduras" vazias (slots); o painel só põe ou tira a fotografia da moldura.
 * Os ficheiros vão para o R2, nas mesmas pastas que a app já lê.
 */
import { recipes } from "./recipes";
import { exercises } from "./exercises";
import { wasteArticles } from "./waste";

export type MediaType = "image" | "video";

/** Formatos aceites e a extensão com que ficam guardados. */
export const mediaFormats: Record<MediaType, Record<string, string>> = {
  image: { "image/webp": "webp", "image/jpeg": "jpg" },
  video: { "video/mp4": "mp4", "video/webm": "webm" },
};

/** Tamanho máximo de cada ficheiro (bytes). */
export const MEDIA_LIMITS: Record<MediaType, number> = {
  image: 5 * 1024 * 1024,
  video: 50 * 1024 * 1024,
};

export const mediaKinds = ["recipes", "exercises", "waste"] as const;
export type MediaKind = (typeof mediaKinds)[number];
export const isMediaKind = (v: string): v is MediaKind => (mediaKinds as readonly string[]).includes(v);

/** As molduras de cada tipo de conteúdo. */
export const mediaSlots: Record<MediaKind, Record<string, MediaType>> = {
  recipes: { image: "image" },
  exercises: { image: "image", image2: "image", image3: "image", image4: "image", image5: "image", video: "video" },
  waste: { before: "image", after: "image" },
};

export function mediaSlugs(kind: MediaKind): string[] {
  if (kind === "recipes") return recipes.map((r) => r.slug);
  if (kind === "exercises") return exercises.map((e) => e.slug);
  return wasteArticles.map((a) => a.slug);
}

/** Onde o ficheiro fica no R2 (as mesmas chaves que as rotas públicas já leem). */
export function mediaKey(kind: MediaKind, slug: string, slot: string, ext: string): string {
  if (kind === "waste") return `waste/${slug}-${slot}.${ext}`;
  // Exercícios: a 1.ª imagem é exercises/<slug>.webp; as outras exercises/<slug>-2.webp ... -5.webp.
  const n = /^image([2-5])$/.exec(slot)?.[1];
  if (kind === "exercises" && n) return `exercises/${slug}-${n}.${ext}`;
  return `${kind}/${slug}.${ext}`;
}

/** Todas as chaves possíveis de uma moldura (uma por formato). */
export function mediaKeys(kind: MediaKind, slug: string, slot: string): string[] {
  const type = mediaSlots[kind][slot]!;
  return Object.values(mediaFormats[type]).map((ext) => mediaKey(kind, slug, slot, ext));
}

/** Endereço público onde a app mostra o ficheiro (relativo à API). */
export function mediaPublicPath(kind: MediaKind, slug: string, slot: string): string {
  if (kind === "waste") return `/waste/${slug}/${slot}`;
  return `/${kind}/${slug}/${slot}`;
}

export type AdminMediaItem = { slug: string; slots: Record<string, boolean> };
export type AdminMediaResponse = { kind: MediaKind; items: AdminMediaItem[] };
export type AdminMe = { email: string; name: string };
