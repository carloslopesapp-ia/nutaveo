/**
 * Fotos de receitas geradas por IA (decisão do Carlos, 2026-12-04: OpenAI gpt-image).
 * Analogia: um ilustrador que recebe a receita escrita e devolve UM prato. Desenha, não pesa:
 * as gramas guardadas na receita é que são a referência (ver imageBrief em @nutaveo/domain).
 */
export type GeneratedImage = { bytes: Uint8Array; type: "image/png" };
export type ImageGenerator = {
  model: string;
  /** Devolve um PNG com fundo transparente. */
  generate(prompt: string): Promise<GeneratedImage>;
};

/** Texto curto do erro do fornecedor (para o admin perceber a causa). Nunca leva chaves. */
export async function providerError(prefix: string, res: Response): Promise<Error> {
  const data = (await res.json().catch(() => null)) as { error?: { message?: string; code?: string } } | null;
  const msg = (data?.error?.message ?? data?.error?.code ?? "").replace(/sk-[\w*-]+/g, "[chave]").slice(0, 300);
  return new Error(`${prefix} ${res.status}${msg ? `: ${msg}` : ""}`);
}

export function openaiImages(opts: { apiKey: string; model: string }): ImageGenerator {
  return {
    model: opts.model,
    async generate(prompt) {
      const res = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: { Authorization: `Bearer ${opts.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: opts.model, prompt, n: 1, size: "1024x1024", quality: "medium", background: "transparent", output_format: "png" }),
        signal: AbortSignal.timeout(110_000),
      });
      if (!res.ok) throw await providerError("OpenAI imagens", res);
      const data = (await res.json()) as { data?: { b64_json?: string }[] };
      const b64 = data.data?.[0]?.b64_json;
      if (!b64) throw new Error("images: sem imagem");
      const bin = atob(b64);
      return { bytes: Uint8Array.from(bin, (c) => c.charCodeAt(0)), type: "image/png" };
    },
  };
}

/** PNG mínimo para os testes (1×1 pixel transparente). */
export function fakeImages(): ImageGenerator & { prompts: string[] } {
  const png = Uint8Array.from(
    atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="),
    (c) => c.charCodeAt(0),
  );
  const prompts: string[] = [];
  return {
    model: "fake",
    prompts,
    async generate(prompt) {
      prompts.push(prompt);
      return { bytes: png, type: "image/png" };
    },
  };
}
