import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

import { renderProspeccaoEmail } from "../_shared/prospeccao-email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

function digits(value?: string | null) {
  return (value ?? "").replace(/\D/g, "");
}

function greeting(raw?: string | null) {
  const cleaned = (raw ?? "").replace(/\s+/g, " ").replace(/^[\s\-–]+/, "").trim();
  if (!cleaned) return "tudo bem";
  const first = cleaned.split(/[\s\-/|]+/)[0] ?? cleaned;
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
}

function personalize(template: string, lead: { fantasia?: string | null; city?: string | null }) {
  return template
    .replaceAll("{nome}", greeting(lead.fantasia))
    .replaceAll("{fantasia}", lead.fantasia?.trim() || "sua empresa")
    .replaceAll("{cidade}", lead.city?.trim() || "sua cidade");
}

function waPhone(raw?: string | null) {
  const d = digits(raw);
  if (!d) return "";
  return d.startsWith("55") ? d : `55${d}`;
}

async function sendEmail(
  from: string,
  to: string,
  subject: string,
  body: string,
  replyTo?: string | null,
  apiKey?: string | null,
  kind: "outreach" | "reply" = "outreach",
) {
  const key = apiKey || Deno.env.get("RESEND_API_KEY");
  if (!key) throw new Error("RESEND_API_KEY não configurada");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      text: body,
      html: renderProspeccaoEmail(body, kind),
      reply_to: replyTo || undefined,
    }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}

async function sendWhatsApp(
  instanceId: string,
  token: string,
  clientToken: string | null,
  phone: string,
  message: string,
) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (clientToken) headers["Client-Token"] = clientToken;
  const check = await fetch(
    `https://api.z-api.io/instances/${instanceId}/token/${token}/phone-exists/${phone}`,
    { headers },
  );
  if (check.ok) {
    const info = await check.json();
    const exists = Array.isArray(info) ? info[0]?.exists ?? info[0]?.value : info.exists ?? info.value;
    if (exists === false) throw new Error("Número sem WhatsApp");
  }
  const res = await fetch(`https://api.z-api.io/instances/${instanceId}/token/${token}/send-text`, {
    method: "POST",
    headers,
    body: JSON.stringify({ phone, message }),
  });
  if (!res.ok) throw new Error(`Z-API ${res.status}: ${await res.text()}`);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader = req.headers.get("Authorization");
  const admin = createClient(supabaseUrl, serviceKey);

  if (authHeader) {
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (user) {
      const { data: profile } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
      if (profile?.role !== "gestor") {
        return new Response(JSON.stringify({ error: "Apenas gestor." }), { status: 403, headers: corsHeaders });
      }
    }
  }

  const body = await req.json().catch(() => ({}));
  const { data: settings } = await admin.from("prospeccao_settings").select("*").limit(1).maybeSingle();
  if (!settings) {
    return new Response(JSON.stringify({ error: "Configure a prospecção." }), { status: 400, headers: corsHeaders });
  }

  if (body.lead_id && body.body) {
    const { data: lead } = await admin.from("prospeccao_leads").select("*").eq("id", body.lead_id).maybeSingle();
    if (!lead) return new Response(JSON.stringify({ error: "Lead não encontrado" }), { status: 404, headers: corsHeaders });
    const channel = body.channel === "whatsapp" ? "whatsapp" : "email";
    try {
      if (channel === "email") {
        if (!lead.email) throw new Error("Lead sem e-mail");
        await sendEmail(
          settings.email_from,
          lead.email,
          body.subject || "Torre Forte",
          body.body,
          settings.email_reply_to,
          settings.resend_api_key,
          body.kind === "reply" ? "reply" : "outreach",
        );
      } else {
        const phone = waPhone(lead.mobile || lead.phone);
        if (!phone) throw new Error("Lead sem telefone");
        if (!settings.zapi_instance_id || !settings.zapi_token) throw new Error("Z-API não configurada");
        await sendWhatsApp(settings.zapi_instance_id, settings.zapi_token, settings.zapi_client_token, phone, body.body);
      }
      await admin.from("prospeccao_leads").update({
        last_contacted_at: new Date().toISOString(),
        status: lead.status === "novo" ? "contatado" : lead.status,
        updated_at: new Date().toISOString(),
      }).eq("id", lead.id);
      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    } catch (err) {
      return new Response(JSON.stringify({ error: err instanceof Error ? err.message : "Falha no envio" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  }

  const campaignId = body.campaign_id as string | undefined;
  if (!campaignId) {
    return new Response(JSON.stringify({ error: "campaign_id obrigatório" }), { status: 400, headers: corsHeaders });
  }

  const { data: campaign } = await admin.from("prospeccao_campaigns").select("*").eq("id", campaignId).maybeSingle();
  if (!campaign) return new Response(JSON.stringify({ error: "Campanha não encontrada" }), { status: 404, headers: corsHeaders });

  if (campaign.status !== "running") {
    await admin.from("prospeccao_campaigns").update({ status: "running", started_at: new Date().toISOString() }).eq("id", campaignId);
  }

  const now = new Date();
  const weekday = now.getDay() === 0 ? 7 : now.getDay();
  const weekdays = (campaign.weekdays ?? [1, 2, 3, 4, 5]) as number[];
  const current = now.toTimeString().slice(0, 8);
  const hourStart = String(campaign.hour_start ?? "09:00:00").slice(0, 8);
  const hourEnd = String(campaign.hour_end ?? "18:00:00").slice(0, 8);
  if (!weekdays.includes(weekday) || current < hourStart || current > hourEnd) {
    return new Response(JSON.stringify({ sent: 0, failed: 0, reason: "fora_janela" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const { count: sentToday } = await admin
    .from("prospeccao_campaign_targets")
    .select("*", { count: "exact", head: true })
    .eq("campaign_id", campaignId)
    .eq("status", "sent")
    .gte("sent_at", start.toISOString());

  const dailyCap = Math.min(campaign.daily_limit ?? 80, campaign.channel === "whatsapp" ? settings.daily_whatsapp_limit : settings.daily_email_limit);
  if ((sentToday ?? 0) >= dailyCap) {
    return new Response(JSON.stringify({ sent: 0, failed: 0, reason: "limite_diario" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const remaining = dailyCap - (sentToday ?? 0);
  const limit = Math.min(Number(body.limit) || 5, remaining, 20);
  const { data: targets, error: claimErr } = await admin.rpc("claim_prospeccao_targets", {
    p_campaign_id: campaignId,
    p_limit: limit,
  });
  if (claimErr) {
    return new Response(JSON.stringify({ error: claimErr.message }), { status: 400, headers: corsHeaders });
  }

  let sent = 0;
  let failed = 0;
  for (const target of targets ?? []) {
    const { data: lead } = await admin.from("prospeccao_leads").select("*").eq("id", target.lead_id).maybeSingle();
    if (!lead) {
      await admin.from("prospeccao_campaign_targets").update({ status: "skipped", error_message: "Lead ausente" }).eq("id", target.id);
      continue;
    }
    if (lead.is_sandbox) {
      await admin.from("prospeccao_campaign_targets").update({ status: "skipped", error_message: "Lead sandbox" }).eq("id", target.id);
      continue;
    }
    const text = personalize(campaign.body, lead);
    try {
      if (campaign.channel === "email") {
        if (!lead.email) throw new Error("Sem e-mail");
        await sendEmail(settings.email_from, lead.email, campaign.subject || "Torre Forte", text, settings.email_reply_to, settings.resend_api_key);
      } else {
        const phone = waPhone(lead.mobile || lead.phone);
        if (!phone) throw new Error("Sem telefone");
        if (!settings.zapi_instance_id || !settings.zapi_token) throw new Error("Z-API não configurada");
        await sendWhatsApp(settings.zapi_instance_id, settings.zapi_token, settings.zapi_client_token, phone, text);
      }
      await admin.from("prospeccao_campaign_targets").update({
        status: "sent",
        sent_at: new Date().toISOString(),
        error_message: null,
      }).eq("id", target.id);
      await admin.from("prospeccao_messages").insert({
        lead_id: lead.id,
        campaign_id: campaignId,
        channel: campaign.channel,
        direction: "outbound",
        body: text,
        generated_by: "sistema",
      });
      await admin.from("prospeccao_leads").update({
        status: lead.status === "novo" ? "contatado" : lead.status,
        last_contacted_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }).eq("id", lead.id);
      sent += 1;
    } catch (err) {
      failed += 1;
      const message = err instanceof Error ? err.message : "Falha";
      const skipped = /sem e-mail|sem telefone|sem WhatsApp/i.test(message);
      await admin.from("prospeccao_campaign_targets").update({
        status: skipped ? "skipped" : "failed",
        error_message: message,
      }).eq("id", target.id);
    }
  }

  const { count: pending } = await admin
    .from("prospeccao_campaign_targets")
    .select("*", { count: "exact", head: true })
    .eq("campaign_id", campaignId)
    .eq("status", "pending");
  if ((pending ?? 0) === 0) {
    await admin.from("prospeccao_campaigns").update({
      status: "completed",
      completed_at: new Date().toISOString(),
    }).eq("id", campaignId);
  }

  return new Response(JSON.stringify({ sent, failed, pending: pending ?? 0 }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
