import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ error: "Method not allowed" }),
      { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const testUsers = [
    {
      email: "gestor@fleetmanager.com",
      password: "xK9mNp2qRst7Vwz",
      fullName: "Gestor Principal",
      role: "gestor",
    },
    {
      email: "cliente@exemplo.com",
      password: "yH5jLm8nOpq3Rwx",
      fullName: "Cliente Teste",
      role: "cliente",
    },
    {
      email: "oficina@exemplo.com",
      password: "zA4bC6dEfgh2Jkl",
      fullName: "Oficina Teste",
      role: "credenciado",
    },
  ];

  const results = [];

  for (const user of testUsers) {
    // Use public signup endpoint
    const signupResponse = await fetch(`${supabaseUrl}/auth/v1/signup`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${supabaseAnonKey}`,
        "apikey": supabaseAnonKey,
      },
      body: JSON.stringify({
        email: user.email,
        password: user.password,
        data: {
          full_name: user.fullName,
          role: user.role,
        },
      }),
    });

    const signupData = await signupResponse.json();

    if (!signupResponse.ok) {
      results.push({ email: user.email, status: "signup_error", error: signupData, status_code: signupResponse.status });
      continue;
    }

    // Auto-confirm email using admin API
    if (signupData.user?.id) {
      const confirmResponse = await fetch(`${supabaseUrl}/auth/v1/admin/users/${signupData.user.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${supabaseServiceKey}`,
          "apikey": supabaseServiceKey,
        },
        body: JSON.stringify({
          email_confirm: true,
        }),
      });

      const confirmData = await confirmResponse.json();

      if (!confirmResponse.ok) {
        results.push({ email: user.email, status: "confirm_error", id: signupData.user.id, error: confirmData });
      } else {
        results.push({ email: user.email, status: "created", id: signupData.user.id, password: user.password });
      }
    } else {
      results.push({ email: user.email, status: "no_user", data: signupData });
    }
  }

  return new Response(
    JSON.stringify({ results }),
    { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
});
