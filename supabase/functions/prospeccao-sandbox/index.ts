import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { renderProspeccaoEmail } from "../_shared/prospeccao-email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const DEFAULT_EMAIL_SUBJECT = "Torre Forte — rede credenciada de manutenção";
const DEFAULT_EMAIL_BODY = `Olá {nome},

Sou da Torre Forte, uma rede que conecta oficinas e prestadores a contratos de manutenção de frota e embarcações.

Entrar na rede significa receber demandas de clientes já contratados, com cotação e pagamento organizados. A avaliação de cadastro fica com o nosso gestor.

Se fizer sentido para {fantasia} em {cidade}, responda este e-mail que eu te oriento nos próximos passos.

Abraço,
Equipe Torre Forte`;
const DEFAULT_WHATSAPP_BODY = `Olá {nome}, tudo bem? Aqui é da Torre Forte.

Conectamos oficinas a contratos de manutenção de frota e embarcações — cotação e pagamento organizados.

Faz sentido conversar sobre {fantasia} entrar na rede?`;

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

function classifyReply(text: string, sandbox: boolean): "recusou" | "pronto_cadastro" | "interessado" | "em_conversa" {
  const t = text.toLowerCase();
  if (/(não tenho interesse|nao tenho interesse|parar|stop|remover|não quero|nao quero)/.test(t)) return "recusou";
  if (/\d{14}/.test(t.replace(/\D/g, "")) || /\bcnpj\b/.test(t)) {
    if (sandbox || /(quero|pode cadastrar|vamos|aceito|tenho interesse)/.test(t)) return "pronto_cadastro";
  }
  if (/(tenho interesse|pode ser|vamos|quero participar|quero entrar)/.test(t)) return "interessado";
  return "em_conversa";
}

async function generateReply(
  systemPrompt: string,
  history: { role: string; content: string }[],
  settingsKey?: string | null,
) {
  const anthropicKey = settingsKey || Deno.env.get("ANTHROPIC_API_KEY");
  if (!anthropicKey) return null;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": anthropicKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 400,
      system: `${systemPrompt}

Você está em um teste de sandbox da Torre Forte. Trate o interlocutor como um credenciado prospectado real. Se ele demonstrar interesse, peça CNPJ, especialidade e contato para o cadastro.`,
      messages: history.filter((m) => m.role === "user" || m.role === "assistant"),
    }),
  });
  if (!res.ok) throw new Error(await res.text());
  const data = await res.json();
  return data.content?.[0]?.text as string;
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

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(supabaseUrl, serviceKey);
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Não autenticado." }, 401);

  const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: "Não autenticado." }, 401);
  const { data: profile } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "gestor") return json({ error: "Apenas gestor." }, 403);

  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const action = String(body.action ?? "start");
  const { data: settings } = await admin.from("prospeccao_settings").select("*").limit(1).maybeSingle();
  if (!settings) return json({ error: "Configure a prospecção." }, 400);

  if (action === "start") {
    const channels = Array.isArray(body.channels) ? body.channels.map(String) : [];
    const useWhatsapp = channels.includes("whatsapp");
    const useEmail = channels.includes("email");
    const email = String(body.email ?? "").trim().toLowerCase() || null;
    const phoneRaw = String(body.mobile ?? body.phone ?? "").trim();
    const mobile = digits(phoneRaw) || null;
    const fantasia = String(body.fantasia ?? "").trim() || "Oficina Sandbox";
    const city = String(body.city ?? "").trim() || "São Paulo";
    const state = String(body.state ?? "").trim() || "SP";

    if (!useWhatsapp && !useEmail) return json({ error: "Escolha e-mail e/ou WhatsApp." }, 400);
    if (useEmail && !email) return json({ error: "Informe o e-mail que vai receber o teste." }, 400);
    if (useWhatsapp && !mobile) return json({ error: "Informe o WhatsApp que vai receber o teste." }, 400);
    if (useEmail && !settings.resend_api_key && !Deno.env.get("RESEND_API_KEY")) {
      return json({ error: "Chave Resend ausente nas configurações." }, 400);
    }
    if (useWhatsapp && (!settings.zapi_instance_id || !settings.zapi_token)) {
      return json({ error: "Z-API não configurada." }, 400);
    }

    const { data: lead, error: leadErr } = await admin.from("prospeccao_leads").insert({
      fantasia,
      city,
      state,
      country: "BR",
      email: useEmail ? email : null,
      mobile: useWhatsapp ? mobile : null,
      source: "sandbox",
      is_sandbox: true,
      status: "novo",
      ai_enabled: true,
      notes: "Lead de sandbox — não entra em campanha real nem na fila de aprovação.",
    }).select("*").single();
    if (leadErr || !lead) return json({ error: leadErr?.message ?? "Não foi possível criar o lead de teste." }, 400);

    const sent: string[] = [];
    const errors: string[] = [];
    const persona = { fantasia, city };

    if (useEmail) {
      const text = personalize(DEFAULT_EMAIL_BODY, persona);
      try {
        await sendEmail(
          settings.email_from,
          email!,
          DEFAULT_EMAIL_SUBJECT,
          text,
          settings.email_reply_to,
          settings.resend_api_key,
        );
        await admin.from("prospeccao_messages").insert({
          lead_id: lead.id,
          channel: "email",
          direction: "outbound",
          body: text,
          generated_by: "sistema",
        });
        sent.push("email");
      } catch (err) {
        errors.push(`E-mail: ${err instanceof Error ? err.message : "falha"}`);
      }
    }

    if (useWhatsapp) {
      const text = personalize(DEFAULT_WHATSAPP_BODY, persona);
      try {
        await sendWhatsApp(
          settings.zapi_instance_id,
          settings.zapi_token,
          settings.zapi_client_token,
          waPhone(mobile),
          text,
        );
        await admin.from("prospeccao_messages").insert({
          lead_id: lead.id,
          channel: "whatsapp",
          direction: "outbound",
          body: text,
          generated_by: "sistema",
        });
        sent.push("whatsapp");
      } catch (err) {
        errors.push(`WhatsApp: ${err instanceof Error ? err.message : "falha"}`);
      }
    }

    if (sent.length === 0) {
      await admin.from("prospeccao_leads").delete().eq("id", lead.id);
      return json({ error: errors.join(" ") || "Nenhum canal enviou." }, 400);
    }

    await admin.from("prospeccao_leads").update({
      status: "contatado",
      last_contacted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq("id", lead.id);

    return json({ ok: true, lead_id: lead.id, sent, errors });
  }

  const leadId = String(body.lead_id ?? "");
  if (!leadId) return json({ error: "lead_id obrigatório" }, 400);
  const { data: lead } = await admin.from("prospeccao_leads").select("*").eq("id", leadId).eq("is_sandbox", true).maybeSingle();
  if (!lead) return json({ error: "Lead de sandbox não encontrado." }, 404);

  if (action === "stop") {
    await admin.from("prospeccao_leads").update({
      ai_enabled: false,
      status: "invalido",
      updated_at: new Date().toISOString(),
      notes: "Sandbox encerrado. Contato anulado para não interceptar o webhook real.",
      email: null,
      mobile: null,
      phone: null,
    }).eq("id", lead.id);
    return json({ ok: true });
  }

  if (action !== "reply") return json({ error: "Ação inválida." }, 400);

  const inboundBody = String(body.body ?? "").trim();
  const channel = body.channel === "email" ? "email" : "whatsapp";
  if (!inboundBody) return json({ error: "Mensagem vazia." }, 400);

  await admin.from("prospeccao_messages").insert({
    lead_id: lead.id,
    channel,
    direction: "inbound",
    body: inboundBody,
    generated_by: "sistema",
  });

  const nextStatus = classifyReply(inboundBody, true);
  await admin.from("prospeccao_leads").update({
    status: nextStatus,
    updated_at: new Date().toISOString(),
  }).eq("id", lead.id);

  let reply: string | null = null;
  if (lead.ai_enabled && nextStatus !== "recusou") {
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
      reply = await generateReply(settings.ai_prompt, history, settings.anthropic_api_key) ?? null;
    } catch (err) {
      return json({
        ok: true,
        status: nextStatus,
        error: `IA falhou: ${err instanceof Error ? err.message : "erro"}`,
      });
    }
    if (reply) {
      await admin.from("prospeccao_messages").insert({
        lead_id: lead.id,
        channel,
        direction: "outbound",
        body: reply,
        generated_by: "ia",
      });
      try {
        if (channel === "email" && lead.email) {
          await sendEmail(
            settings.email_from,
            lead.email,
            "Re: Torre Forte — rede credenciada",
            reply,
            settings.email_reply_to,
            settings.resend_api_key,
            "reply",
          );
        }
        if (channel === "whatsapp") {
          const phone = waPhone(lead.mobile || lead.phone);
          if (phone && settings.zapi_instance_id && settings.zapi_token) {
            await sendWhatsApp(settings.zapi_instance_id, settings.zapi_token, settings.zapi_client_token, phone, reply);
          }
        }
      } catch (err) {
        return json({
          ok: true,
          status: nextStatus,
          reply,
          warning: err instanceof Error ? err.message : "Resposta gerada, envio pelo canal falhou.",
        });
      }
    } else if (lead.ai_enabled && nextStatus !== "recusou") {
      return json({
        ok: true,
        status: nextStatus,
        warning: "IA não respondeu. Confira a chave Anthropic em Configurações.",
      });
    }
  }

  return json({ ok: true, status: nextStatus, reply });
});
