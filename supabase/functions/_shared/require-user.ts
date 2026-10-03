import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

export function json(body: unknown, status = 200, extraHeaders?: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
      ...extraHeaders,
    },
  });
}

export async function requireAuthedUser(req: Request): Promise<{
  user: { id: string };
  admin: SupabaseClient;
  role: string | null;
  credenciadoId: string | null;
} | Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: json({}).headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Não autenticado." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: "Não autenticado." }, 401);

  const { data: profile } = await admin
    .from("profiles")
    .select("role, credenciado_id")
    .eq("id", user.id)
    .maybeSingle();

  return {
    user: { id: user.id },
    admin,
    role: profile?.role ?? null,
    credenciadoId: profile?.credenciado_id ?? null,
  };
}
