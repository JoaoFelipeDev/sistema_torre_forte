/**
 * Edge Function: create-user
 *
 * Permite ao gestor criar usuários com e-mail confirmado.
 * Deploy: supabase functions deploy create-user
 */

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface CreateUserBody {
  email: string;
  password: string;
  full_name: string;
  role: "gestor" | "cliente" | "credenciado";
  client_id?: string | null;
  credenciado_id?: string | null;
  active?: boolean;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader = req.headers.get("Authorization");

  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Não autenticado." }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: { user: caller }, error: authError } = await userClient.auth.getUser();
  if (authError || !caller) {
    return new Response(JSON.stringify({ error: "Sessão inválida." }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const adminClient = createClient(supabaseUrl, serviceKey);

  const { data: callerProfile } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", caller.id)
    .maybeSingle();

  if (callerProfile?.role !== "gestor") {
    return new Response(JSON.stringify({ error: "Apenas gestores podem criar usuários." }), {
      status: 403,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let body: CreateUserBody;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Corpo da requisição inválido." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const { email, password, full_name, role, client_id, credenciado_id, active = true } = body;

  if (!email?.trim() || !password || password.length < 6) {
    return new Response(JSON.stringify({ error: "E-mail e senha (mín. 6 caracteres) são obrigatórios." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (!full_name?.trim()) {
    return new Response(JSON.stringify({ error: "Nome completo é obrigatório." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (role === "cliente" && !client_id) {
    return new Response(JSON.stringify({ error: "Selecione o cliente vinculado." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (role === "credenciado" && !credenciado_id) {
    return new Response(JSON.stringify({ error: "Selecione o credenciado vinculado." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const createRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${serviceKey}`,
      apikey: serviceKey,
    },
    body: JSON.stringify({
      email: email.trim(),
      password,
      email_confirm: true,
      user_metadata: { full_name: full_name.trim(), role },
    }),
  });

  const createData = await createRes.json();

  if (!createRes.ok) {
    const msg = createData?.msg ?? createData?.message ?? createData?.error_description ?? "Erro ao criar usuário.";
    return new Response(JSON.stringify({ error: msg }), {
      status: createRes.status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const newUserId = createData.id ?? createData.user?.id;
  if (!newUserId) {
    return new Response(JSON.stringify({ error: "Usuário criado mas ID não retornado." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const { error: profileError } = await adminClient
    .from("profiles")
    .update({
      role,
      full_name: full_name.trim(),
      email: email.trim(),
      client_id: role === "cliente" ? client_id : null,
      credenciado_id: role === "credenciado" ? credenciado_id : null,
      active,
      updated_at: new Date().toISOString(),
    })
    .eq("id", newUserId);

  if (profileError) {
    return new Response(JSON.stringify({ error: `Usuário criado, mas falha ao atualizar perfil: ${profileError.message}` }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ id: newUserId, email: email.trim() }), {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
