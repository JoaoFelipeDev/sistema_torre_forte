/**
 * Edge Function: delete-user
 *
 * Permite ao gestor excluir um usuário (auth + profile).
 * Deploy: supabase functions deploy delete-user
 */

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface DeleteUserBody {
  user_id: string;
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
    return new Response(JSON.stringify({ error: "Apenas gestores podem excluir usuários." }), {
      status: 403,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let body: DeleteUserBody;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Corpo da requisição inválido." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const userId = body.user_id?.trim();
  if (!userId) {
    return new Response(JSON.stringify({ error: "Informe o usuário a excluir." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (userId === caller.id) {
    return new Response(JSON.stringify({ error: "Você não pode excluir a própria conta." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const { data: target } = await adminClient
    .from("profiles")
    .select("id, full_name, email, role")
    .eq("id", userId)
    .maybeSingle();

  if (!target) {
    return new Response(JSON.stringify({ error: "Usuário não encontrado." }), {
      status: 404,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Reatribui FKs NOT NULL para o gestor que exclui (mantém histórico sem bloquear exclusão)
  const reassignTables: { table: string; column: string }[] = [
    { table: "financial_transactions", column: "created_by" },
    { table: "commitment_notes", column: "created_by" },
    { table: "service_order_attachments", column: "uploaded_by" },
  ];

  for (const { table, column } of reassignTables) {
    const { error } = await adminClient
      .from(table)
      .update({ [column]: caller.id })
      .eq(column, userId);
    // Tabela pode não existir em ambientes antigos — ignora "relation does not exist"
    if (error && !/does not exist|schema cache/i.test(error.message)) {
      return new Response(
        JSON.stringify({ error: `Falha ao reatribuir ${table}.${column}: ${error.message}` }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }
  }

  const deleteRes = await fetch(`${supabaseUrl}/auth/v1/admin/users/${userId}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${serviceKey}`,
      apikey: serviceKey,
    },
  });

  if (!deleteRes.ok) {
    let msg = "Erro ao excluir usuário.";
    try {
      const data = await deleteRes.json();
      msg = data?.msg ?? data?.message ?? data?.error_description ?? msg;
    } catch {
      /* ignore */
    }
    return new Response(JSON.stringify({ error: msg }), {
      status: deleteRes.status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  return new Response(
    JSON.stringify({
      success: true,
      id: userId,
      email: target.email,
      full_name: target.full_name,
    }),
    {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    },
  );
});
