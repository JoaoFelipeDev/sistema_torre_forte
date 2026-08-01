/**
 * Simulação manual guiada — gestor → 2 credenciados → cliente → mapa
 * Uso: node scripts/manual-simulation.mjs
 */

import { chromium } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { readFileSync, existsSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const OUT = join(ROOT, 'docs', 'simulacao-screenshots');
const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:5173';
const DEMO_OS_TITLE = 'Revisão 150 mil km — frota rodoviária';

const GESTOR = { email: process.env.E2E_EMAIL ?? 'gestor@gmail.com', password: process.env.E2E_PASSWORD ?? '123456' };
const CLIENT = { email: 'sim.cliente1@torreforte.test', password: '123456' };
const CRED1 = { email: 'sim.cred01@torreforte.test', password: '123456' };
const CRED2 = { email: 'sim.cred02@torreforte.test', password: '123456' };

function loadEnv() {
  const p = join(ROOT, '.env');
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq <= 0) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim();
    if (!process.env[k]) process.env[k] = v;
  }
}

loadEnv();

async function resetDemoOs() {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return;
  const admin = createClient(url, key, { auth: { persistSession: false } });
  const { data: os } = await admin.from('service_orders').select('id, contract_id').eq('title', DEMO_OS_TITLE).maybeSingle();
  if (!os) return;
  const { data: budgets } = await admin.from('budgets').select('id').eq('service_order_id', os.id);
  const ids = (budgets ?? []).map((b) => b.id);
  if (ids.length) {
    await admin.from('budget_items').delete().in('budget_id', ids);
    await admin.from('budgets').delete().eq('service_order_id', os.id);
  }
  await admin.from('service_orders').update({
    status: 'aberta', credenciado_id: null, approved_value: 0, approved_at: null,
  }).eq('id', os.id);
  if (os.contract_id) {
    await admin.from('contracts').update({ committed_value: 0 }).eq('id', os.contract_id);
  }
  const { data: creds } = await admin.from('credenciados').select('id').in('cnpj', [
    '11.111.111/0001-01', '11.111.111/0001-02', '11.111.111/0001-03',
    '22.222.222/0001-01', '22.222.222/0001-02', '44.444.444/0001-01',
    '44.444.444/0001-02', '44.444.444/0001-03', '22.222.222/0001-03',
    '33.333.333/0001-01',
  ]);
  if (creds?.length) {
    await admin.from('service_order_invites').upsert(
      creds.map((c) => ({ service_order_id: os.id, credenciado_id: c.id })),
      { onConflict: 'service_order_id,credenciado_id' },
    );
  }
}

async function waitForAppReady(page) {
  await page.goto(BASE);
  await page.waitForLoadState('domcontentloaded');
  const ready = page.getByRole('button', { name: 'Acessar o sistema' }).first()
    .or(page.getByRole('button', { name: 'Sair' }))
    .or(page.getByPlaceholder('seunome@gmail.com'));
  await ready.first().waitFor({ state: 'visible', timeout: 30_000 });
}

async function login(page, email, password) {
  await waitForAppReady(page);

  if (await page.getByRole('button', { name: 'Sair' }).isVisible().catch(() => false)) {
    await page.getByRole('button', { name: 'Sair' }).click();
    await page.getByPlaceholder('seunome@gmail.com').waitFor({ timeout: 15_000 });
  } else if (await page.getByRole('button', { name: 'Acessar o sistema' }).first().isVisible().catch(() => false)) {
    await page.getByRole('button', { name: 'Acessar o sistema' }).first().click();
    await page.getByPlaceholder('seunome@gmail.com').waitFor({ timeout: 15_000 });
  }

  await page.getByPlaceholder('seunome@gmail.com').fill(email);
  await page.getByPlaceholder('••••••••').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByRole('button', { name: 'Sair' }).waitFor({ state: 'visible', timeout: 25_000 });
  await page.waitForTimeout(1000);
}

async function logout(page) {
  const sair = page.getByRole('button', { name: 'Sair' });
  await sair.waitFor({ state: 'visible', timeout: 15_000 });
  await sair.click({ force: true });
  await page.getByPlaceholder('seunome@gmail.com').waitFor({ timeout: 15_000 });
}

async function nav(page, label) {
  await page.locator('nav').getByRole('button', { name: label, exact: true }).click();
  await page.waitForTimeout(800);
}

async function submitProposal(page, unitPrice, label) {
  await nav(page, 'Solicitações');
  await page.getByRole('button', { name: 'Aguardando Orçamento' }).click();
  const card = page.locator('.card').filter({ hasText: DEMO_OS_TITLE }).first();
  await card.waitFor({ timeout: 15_000 });
  await card.click();
  await card.getByRole('button', { name: 'Enviar Proposta' }).click();
  await page.getByPlaceholder('Ex: Filtro de óleo').fill(`Proposta ${label} — revisão frota`);
  await page.locator('input[type="number"]').nth(1).fill(String(unitPrice));
  await page.getByRole('button', { name: 'Enviar Proposta' }).last().click();
  await page.waitForTimeout(1500);
}

const log = (step, msg) => console.log(`\n✅ [${step}] ${msg}`);

async function main() {
  mkdirSync(OUT, { recursive: true });
  console.log('🎬 Iniciando simulação manual Torre Forte...\n');
  await resetDemoOs();
  log('0', 'OS demo resetada para status aberta');

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });

  // 1 — GESTOR
  await login(page, GESTOR.email, GESTOR.password);
  log('1', `Gestor logado (${GESTOR.email})`);
  await nav(page, 'Ordens de Serviço');
  await page.getByPlaceholder('Buscar por OS, título ou cliente...').fill(DEMO_OS_TITLE);
  await page.waitForTimeout(500);
  const row = page.locator('tbody tr').filter({ hasText: DEMO_OS_TITLE }).first();
  await row.getByRole('button', { name: 'Ver' }).click();
  const modal = page.locator('.fixed.inset-0').filter({ has: page.getByRole('heading', { name: /^OS / }) });
  const boxes = modal.locator('.max-h-48 input[type="checkbox"]');
  await boxes.first().waitFor({ state: 'visible', timeout: 10_000 });
  const n = Math.min(10, await boxes.count());
  for (let i = 0; i < n; i++) await boxes.nth(i).click({ force: true });
  const forwardBtn = modal.getByRole('button', { name: /Direcionar cotação/ });
  await forwardBtn.waitFor({ state: 'visible', timeout: 10_000 });
  for (let i = 0; i < 20 && !(await forwardBtn.isEnabled()); i++) {
    await page.waitForTimeout(250);
  }
  if (!(await forwardBtn.isEnabled())) {
    throw new Error('Botão Direcionar cotação permaneceu desabilitado — marque credenciados no modal.');
  }
  await forwardBtn.click();
  await modal.locator('.badge').filter({ hasText: 'Aguard. Orçamento' }).waitFor({ timeout: 15_000 });
  const osLabel = (await page.getByRole('heading', { name: /^OS / }).textContent())?.replace(/^OS\s+/i, '').trim();
  log('2', `Gestor encaminhou cotação para ${n} credenciados — ${osLabel}`);
  await page.screenshot({ path: join(OUT, '01-gestor-os-encaminhada.png'), fullPage: true });
  await modal.locator('.border-b button').click();
  await logout(page);

  // 2 — CREDENCIADO 01 (proposta mais barata)
  await login(page, CRED1.email, CRED1.password);
  log('3', `Credenciado 01 logado (${CRED1.email} — Oficina Central SP)`);
  await submitProposal(page, 4200, 'Cred01');
  log('4', 'Credenciado 01 enviou proposta R$ 4.200,00');
  await page.screenshot({ path: join(OUT, '02-cred01-proposta.png'), fullPage: true });
  await logout(page);

  // 3 — CREDENCIADO 02 (proposta mais cara)
  await login(page, CRED2.email, CRED2.password);
  log('5', `Credenciado 02 logado (${CRED2.email} — Mecânica Campinas)`);
  await submitProposal(page, 5800, 'Cred02');
  log('6', 'Credenciado 02 enviou proposta R$ 5.800,00');
  await page.screenshot({ path: join(OUT, '03-cred02-proposta.png'), fullPage: true });
  await logout(page);

  // 4 — CLIENTE escolhe menor valor
  await login(page, CLIENT.email, CLIENT.password);
  log('7', `Cliente logado (${CLIENT.email} — TransLog)`);
  await nav(page, 'Cotações');
  await page.locator('.animate-spin').waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {});
  const group = page.locator('.card').filter({ hasText: osLabel ?? '' }).first();
  await group.waitFor({ timeout: 15_000 });
  await group.getByRole('button').first().click();
  await page.screenshot({ path: join(OUT, '04-cliente-comparando-propostas.png'), fullPage: true });
  const rows = group.locator('tbody tr');
  const count = await rows.count();
  log('8', `Cliente vê ${count} proposta(s) para comparar`);
  await group.getByRole('button', { name: 'Escolher' }).first().click();
  await page.getByRole('button', { name: 'Escolher esta proposta' }).click();
  await page.getByRole('button', { name: 'Confirmar escolha' }).click();
  await page.waitForTimeout(1500);
  log('9', 'Cliente escolheu a proposta de menor valor (Oficina Central SP — R$ 4.200)');
  await page.screenshot({ path: join(OUT, '05-cliente-escolha-confirmada.png'), fullPage: true });
  await logout(page);

  // 5 — GESTOR confirma + MAPA
  await login(page, GESTOR.email, GESTOR.password);
  await nav(page, 'Orçamentos');
  await page.locator('tbody tr').filter({ hasText: osLabel ?? '' }).filter({ hasText: 'Aprovado' }).first().waitFor({ timeout: 15_000 });
  log('10', 'Gestor confirma orçamento Aprovado na listagem');
  await page.screenshot({ path: join(OUT, '06-gestor-orcamento-aprovado.png'), fullPage: true });

  await nav(page, 'Mapa');
  await page.getByRole('button', { name: 'Atualizar' }).click();
  await page.locator('.leaflet-container').waitFor({ timeout: 15_000 });
  log('11', 'Mapa carregado com credenciados geolocalizados');
  await page.screenshot({ path: join(OUT, '07-mapa-credenciados.png'), fullPage: true });

  await browser.close();

  console.log('\n🎉 Simulação concluída com sucesso!');
  console.log(`📸 Screenshots em: docs/simulacao-screenshots/`);
  console.log('\nResumo do fluxo:');
  console.log(`  • OS: ${osLabel} — ${DEMO_OS_TITLE}`);
  console.log(`  • ${n} credenciados convidados pelo gestor`);
  console.log('  • 2 propostas: R$ 4.200 (Cred01) vs R$ 5.800 (Cred02)');
  console.log('  • Cliente escolheu a proposta mais barata');
}

main().catch((e) => {
  console.error('\n❌ Simulação falhou:', e.message);
  process.exit(1);
});
