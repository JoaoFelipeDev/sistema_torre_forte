import { createClient, SupabaseClient } from '@supabase/supabase-js';

export function hasSupabaseEnv(): boolean {
  return Boolean(process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_ANON_KEY);
}

export async function createSignedInClient(
  email: string,
  password: string
): Promise<SupabaseClient | null> {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return null;

  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) return null;
  return client;
}

export interface RpcApproveResult {
  success?: boolean;
  balance_before?: number;
  balance_after?: number;
  amount?: number;
}
