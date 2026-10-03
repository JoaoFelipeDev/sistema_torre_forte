import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { callAnthropicJson } from "../_shared/anthropic-json.ts";
import { json, requireAuthedUser } from "../_shared/require-user.ts";

interface EmpenhoItem {
  description: string;
  quantity: number;
  unit_price: number;
}

interface EmpenhoResult {
  year: string;
  type: string;
  number: string;
  ug_emitente: string;
  favorecido: string;
  processo: string;
  licitacao: string;
  issue_date: string;
  ptres: string;
  fonte: string;
  natureza: string;
  ugr: string;
  plano_interno: string;
  delivery_location: string;
  complementary_info: string;
  declared_total: number;
  items: EmpenhoItem[];
}

function emptyResult(): EmpenhoResult {
  return {
    year: String(new Date().getFullYear()),
    type: "NE",
    number: "",
    ug_emitente: "",
    favorecido: "",
    processo: "",
    licitacao: "",
    issue_date: "",
    ptres: "",
    fonte: "",
    natureza: "",
    ugr: "",
    plano_interno: "",
    delivery_location: "",
    complementary_info: "",
    declared_total: 0,
    items: [],
  };
}

function brDate(raw: string): string {
  const m = raw.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) return raw.trim();
  return "";
}

function num(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const text = String(value ?? "").replace(/\./g, "").replace(",", ".");
  const n = Number(text);
  return Number.isFinite(n) ? n : 0;
}

function sanitize(raw: unknown): EmpenhoResult {
  const data = { ...emptyResult(), ...(raw as Record<string, unknown>) };
  const items = Array.isArray((raw as { items?: unknown[] })?.items)
    ? (raw as { items: Record<string, unknown>[] }).items
    : [];
  return {
    ...data,
    year: String(data.year || new Date().getFullYear()),
    type: String(data.type || "NE").toUpperCase(),
    number: String(data.number || "").replace(/\s/g, "").toUpperCase(),
    ug_emitente: String(data.ug_emitente || ""),
    favorecido: String(data.favorecido || ""),
    processo: String(data.processo || ""),
    licitacao: String(data.licitacao || ""),
    issue_date: brDate(String(data.issue_date || "")),
    ptres: String(data.ptres || ""),
    fonte: String(data.fonte || ""),
    natureza: String(data.natureza || ""),
    ugr: String(data.ugr || ""),
    plano_interno: String(data.plano_interno || ""),
    delivery_location: String(data.delivery_location || ""),
    complementary_info: String(data.complementary_info || ""),
    declared_total: num(data.declared_total),
    items: items.slice(0, 80).map((item) => ({
      description: String(item.description ?? "").replace(/\s+/g, " ").trim().slice(0, 240),
      quantity: num(item.quantity) || 1,
      unit_price: num(item.unit_price),
    })).filter((item) => item.description),
  };
}

function truncateNeText(text: string): string {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const header = lines.slice(0, 40);
  const items = lines.filter((line) => /item compra|quantidade|valor unit|valor total|global|total da lista/i.test(line));
  const merged = [...header, "---", ...items].join("\n");
  return merged.slice(0, 12_000);
}

Deno.serve(async (req) => {
  const auth = await requireAuthedUser(req);
  if (auth instanceof Response) return auth;
  if (auth.role !== "gestor") return json({ error: "Apenas gestor." }, 403);

  const body = await req.json().catch(() => ({})) as { text?: string; file_name?: string };
  const text = String(body.text ?? "").trim();
  if (!text) return json({ error: "PDF sem texto selecionável. Use um PDF da NE com texto, não só imagem." }, 400);

  const { data: settings } = await auth.admin.from("prospeccao_settings").select("anthropic_api_key").limit(1).maybeSingle();
  const parsed = sanitize(await callAnthropicJson({
    apiKey: settings?.anthropic_api_key,
    maxTokens: 1800,
    system: `Você lê Notas de Empenho brasileiras (Siafi/ComprasNet) e devolve JSON.
Formato:
{"year":"2026","type":"NE","number":"2026NE000271","ug_emitente":"","favorecido":"","processo":"","licitacao":"","issue_date":"YYYY-MM-DD","ptres":"","fonte":"","natureza":"","ugr":"","plano_interno":"","delivery_location":"","complementary_info":"","declared_total":0,"items":[{"description":"","quantity":1,"unit_price":0}]}
declared_total é o valor global da NE. Itens sem preço ficam unit_price 0. Não invente valores.`,
    user: `Arquivo: ${body.file_name ?? "ne.pdf"}\n\n${truncateNeText(text)}`,
  }));

  return json({ ok: true, parsed });
});
