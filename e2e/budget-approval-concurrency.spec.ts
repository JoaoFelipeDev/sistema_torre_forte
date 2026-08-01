/**
 * E2E — Concorrência na aprovação de orçamento
 *
 * Cenário: dois orçamentos pendentes no mesmo contrato, cada um com ~60% do saldo
 * disponível (soma > 100%). Duas chamadas simultâneas a approve_budget() devem
 * resultar em exatamente uma aprovação e uma rejeição por saldo, sem duplo empenho.
 *
 * Pré-requisitos: .env com Supabase, gestor ativo, contrato com block_overdraft
 * e saldo > R$ 1.000, pelo menos 2 OS no contrato, 1 credenciado ativo.
 */

import { test, expect } from '@playwright/test';
import { GESTOR_EMAIL, GESTOR_PASSWORD } from './helpers/auth';
import { createSignedInClient, hasSupabaseEnv, RpcApproveResult } from './helpers/supabase-client';

test.describe('Financeiro — concorrência approve_budget', () => {
  test('duas aprovações simultâneas não estouram o saldo do contrato', async () => {
    if (!hasSupabaseEnv()) {
      test.skip(true, 'Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no .env');
    }

    const gestor = await createSignedInClient(GESTOR_EMAIL, GESTOR_PASSWORD);
    if (!gestor) {
      test.skip(true, 'Não foi possível autenticar gestor no Supabase.');
    }

    const { data: contracts, error: ctErr } = await gestor!
      .from('contracts')
      .select('id, total_value, committed_value, block_overdraft')
      .eq('status', 'ativo')
      .eq('block_overdraft', true);

    if (ctErr) throw ctErr;

    const contract = (contracts ?? []).find(
      (c) => Number(c.total_value) - Number(c.committed_value) > 1000
    );
    if (!contract) {
      test.skip(true, 'Nenhum contrato ativo com saldo > R$ 1.000 e block_overdraft.');
    }

    const saldo = Number(contract!.total_value) - Number(contract!.committed_value);
    const chunk = Math.round(saldo * 0.6 * 100) / 100;

    const { data: orders, error: osErr } = await gestor!
      .from('service_orders')
      .select('id')
      .eq('contract_id', contract!.id)
      .limit(10);

    if (osErr) throw osErr;
    if (!orders || orders.length < 2) {
      test.skip(true, 'Contrato precisa de pelo menos 2 ordens de serviço.');
    }

    const { data: creds, error: credErr } = await gestor!
      .from('credenciados')
      .select('id')
      .eq('status', 'ativo')
      .limit(1);

    if (credErr) throw credErr;
    if (!creds?.[0]?.id) {
      test.skip(true, 'Nenhum credenciado ativo cadastrado.');
    }

    const credenciadoId = creds![0].id;
    const committedBefore = Number(contract!.committed_value);

    async function insertPendingBudget(serviceOrderId: string) {
      const { data, error } = await gestor!
        .from('budgets')
        .insert({
          service_order_id: serviceOrderId,
          credenciado_id: credenciadoId,
          total_labor: chunk,
          total_parts: 0,
          total_services: 0,
          status: 'pendente',
        })
        .select('id')
        .single();
      if (error) throw error;
      return data.id as string;
    }

    const budgetA = await insertPendingBudget(orders![0].id);
    const budgetB = await insertPendingBudget(orders![1].id);

    const [client1, client2] = await Promise.all([
      createSignedInClient(GESTOR_EMAIL, GESTOR_PASSWORD),
      createSignedInClient(GESTOR_EMAIL, GESTOR_PASSWORD),
    ]);

    if (!client1 || !client2) {
      throw new Error('Falha ao criar sessões paralelas para teste de concorrência.');
    }

    try {
      const [resA, resB] = await Promise.all([
        client1.rpc('approve_budget', { p_budget_id: budgetA }),
        client2.rpc('approve_budget', { p_budget_id: budgetB }),
      ]);

      const outcomes = [
        { id: budgetA, ...resA },
        { id: budgetB, ...resB },
      ];

      const approved = outcomes.filter(
        (o) => !o.error && (o.data as RpcApproveResult | null)?.success
      );
      const rejected = outcomes.filter((o) => o.error);

      expect(approved.length).toBe(1);
      expect(rejected.length).toBe(1);
      expect(rejected[0].error?.message ?? '').toMatch(/saldo|processado|excede/i);

      const { data: afterContract, error: afterErr } = await gestor!
        .from('contracts')
        .select('committed_value')
        .eq('id', contract!.id)
        .single();

      if (afterErr) throw afterErr;
      expect(Number(afterContract!.committed_value)).toBeCloseTo(committedBefore + chunk, 2);

      const { count: empenhoCount, error: txErr } = await gestor!
        .from('financial_transactions')
        .select('id', { count: 'exact', head: true })
        .eq('contract_id', contract!.id)
        .eq('transaction_type', 'empenho')
        .in('budget_id', [budgetA, budgetB]);

      if (txErr) throw txErr;
      expect(empenhoCount).toBe(1);
    } finally {
      for (const budgetId of [budgetA, budgetB]) {
        const { data: b } = await gestor!.from('budgets').select('status').eq('id', budgetId).maybeSingle();
        if (b?.status === 'aprovado') {
          await gestor!.rpc('reject_budget', {
            p_budget_id: budgetId,
            p_reason: 'Cleanup teste concorrência E2E',
          });
        } else if (b?.status === 'pendente') {
          await gestor!.rpc('reject_budget', {
            p_budget_id: budgetId,
            p_reason: 'Cleanup teste concorrência E2E',
          });
        }
      }
    }
  });

  test('dupla aprovação do mesmo orçamento — apenas uma succeede', async () => {
    if (!hasSupabaseEnv()) {
      test.skip(true, 'Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no .env');
    }

    const gestor = await createSignedInClient(GESTOR_EMAIL, GESTOR_PASSWORD);
    if (!gestor) test.skip(true, 'Gestor não autenticou.');

    const { data: contract } = await gestor!
      .from('contracts')
      .select('id, total_value, committed_value')
      .eq('status', 'ativo')
      .limit(1)
      .maybeSingle();

    const { data: os } = await gestor!
      .from('service_orders')
      .select('id')
      .eq('contract_id', contract?.id ?? '')
      .limit(1)
      .maybeSingle();

    const { data: cred } = await gestor!
      .from('credenciados')
      .select('id')
      .eq('status', 'ativo')
      .limit(1)
      .maybeSingle();

    if (!contract?.id || !os?.id || !cred?.id) {
      test.skip(true, 'Dados insuficientes (contrato/OS/credenciado).');
    }

    const saldo = Number(contract!.total_value) - Number(contract!.committed_value);
    const amount = Math.min(500, Math.max(100, saldo * 0.1));

    const { data: created, error: insErr } = await gestor!
      .from('budgets')
      .insert({
        service_order_id: os!.id,
        credenciado_id: cred!.id,
        total_labor: amount,
        total_parts: 0,
        total_services: 0,
        status: 'pendente',
      })
      .select('id')
      .single();

    if (insErr) throw insErr;
    const budgetId = created!.id as string;

    const [c1, c2] = await Promise.all([
      createSignedInClient(GESTOR_EMAIL, GESTOR_PASSWORD),
      createSignedInClient(GESTOR_EMAIL, GESTOR_PASSWORD),
    ]);

    try {
      const [r1, r2] = await Promise.all([
        c1!.rpc('approve_budget', { p_budget_id: budgetId }),
        c2!.rpc('approve_budget', { p_budget_id: budgetId }),
      ]);

      const ok = [r1, r2].filter((r) => !r.error && (r.data as RpcApproveResult)?.success);
      const fail = [r1, r2].filter((r) => r.error);
      expect(ok.length).toBe(1);
      expect(fail.length).toBe(1);
    } finally {
      const { data: b } = await gestor!.from('budgets').select('status').eq('id', budgetId).maybeSingle();
      if (b?.status === 'aprovado') {
        await gestor!.rpc('reject_budget', {
          p_budget_id: budgetId,
          p_reason: 'Cleanup teste dupla aprovação E2E',
        });
      } else if (b?.status === 'pendente') {
        await gestor!.rpc('reject_budget', {
          p_budget_id: budgetId,
          p_reason: 'Cleanup teste dupla aprovação E2E',
        });
      }
    }
  });
});
