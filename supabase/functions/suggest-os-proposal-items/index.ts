import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { callAnthropicJson, sha256Hex } from "../_shared/anthropic-json.ts";
import { json, requireAuthedUser } from "../_shared/require-user.ts";

const ITEM_TYPES = new Set(["peca", "servico", "mao_de_obra"]);
const ORIGINS = new Set(["original", "genuino"]);

interface SuggestionItem {
  item_type: "peca" | "servico" | "mao_de_obra";
  description: string;
  quantity: number;
  unit_price: number;
  brand: string | null;
  origin: "original" | "genuino" | null;
  confidence: number;
}

interface SuggestionPayload {
  items: SuggestionItem[];
  notes_suggestion: string | null;
}

function osSource(os: { title?: string | null; description?: string | null; diagnosis?: string | null; asset_type?: string | null }) {
  return [os.title ?? "", os.description ?? "", os.diagnosis ?? "", os.asset_type ?? ""]
    .map((part) => part.trim())
    .join("|");
}

function sanitizePayload(raw: unknown): SuggestionPayload {
  const data = (raw ?? {}) as Record<string, unknown>;
  const items = Array.isArray(data.items) ? data.items : [];
  const cleaned: SuggestionItem[] = [];
  for (const row of items.slice(0, 20)) {
    const item = row as Record<string, unknown>;
    const itemType = String(item.item_type ?? "");
    const description = String(item.description ?? "").replace(/\s+/g, " ").trim();
    if (!ITEM_TYPES.has(itemType) || !description) continue;
    const quantity = Number(item.quantity);
    cleaned.push({
      item_type: itemType as SuggestionItem["item_type"],
      description: description.slice(0, 180),
      quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
      unit_price: 0,
      brand: item.brand ? String(item.brand).trim().slice(0, 80) : null,
      origin: ORIGINS.has(String(item.origin ?? "")) ? String(item.origin) as "original" | "genuino" : null,
      confidence: Math.max(0, Math.min(1, Number(item.confidence) || 0.5)),
    });
  }
  const notes = String(data.notes_suggestion ?? "").trim();
  return { items: cleaned, notes_suggestion: notes ? notes.slice(0, 500) : null };
}

Deno.serve(async (req) => {
  const auth = await requireAuthedUser(req);
  if (auth instanceof Response) return auth;

  const body = await req.json().catch(() => ({})) as { service_order_id?: string; force?: boolean };
  const osId = String(body.service_order_id ?? "").trim();
  if (!osId) return json({ error: "Informe a OS." }, 400);

  const { data: os, error } = await auth.admin
    .from("service_orders")
    .select("id, title, description, diagnosis, asset_type, credenciado_id, proposal_suggestions, proposal_suggestions_hash")
    .eq("id", osId)
    .maybeSingle();
  if (error || !os) return json({ error: "OS não encontrada." }, 404);

  if (auth.role !== "gestor") {
    if (auth.role !== "credenciado" || !auth.credenciadoId) {
      return json({ error: "Sem permissão." }, 403);
    }
    const assigned = os.credenciado_id === auth.credenciadoId;
    const { data: invite } = assigned
      ? { data: true }
      : await auth.admin
        .from("service_order_invites")
        .select("id")
        .eq("service_order_id", osId)
        .eq("credenciado_id", auth.credenciadoId)
        .maybeSingle();
    if (!assigned && !invite) return json({ error: "Sem permissão para esta OS." }, 403);
  }

  const hash = await sha256Hex(osSource(os));
  if (!body.force && os.proposal_suggestions_hash === hash && os.proposal_suggestions) {
    return json({ ok: true, cached: true, suggestions: os.proposal_suggestions });
  }

  const { data: settings } = await auth.admin.from("prospeccao_settings").select("anthropic_api_key").limit(1).maybeSingle();
  const suggestions = sanitizePayload(await callAnthropicJson({
    apiKey: settings?.anthropic_api_key,
    maxTokens: 900,
    system: `Você extrai itens de uma ordem de serviço de manutenção para pré-preencher uma proposta.
Responda APENAS um JSON:
{"items":[{"item_type":"peca|servico|mao_de_obra","description":"texto curto","quantity":1,"unit_price":0,"brand":null,"origin":null,"confidence":0.8}],"notes_suggestion":null}
Regras: unit_price sempre 0; quantity 1 salvo se o texto for explícito; brand/origin só se citados (origin = original|genuino); máximo 20 itens; sem SKU; sem garantia.
Se o texto listar só peças, pode incluir 1 serviço "Substituição / instalação" com confidence baixa.`,
    user: `Tipo de ativo: ${os.asset_type ?? "—"}\nTítulo: ${os.title ?? ""}\nDescrição: ${os.description ?? ""}\nDiagnóstico: ${os.diagnosis ?? ""}`,
  }));

  await auth.admin.from("service_orders").update({
    proposal_suggestions: suggestions,
    proposal_suggestions_hash: hash,
    proposal_suggestions_at: new Date().toISOString(),
    proposal_suggestions_source: "anthropic",
    updated_at: new Date().toISOString(),
  }).eq("id", osId);

  return json({ ok: true, cached: false, suggestions });
});
