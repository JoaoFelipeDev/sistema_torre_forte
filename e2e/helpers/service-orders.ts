import { expect, Page } from '@playwright/test';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { formatCurrencyBRL } from './currency';
import { dismissUrgentModalIfPresent, expectPageHeading, navigateSidebar } from './navigation';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURE_PHOTO = join(__dirname, '../fixtures/test-photo.png');
const FIXTURE_NF = join(__dirname, '../fixtures/test-nf.pdf');

const PROPOSAL_UNIT_PRICE = 1_800;

function osDetailModal(page: Page) {
  return page.locator('.fixed.inset-0').filter({
    has: page.getByRole('heading', { name: /^OS / }),
  });
}

function proposalModal(page: Page) {
  return page.locator('.fixed.inset-0').filter({
    has: page.getByRole('heading', { name: /^Proposta —/ }),
  });
}

function invoiceModal(page: Page) {
  return page.locator('.fixed.inset-0').filter({
    has: page.getByRole('heading', { name: /Enviar NF|Finalizar e enviar NF|documento/i }),
  });
}

export async function readOsNumberFromDetail(page: Page): Promise<string> {
  const heading = await page.getByRole('heading', { name: /^OS / }).textContent();
  return heading?.replace(/^OS\s+/i, '').trim() ?? '';
}

/** Cliente abre chamado (contrato/veículo pré-preenchidos pela frota). */
export async function clientOpenChamado(page: Page, title: string, description: string): Promise<string> {
  await navigateSidebar(page, 'Chamados');
  await expectPageHeading(page, 'Meus Chamados');
  await dismissUrgentModalIfPresent(page);
  await page.getByRole('button', { name: 'Abrir Chamado' }).click();

  const modal = page.locator('.fixed.inset-0').filter({
    has: page.getByRole('heading', { name: 'Abrir Chamado' }),
  });
  await expect(modal).toBeVisible();

  // Contrato / frota podem pré-preencher; garante contrato selecionado dentro do modal
  const contractSelect = modal.locator('select.form-select').first();
  await expect(contractSelect).toBeVisible({ timeout: 10_000 });
  const hasContract = await contractSelect
    .locator('option:not([value=""])')
    .first()
    .getAttribute('value', { timeout: 10_000 })
    .catch(() => null);
  if (!hasContract) {
    throw new Error('Cliente sem contrato ativo para Abrir Chamado.');
  }
  if (!(await contractSelect.inputValue())) {
    await contractSelect.selectOption(hasContract);
  }

  const fleetSelect = modal.locator('select.form-select').filter({
    has: page.locator('option'),
  }).nth(2);
  if (await fleetSelect.count()) {
    const fleetVal = await fleetSelect.locator('option:not([value=""])').first().getAttribute('value').catch(() => null);
    if (fleetVal && !(await fleetSelect.inputValue())) {
      await fleetSelect.selectOption(fleetVal);
    }
  }

  await modal.getByPlaceholder(/Revisão motor|Revisão geral/).fill(title);
  await modal.getByPlaceholder('Descreva o problema ou serviço solicitado...').fill(description);
  await modal.getByRole('button', { name: 'Confirmar chamado' }).click();

  await expect(page.getByRole('heading', { name: /^OS / })).toBeVisible({ timeout: 15_000 });
  const osNumber = await readOsNumberFromDetail(page);
  await page.keyboard.press('Escape');
  return osNumber;
}

export async function gestorForwardOs(
  page: Page,
  search: string,
  credenciadoCount = 1,
  credenciadoName?: string,
): Promise<string | null> {
  await navigateSidebar(page, 'Ordens de Serviço');
  await expectPageHeading(page, 'Ordens de Serviço');

  await page.getByPlaceholder('Buscar por OS, título ou cliente...').fill(search);
  const row = page.locator('tbody tr').filter({ hasText: search }).first();
  await expect(row).toBeVisible({ timeout: 10_000 });
  const osNumber = (await row.locator('td').first().textContent())?.trim() ?? search;

  await row.getByRole('button', { name: 'Ver' }).click();
  await expect(page.getByRole('heading', { name: /^OS / })).toBeVisible();

  const modal = osDetailModal(page);
  const checkboxes = modal.locator('.max-h-48 input[type="checkbox"]');
  if (await checkboxes.count() === 0) {
    await page.keyboard.press('Escape');
    return osNumber;
  }

  if (credenciadoName) {
    const label = modal.locator('label').filter({ hasText: credenciadoName }).first();
    await expect(label).toBeVisible({ timeout: 10_000 });
    await label.locator('input[type="checkbox"]').check();
  } else {
    const toCheck = Math.min(credenciadoCount, await checkboxes.count());
    for (let i = 0; i < toCheck; i++) {
      await checkboxes.nth(i).check();
    }
  }

  const forwardBtn = modal.getByRole('button', { name: /Direcionar cotação/ });
  await expect(forwardBtn).toBeEnabled({ timeout: 10_000 });
  await forwardBtn.click();
  await expect(modal).not.toBeVisible({ timeout: 15_000 });
  await expect(row.locator('.badge').filter({ hasText: 'Aguard. Orçamento' })).toBeVisible({ timeout: 15_000 });

  const osLabel = osNumber;
  return osLabel || osNumber;
}

export async function gestorReleaseExecution(page: Page, osNumber: string, notes?: string): Promise<void> {
  await navigateSidebar(page, 'Ordens de Serviço');
  await dismissUrgentModalIfPresent(page);
  await page.getByPlaceholder('Buscar por OS, título ou cliente...').fill(osNumber);
  const row = page.locator('tbody tr').filter({ hasText: osNumber }).first();
  await expect(row).toBeVisible({ timeout: 10_000 });
  await row.getByRole('button', { name: 'Ver' }).click();

  const modal = osDetailModal(page);
  const statusBadge = modal.locator('.badge').first();
  await expect(statusBadge).toBeVisible({ timeout: 10_000 });
  const statusText = (await statusBadge.textContent())?.trim() ?? '';

  if (statusText.includes('Aprovada')) {
    await page.keyboard.press('Escape');
    return;
  }

  if (!statusText.includes('Aguard. Liberação')) {
    throw new Error(`OS ${osNumber} em status inesperado: ${statusText}`);
  }

  const releaseSection = modal.getByText('Fluxo 3 — Liberar execução');
  await expect(releaseSection).toBeVisible({ timeout: 10_000 });

  const deadline = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const localDeadline = deadline.toISOString().slice(0, 16);
  await modal.locator('input[type="datetime-local"]').fill(localDeadline, { timeout: 10_000 });

  if (notes) {
    await modal.getByPlaceholder('Instruções, local de entrega, contato...').fill(notes);
  }

  await modal.getByRole('button', { name: /Notificar credenciado e liberar execução/ }).click();
  await expect(modal.locator('.badge').filter({ hasText: 'Aprovada' })).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press('Escape');
}

/** Fallback E2E: gestor move OS para Em Execução pelo painel de status. */
export async function gestorSetOsInExecution(page: Page, osNumber: string): Promise<void> {
  await navigateSidebar(page, 'Ordens de Serviço');
  await dismissUrgentModalIfPresent(page);
  await page.getByPlaceholder('Buscar por OS, título ou cliente...').fill(osNumber);
  const row = page.locator('tbody tr').filter({ hasText: osNumber }).first();
  await expect(row).toBeVisible({ timeout: 10_000 });
  await row.getByRole('button', { name: 'Ver' }).click();

  const modal = osDetailModal(page);
  const execBtn = modal.getByTestId('os-status-actions').getByRole('button', { name: 'Em Execução', exact: true });
  if (await execBtn.isEnabled().catch(() => false)) {
    await execBtn.click();
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('tbody tr').filter({ hasText: osNumber }).getByText('Em Execução')).toBeVisible({ timeout: 15_000 });
}

export async function gestorExpectOsStatus(page: Page, osNumber: string, statusLabel: string): Promise<void> {
  await navigateSidebar(page, 'Ordens de Serviço');
  await page.getByPlaceholder('Buscar por OS, título ou cliente...').fill(osNumber);
  const row = page.locator('tbody tr').filter({ hasText: osNumber }).first();
  await expect(row).toBeVisible({ timeout: 10_000 });
  await expect(row.getByText(statusLabel, { exact: true })).toBeVisible();
}

export async function gestorCreateServiceOrder(
  page: Page,
  title: string,
  description: string,
  preferredClientId?: string | null,
): Promise<string> {
  await navigateSidebar(page, 'Ordens de Serviço');
  await expectPageHeading(page, 'Ordens de Serviço');
  await dismissUrgentModalIfPresent(page);
  await page.getByRole('button', { name: 'Nova OS' }).click();

  const modal = page.locator('.fixed.inset-0').filter({
    has: page.getByRole('heading', { name: 'Nova Ordem de Serviço' }),
  });
  await expect(modal).toBeVisible();

  const clientSelect = modal.locator('select.form-select').first();
  const clientOptions = await clientSelect.locator('option:not([value=""])').all();
  if (clientOptions.length === 0) {
    throw new Error('Nenhum cliente disponível para criar OS E2E.');
  }

  let orderedOptions = clientOptions;
  if (preferredClientId) {
    orderedOptions = [];
    for (const o of clientOptions) {
      if ((await o.getAttribute('value')) === preferredClientId) orderedOptions.push(o);
    }
    if (orderedOptions.length === 0) {
      throw new Error(`Cliente E2E (${preferredClientId}) não aparece no formulário de Nova OS.`);
    }
  }

  let fleetReady = false;
  let selectedClientId: string | null = null;
  for (const opt of orderedOptions) {
    const value = await opt.getAttribute('value');
    if (!value) continue;
    await clientSelect.selectOption(value);

    const contractSelect = modal.locator('select.form-select').nth(1);
    await expect(contractSelect).toBeEnabled({ timeout: 15_000 }).catch(() => null);
    const contractValue = await contractSelect
      .locator('option:not([value=""])')
      .first()
      .getAttribute('value', { timeout: 5_000 })
      .catch(() => null);

    if (contractValue) {
      await contractSelect.selectOption(contractValue);
      fleetReady = true;
      selectedClientId = value;
      break;
    }
  }

  if (!fleetReady) {
    if (preferredClientId) {
      throw new Error(
        `Cliente E2E (${preferredClientId}) sem contrato ativo no formulário — use resolveE2EClientForLifecycle() ou ative um contrato.`,
      );
    }
    throw new Error('Nenhum cliente com contrato ativo para criar OS E2E.');
  }

  if (preferredClientId && selectedClientId !== preferredClientId) {
    throw new Error(`OS E2E criada para cliente errado: esperado ${preferredClientId}, obtido ${selectedClientId}.`);
  }

  await expect(modal.locator('select.form-select').nth(4)).toBeEnabled({ timeout: 20_000 });
  const assetTypeSelect = modal.locator('select.form-select').nth(4);
  const fleetSelect = modal.locator('select.form-select').nth(5);

  if (await fleetSelect.isDisabled()) {
    await assetTypeSelect.selectOption('embarcacao');
    await expect(fleetSelect).toBeEnabled({ timeout: 15_000 });
  }

  const fleetValue = await fleetSelect.locator('option:not([value=""])').first().getAttribute('value');
  if (!fleetValue) {
    throw new Error('Cliente sem veículo/embarcação ativo para criar OS E2E.');
  }
  await fleetSelect.selectOption(fleetValue);

  await modal.getByPlaceholder('Ex: Revisão geral - Toyota Hilux ABC-1234').fill(title);
  await modal.getByPlaceholder('Descreva o problema ou serviço solicitado...').fill(description);
  await modal.getByRole('button', { name: 'Salvar' }).click();
  await expect(modal).not.toBeVisible({ timeout: 15_000 });

  await page.getByPlaceholder('Buscar por OS, título ou cliente...').fill(title);
  const row = page.locator('tbody tr').filter({ hasText: title }).first();
  await expect(row).toBeVisible({ timeout: 15_000 });
  return (await row.locator('td').first().textContent())?.trim() ?? '';
}

export async function openFirstServiceOrderDetail(page: Page) {
  await navigateSidebar(page, 'Ordens de Serviço');
  await expectPageHeading(page, 'Ordens de Serviço');

  const verBtn = page.locator('tbody tr').first().getByRole('button', { name: 'Ver' });
  if (await verBtn.count() === 0) {
    return null;
  }

  const osNumber = (await page.locator('tbody tr').first().locator('td').nth(0).textContent())?.trim() ?? '';
  await verBtn.click();
  await expect(page.getByRole('heading', { name: /^OS / })).toBeVisible();
  return osNumber;
}

/** Fluxo 1 gestor: convida credenciado(s) para cotar na OS aberta. */
export async function forwardFirstOsToCredenciados(page: Page, count = 1): Promise<string | null> {
  const osNumber = await openFirstServiceOrderDetail(page);
  if (!osNumber) return null;

  const checkboxes = page.locator('.fixed.inset-0 input[type="checkbox"]');
  if (await checkboxes.count() === 0) {
    await page.keyboard.press('Escape');
    return osNumber;
  }

  const toCheck = Math.min(count, await checkboxes.count());
  for (let i = 0; i < toCheck; i++) {
    await checkboxes.nth(i).check();
  }

  const forwardBtn = page.getByRole('button', { name: /Direcionar cotação/ });
  if (await forwardBtn.isEnabled()) {
    await forwardBtn.click();
    await expect(osDetailModal(page)).not.toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Aguard. Orçamento').first()).toBeVisible({ timeout: 15_000 });
  }

  return osNumber;
}

export async function credenciadoSubmitProposal(page: Page, osNumber?: string) {
  await dismissUrgentModalIfPresent(page);
  await navigateSidebar(page, 'Solicitações');
  await expectPageHeading(page, 'Minhas Solicitações');
  await dismissUrgentModalIfPresent(page);

  // Lista pode demorar (invites + RLS); tenta Atualizar e espera o spinner sumir.
  for (let attempt = 0; attempt < 8; attempt++) {
    await page.getByRole('button', { name: 'Atualizar' }).click().catch(() => {});
    await expect(page.locator('.animate-spin')).toHaveCount(0, { timeout: 20_000 }).catch(() => {});
    await page.getByRole('button', { name: 'Todas' }).click().catch(() => {});
    await page.waitForTimeout(800);

    let card = osNumber
      ? page.locator('.card').filter({ hasText: osNumber }).first()
      : page.locator('.card').filter({ hasText: /^OS-/ }).first();

    if ((await card.count()) === 0) {
      await page.getByRole('button', { name: 'Aguardando Orçamento' }).click().catch(() => {});
      await page.waitForTimeout(500);
      card = osNumber
        ? page.locator('.card').filter({ hasText: osNumber }).first()
        : page.locator('.card').filter({ hasText: /^OS-/ }).first();
    }

    if ((await card.count()) === 0) {
      // Banner de pendências às vezes abre a OS antes da lista hidratar
      const resolve = page.getByRole('button', { name: 'Resolver agora' });
      if (osNumber && (await resolve.isVisible().catch(() => false))) {
        await resolve.click().catch(() => {});
        await page.waitForTimeout(1_000);
        card = page.locator('.card').filter({ hasText: osNumber }).first();
      }
    }

    if ((await card.count()) === 0) {
      await page.waitForTimeout(1_500);
      continue;
    }

    await card.click();
    const sendBtn = card.getByRole('button', { name: 'Enviar Proposta' });
    if ((await sendBtn.count()) === 0) {
      await page.waitForTimeout(1_000);
      continue;
    }

    await sendBtn.click();
    const modal = proposalModal(page);
    await expect(modal).toBeVisible();

    const itemDescription = `Item E2E ${Date.now()}`;

    const descInput = modal.getByPlaceholder('Ex: Filtro de óleo').first();
    await descInput.scrollIntoViewIfNeeded();
    await descInput.click();
    await descInput.fill(itemDescription);
    await expect(descInput).toHaveValue(itemDescription);

    // Linha do item (a tabela tem linhas de seção entre os itens)
    const unitInput = modal.getByTestId('proposal-unit-price').first();
    await unitInput.scrollIntoViewIfNeeded();
    await unitInput.click();
    // Máscara de moeda: dígitos = centavos (180000 → R$ 1.800,00)
    await unitInput.fill(String(PROPOSAL_UNIT_PRICE * 100));
    await expect(unitInput).toHaveValue(formatCurrencyBRL(PROPOSAL_UNIT_PRICE));
    await expect(modal.getByText(formatCurrencyBRL(PROPOSAL_UNIT_PRICE)).first()).toBeVisible({ timeout: 10_000 });

    await modal.getByRole('button', { name: 'Enviar Proposta' }).last().click();
    await expect(modal).not.toBeVisible({ timeout: 15_000 });
    return true;
  }

  return false;
}

export async function credenciadoStartExecution(page: Page, osNumber: string): Promise<void> {
  await navigateSidebar(page, 'Solicitações');
  const card = page.locator('.card').filter({ hasText: osNumber }).first();
  await expect(card).toBeVisible({ timeout: 15_000 });
  await card.click();

  if (await card.getByText('Em Execução').isVisible().catch(() => false)) return;

  const startBtn = card.getByRole('button', { name: 'Iniciar Execução' });
  if (await startBtn.isVisible().catch(() => false)) {
    await startBtn.click();
    await expect(card.getByText('Em Execução')).toBeVisible({ timeout: 15_000 });
    return;
  }

  if (await card.getByRole('button', { name: 'Finalizar serviço' }).isVisible().catch(() => false)) {
    return;
  }

  throw new Error(`OS ${osNumber} sem botão de iniciar execução — confira liberação do gestor.`);
}

async function uploadAttachmentInPanel(
  panel: ReturnType<Page['locator']>,
  category: string,
  filePath: string,
) {
  const fileName = filePath.split(/[/\\]/).pop() ?? 'file';
  await panel.locator('select.form-select').selectOption(category);
  await panel.locator('input[type="file"]').setInputFiles(filePath);
  await expect(panel.getByText(fileName)).toBeVisible({ timeout: 25_000 });
}

export async function credenciadoFinalizeService(page: Page, osNumber: string): Promise<void> {
  await navigateSidebar(page, 'Solicitações');
  const card = page.locator('.card').filter({ hasText: osNumber }).first();
  await expect(card).toBeVisible({ timeout: 15_000 });
  await card.click();

  const finalizeBtn = card.getByRole('button', { name: 'Finalizar serviço' });
  if (await finalizeBtn.isVisible().catch(() => false)) {
    await finalizeBtn.click();
    const modal = page.getByRole('heading', { name: /Finalizar serviço/i }).locator('..').locator('..');
    const panel = page.getByTestId('os-attachments-panel').last();
    if (!(await modal.getByText('Foto de execução/finalização OK').isVisible().catch(() => false))) {
      await uploadAttachmentInPanel(panel, 'finalizacao', FIXTURE_PHOTO);
    }
    await page.getByTestId('confirm-finalize-service').click();
    await expect(page.getByRole('heading', { name: /Finalizar serviço/i })).not.toBeVisible({ timeout: 30_000 });
    await page.reload();
    await navigateSidebar(page, 'Solicitações');
    await expect(page.locator('.card').filter({ hasText: osNumber }).first().getByText(/Aguard\. Confirmação Cliente|Aguardando Confirmação/i)).toBeVisible({ timeout: 20_000 });
    return;
  }

  if (await card.getByText(/Aguardando a sua aprovação|Aguard\. Confirmação Cliente/i).isVisible().catch(() => false)) {
    return;
  }

  throw new Error(`OS ${osNumber} sem botão de finalizar serviço.`);
}

export async function clientConfirmService(page: Page, osNumber: string): Promise<void> {
  await navigateSidebar(page, 'Chamados');
  await expectPageHeading(page, 'Meus Chamados');
  await dismissUrgentModalIfPresent(page);

  const pendingFilter = page.locator('select.form-select').filter({
    has: page.locator('option', { hasText: 'Aguardando a sua aprovação' }),
  }).first();
  if (await pendingFilter.isVisible().catch(() => false)) {
    await pendingFilter.selectOption({ label: 'Aguardando a sua aprovação' }).catch(() => {});
  }

  await page.getByPlaceholder('Buscar por OS, título ou cliente...').fill(osNumber);
  const row = page.locator('tbody tr, .card').filter({ hasText: osNumber }).first();
  await expect(row).toBeVisible({ timeout: 15_000 });

  const listConfirm = row.getByTestId('client-confirm-service-list');
  if (await listConfirm.isVisible().catch(() => false)) {
    await listConfirm.click();
  } else {
    await row.getByRole('button', { name: 'Ver' }).click();
    const confirmBtn = page.getByTestId('client-confirm-service');
    await expect(confirmBtn).toBeVisible({ timeout: 15_000 });
    await confirmBtn.click();
  }

  await expect(page.getByText(/Serviço confirmado/i)).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press('Escape').catch(() => {});
  await dismissUrgentModalIfPresent(page);
}

export async function credenciadoSubmitInvoice(
  page: Page,
  osNumber: string,
  invoiceNumber = 'E2E-NF-001',
): Promise<void> {
  await navigateSidebar(page, 'Solicitações');
  const card = page.locator('.card').filter({ hasText: osNumber }).first();
  await expect(card).toBeVisible({ timeout: 15_000 });
  await card.click();

  const invoiceBtn = card.getByRole('button', { name: /Enviar (NF|documento) e faturar/i });
  if (!(await invoiceBtn.isVisible().catch(() => false))) {
    await credenciadoFinalizeService(page, osNumber);
    await page.reload();
    await navigateSidebar(page, 'Solicitações');
    await card.click();
  }

  await card.getByRole('button', { name: /Enviar (NF|documento) e faturar/i }).click();
  const modal = invoiceModal(page);
  await expect(modal).toBeVisible();

  const panel = modal.getByTestId('os-attachments-panel');

  if (!(await modal.getByText('Foto de execução OK').isVisible().catch(() => false))) {
    await uploadAttachmentInPanel(panel, 'execucao', FIXTURE_PHOTO);
  }
  await expect(modal.getByText('Foto de execução OK')).toBeVisible({ timeout: 30_000 });

  const nfOk = modal.getByText(/Nota fiscal OK|Documento OK/i);
  if (!(await nfOk.isVisible().catch(() => false))) {
    await uploadAttachmentInPanel(panel, 'nota_fiscal', FIXTURE_NF);
  }
  await expect(modal.getByText(/Nota fiscal OK|Documento OK/i)).toBeVisible({ timeout: 30_000 });

  await modal.getByPlaceholder('Ex: 12345 ou série/número').fill(invoiceNumber);
  await expect(modal.getByRole('button', { name: 'Confirmar e faturar' })).toBeEnabled({ timeout: 10_000 });
  await modal.getByRole('button', { name: 'Confirmar e faturar' }).click();
  await expect(modal).not.toBeVisible({ timeout: 30_000 });

  await page.reload();
  await navigateSidebar(page, 'Solicitações');
  const refreshed = page.locator('.card').filter({ hasText: osNumber }).first();
  await expect(refreshed.getByText('Faturada')).toBeVisible({ timeout: 20_000 });
}

export async function clientChooseFirstProposal(page: Page, osNumber: string) {
  await navigateSidebar(page, 'Cotações');
  await expectPageHeading(page, 'Cotações e Propostas');

  let group = page.locator('.card').filter({ hasText: osNumber }).first();
  for (let attempt = 0; attempt < 6 && (await group.count()) === 0; attempt++) {
    await page.waitForTimeout(2_000);
    await expect(page.locator('.animate-spin')).toHaveCount(0, { timeout: 10_000 }).catch(() => {});
    group = page.locator('.card').filter({ hasText: osNumber }).first();
  }

  if (await group.count() === 0) {
    return false;
  }

  await expect(group).toBeVisible({ timeout: 10_000 });
  await group.getByRole('button').first().click();
  const chooseBtn = group.getByRole('button', { name: 'Escolher' }).first();
  await expect(chooseBtn).toBeVisible({ timeout: 10_000 });
  await chooseBtn.click();

  const reviewApprove = page.getByRole('button', { name: 'Escolher esta proposta' });
  await expect(reviewApprove).toBeVisible({ timeout: 10_000 });
  if (await reviewApprove.isDisabled()) {
    await page.keyboard.press('Escape').catch(() => {});
    return false;
  }
  await reviewApprove.click();

  const confirm = page.getByTestId('budget-approve-confirm');
  await expect(confirm).toBeVisible({ timeout: 10_000 });
  if (await confirm.isDisabled()) {
    const warning = page.getByText(/A aprovação será bloqueada|Saldo insuficiente/i);
    if (await warning.first().isVisible().catch(() => false)) {
      await page.keyboard.press('Escape').catch(() => {});
      return false;
    }
  }
  await confirm.click();

  const error = page.getByTestId('budget-approve-error');
  const gone = confirm.waitFor({ state: 'hidden', timeout: 15_000 });
  const failed = error.waitFor({ state: 'visible', timeout: 15_000 });
  const winner = await Promise.race([
    gone.then(() => 'ok' as const),
    failed.then(() => 'error' as const),
  ]).catch(() => 'timeout' as const);

  if (winner === 'error' || winner === 'timeout') {
    await page.keyboard.press('Escape').catch(() => {});
    return false;
  }
  return true;
}
