const DEFAULT_TIMEOUT_MS = 20_000;

export class AnthropicJsonError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AnthropicJsonError";
  }
}

export function extractJsonBlock(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) return text.slice(start, end + 1);
  throw new AnthropicJsonError("A IA não devolveu um JSON válido.");
}

export async function resolveAnthropicKey(settingsKey?: string | null): Promise<string> {
  const key = (settingsKey || Deno.env.get("ANTHROPIC_API_KEY") || "").trim();
  if (!key) {
    throw new AnthropicJsonError("Chave da Anthropic não configurada. Cadastre em Prospecção → Configurações.");
  }
  return key;
}

export async function callAnthropicJson(params: {
  system: string;
  user: string;
  maxTokens?: number;
  apiKey?: string | null;
  timeoutMs?: number;
}): Promise<unknown> {
  const key = await resolveAnthropicKey(params.apiKey);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: params.maxTokens ?? 1200,
        system: params.system,
        messages: [{ role: "user", content: params.user }],
      }),
    });
    if (!res.ok) {
      const detail = await res.text();
      throw new AnthropicJsonError(detail.slice(0, 240) || "Falha ao chamar a IA.");
    }
    const data = await res.json();
    const text = String(data.content?.[0]?.text ?? "");
    return JSON.parse(extractJsonBlock(text));
  } catch (err) {
    if (err instanceof AnthropicJsonError) throw err;
    if ((err as { name?: string })?.name === "AbortError") {
      throw new AnthropicJsonError("A IA demorou demais. Tente de novo.");
    }
    throw new AnthropicJsonError(err instanceof Error ? err.message : "Falha ao ler a resposta da IA.");
  } finally {
    clearTimeout(timer);
  }
}

export async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
