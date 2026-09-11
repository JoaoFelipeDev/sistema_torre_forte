import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey, Client-Token",
};

function digits(value?: string | null) {
  return (value ?? "").replace(/\D/g, "");
}

function extractInbound(payload: Record<string, unknown>) {
  const fromMe = Boolean(payload.fromMe ?? payload.isGroup);
  const phone = digits(String(payload.phone ?? payload.from ?? payload.connectedPhone ?? ""));
  const textObj = payload.text as { message?: string } | undefined;
  const body = String(
    payload.body
    ?? textObj?.message
    ?? payload.message
    ?? (payload.data as { message?: string } | undefined)?.message
    ?? "",
  ).trim();
  const type = String(payload.type ?? payload.event ?? "");
  return { fromMe, phone, body, type };
}

function classifyReply(text: string, sandbox = false): "recusou" | "pronto_cadastro" | "interessado" | "em_conversa" {
  const t = text.toLowerCase();
  const digitsOnly = t.replace(/\D/g, "");
  if (/(não tenho interesse|nao tenho interesse|parar|stop|remover|não quero|nao quero)/.test(t)) return "recusou";
  if (sandbox && (digitsOnly.length >= 14 || /\bcnpj\b/.test(t))) return "pronto_cadastro";
  if ((/\d{14}/.test(digitsOnly) || /\bcnpj\b/.test(t)) && /(quero|pode cadastrar|vamos|aceito|tenho interesse)/.test(t)) return "pronto_cadastro";
  if (/(tenho interesse|pode ser|vamos|quero participar|quero entrar)/.test(t)) return "interessado";
  return "em_conversa";
}

function phoneMatches(row: { mobile?: string | null; phone?: string | null }, inboundPhone: string, tail: string) {
  const mobile = digits(row.mobile);
  const phone = digits(row.phone);
  return Boolean(
    (mobile && (mobile.endsWith(tail) || inboundPhone.endsWith(mobile)))
    || (phone && (phone.endsWith(tail) || inboundPhone.endsWith(phone))),
  );
}

function pickLeadByPhone<T extends { is_sandbox?: boolean; ai_enabled?: boolean; status?: string; updated_at?: string; mobile?: string | null; phone?: string | null }>(
  rows: T[] | null | undefined,
  inboundPhone: string,
) {
  const tail = inboundPhone.slice(-11);
  const matched = (rows ?? []).filter((row) => phoneMatches(row, inboundPhone, tail));
  if (matched.length === 0) return null;
  const sandbox = matched.filter((row) => row.is_sandbox && row.ai_enabled && row.status !== "invalido" && row.status !== "credenciado");
  const pool = sandbox.length ? sandbox : matched.filter((row) => !row.is_sandbox);
  const chosen = (pool.length ? pool : matched).sort((a, b) => String(b.updated_at ?? "").localeCompare(String(a.updated_at ?? "")));
  return chosen[0] ?? null;
}

async function generateReply(
  systemPrompt: string,
  history: { role: string; content: string }[],
  settingsKey?: string | null,
) {
  const anthropicKey = settingsKey || Deno.env.get("ANTHROPIC_API_KEY");
  const key = anthropicKey || Deno.env.get("OPENAI_API_KEY");
  if (!key) return null;
  if (anthropicKey) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 400,
        system: systemPrompt,
        messages: history.filter((m) => m.role === "user" || m.role === "assistant"),
      }),
    });
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json();
    return data.content?.[0]?.text as string;
  }
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages: [{ role: "system", content: systemPrompt }, ...history],
    }),
  });
  if (!res.ok) throw new Error(await res.text());
  const data = await res.json();
  return data.choices?.[0]?.message?.content as string;
}

async function sendWhatsApp(instanceId: string, token: string, clientToken: string | null, phone: string, message: string) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (clientToken) headers["Client-Token"] = clientToken;
  await fetch(`https://api.z-api.io/instances/${instanceId}/token/${token}/send-text`, {
    method: "POST",
    headers,
    body: JSON.stringify({ phone, message }),
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: corsHeaders });
  }

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const payload = await req.json().catch(() => ({})) as Record<string, unknown>;

  const emailFrom = String(
    payload.from
    ?? (payload.data as { from?: string } | undefined)?.from
    ?? "",
  ).match(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/)?.[0];
  const emailBody = String(
    payload.text
    ?? (payload.data as { text?: string } | undefined)?.text
    ?? payload.html
    ?? "",
  ).replace(/<[^>]+>/g, " ").trim();
  if (emailFrom && emailBody && !payload.phone && !payload.fromMe) {
    const { data: sandboxEmail } = await admin
      .from("prospeccao_leads")
      .select("*")
      .eq("is_sandbox", true)
      .eq("ai_enabled", true)
      .ilike("email", emailFrom)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { data: emailLead } = sandboxEmail
      ? { data: sandboxEmail }
      : await admin.from("prospeccao_leads").select("*").ilike("email", emailFrom).maybeSingle();
    if (!emailLead) {
      return new Response(JSON.stringify({ unmatched: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    await admin.from("prospeccao_messages").insert({
      lead_id: emailLead.id,
      channel: "email",
      direction: "inbound",
      body: emailBody,
      generated_by: "sistema",
    });
    const nextStatus = classifyReply(emailBody, Boolean(emailLead.is_sandbox));
    await admin.from("prospeccao_leads").update({
      status: nextStatus === "em_conversa" && emailLead.status === "novo" ? "em_conversa" : nextStatus,
      updated_at: new Date().toISOString(),
    }).eq("id", emailLead.id);
    return new Response(JSON.stringify({ ok: true, lead_id: emailLead.id, status: nextStatus, channel: "email" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const inbound = extractInbound(payload);
  if (inbound.fromMe || !inbound.phone || !inbound.body) {
    return new Response(JSON.stringify({ ignored: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  const phoneTail = inbound.phone.slice(-11);
  const { data: sandboxLeads } = await admin
    .from("prospeccao_leads")
    .select("*")
    .eq("is_sandbox", true)
    .or(`mobile.ilike.%${phoneTail},phone.ilike.%${phoneTail}`);
  let lead = pickLeadByPhone(sandboxLeads, inbound.phone);
  if (!lead) {
    const { data: leads } = await admin
      .from("prospeccao_leads")
      .select("*")
      .or(`mobile.ilike.%${phoneTail},phone.ilike.%${phoneTail}`);
    lead = pickLeadByPhone(leads, inbound.phone);
  }
  if (!lead) {
    return new Response(JSON.stringify({ unmatched: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  await admin.from("prospeccao_messages").insert({
    lead_id: lead.id,
    channel: "whatsapp",
    direction: "inbound",
    body: inbound.body,
    generated_by: "sistema",
  });

  const nextStatus = classifyReply(inbound.body, Boolean(lead.is_sandbox));
  await admin.from("prospeccao_leads").update({
    status: nextStatus === "em_conversa" && lead.status === "novo" ? "em_conversa" : nextStatus,
    updated_at: new Date().toISOString(),
  }).eq("id", lead.id);

  await admin.from("prospeccao_campaign_targets").update({ status: "replied" })
    .eq("lead_id", lead.id)
    .in("status", ["sent", "sending"]);

  const { data: settings } = await admin.from("prospeccao_settings").select("*").limit(1).maybeSingle();
  if (lead.ai_enabled && nextStatus !== "recusou" && settings) {
    const { data: historyRows } = await admin
      .from("prospeccao_messages")
      .select("direction, body")
      .eq("lead_id", lead.id)
      .order("created_at", { ascending: true })
      .limit(20);
    const history = (historyRows ?? []).map((row) => ({
      role: row.direction === "inbound" ? "user" : "assistant",
      content: row.body,
    }));
    try {
      const reply = await generateReply(settings.ai_prompt, history, settings.anthropic_api_key);
      if (reply) {
        await admin.from("prospeccao_messages").insert({
          lead_id: lead.id,
          channel: "whatsapp",
          direction: "outbound",
          body: reply,
          generated_by: "ia",
        });
        if (settings.zapi_instance_id && settings.zapi_token) {
          await sendWhatsApp(settings.zapi_instance_id, settings.zapi_token, settings.zapi_client_token, inbound.phone, reply);
        }
      }
    } catch (err) {
      console.error("IA reply failed", err);
    }
  }

  return new Response(JSON.stringify({ ok: true, lead_id: lead.id, status: nextStatus }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
