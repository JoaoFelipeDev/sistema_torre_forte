import type { AuthError } from '@supabase/supabase-js';

/** Traduz códigos de erro do Supabase Auth para mensagens úteis em PT-BR */
export function getAuthErrorMessage(error: AuthError | Error | null): string {
  if (!error) return 'Erro desconhecido.';

  const authError = error as AuthError;
  const code = authError.code ?? '';
  const msg = error.message ?? '';

  switch (code) {
    case 'email_address_invalid':
      return 'Este e-mail não é aceito pelo Supabase. Domínios de teste (@exemplo.com, @test.com etc.) são bloqueados. Use um e-mail real (ex.: seu@gmail.com ou alias com +gestor).';
    case 'email_not_confirmed':
      return 'E-mail ainda não confirmado. Verifique sua caixa de entrada (e spam) ou desative "Confirm email" em Supabase → Authentication → Providers → Email.';
      return 'Este e-mail não pode receber confirmação com o SMTP padrão do Supabase. Desative "Confirm email" em Authentication → Providers, ou configure SMTP customizado.';
    case 'email_exists':
    case 'user_already_exists':
      return 'Este e-mail já está cadastrado. Faça o login.';
    case 'invalid_credentials':
      return 'E-mail ou senha inválidos.';
    case 'weak_password':
      return 'Senha fraca. Use pelo menos 6 caracteres.';
    default:
      break;
  }

  if (msg.includes('Database error saving new user')) {
    return 'Erro ao criar perfil no banco. Execute a migration 00000000000003_fix_auth_signup_trigger.sql no SQL Editor do Supabase.';
  }
  if (msg.includes('already registered') || msg.includes('already exists')) {
    return 'Este e-mail já está cadastrado. Faça o login.';
  }
  if (msg.includes('Email not confirmed') || msg.includes('email_not_confirmed')) {
    return 'E-mail ainda não confirmado. Verifique sua caixa de entrada ou desative a confirmação no painel Supabase (Authentication → Providers → Email → Confirm email).';
  }
  if (msg.includes('Invalid login credentials')) {
    return 'E-mail ou senha inválidos.';
  }

  return msg || 'Erro ao processar autenticação. Tente novamente.';
}
