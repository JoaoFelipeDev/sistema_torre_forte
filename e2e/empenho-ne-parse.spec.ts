import { readFileSync } from 'fs';
import { join } from 'path';
import { test, expect } from '@playwright/test';
import { parseEmpenhoNeLines, shouldUseEmpenhoAi, sumEmpenhoItems } from '../src/lib/empenho-ne-parse';

test.describe('Parser — Nota de Empenho (ComprasNet)', () => {
  test('lê número, data, total global e itens com valor na linha', () => {
    const fixture = join(process.cwd(), 'src/lib/fixtures/ne-2026NE000271.lines.txt');
    const lines = readFileSync(fixture, 'utf8').split(/\r?\n/);
    const parsed = parseEmpenhoNeLines(lines, 'NE_733100_2026NE000271_v002.pdf');

    expect(parsed.number).toBe('2026NE000271');
    expect(parsed.issue_date).toBe('2026-08-28');
    expect(parsed.declared_total).toBeCloseTo(110_099.75, 2);
    expect(parsed.items.length).toBeGreaterThan(0);

    for (const item of parsed.items) {
      expect(item.description.length).toBeGreaterThan(5);
      expect(item.quantity).toBeGreaterThan(0);
      expect(item.unit_price).toBeGreaterThan(0);
    }

    const sum = sumEmpenhoItems(parsed.items);
    expect(sum).toBeGreaterThan(0);
    expect(sum).toBeLessThanOrEqual(parsed.declared_total + 0.01);
    // A NE fecha o cabeçalho, mas a lista ainda não soma o global — a IA é só oferecida, não chamada sozinha.
    expect(shouldUseEmpenhoAi(parsed, lines.join('\n'))).toEqual({ use: true, reason: 'mismatch' });
  });

  test('pede IA quando o parse falha, está vazio ou o total não fecha', () => {
    expect(shouldUseEmpenhoAi(null, 'texto qualquer').use).toBe(true);
    expect(shouldUseEmpenhoAi(null, '').reason).toBe('sem_texto');
    expect(shouldUseEmpenhoAi({
      year: '2026',
      type: 'NE',
      number: '',
      ug_emitente: '',
      favorecido: '',
      processo: '',
      licitacao: '',
      issue_date: '',
      ptres: '',
      fonte: '',
      natureza: '',
      ugr: '',
      plano_interno: '',
      delivery_location: '',
      complementary_info: '',
      declared_total: 0,
      items: [],
    }, 'Nota de Empenho sem itens').reason).toBe('empty');
    expect(shouldUseEmpenhoAi({
      year: '2026',
      type: 'NE',
      number: '2026NE000001',
      ug_emitente: '',
      favorecido: '',
      processo: '',
      licitacao: '',
      issue_date: '2026-08-28',
      ptres: '',
      fonte: '',
      natureza: '',
      ugr: '',
      plano_interno: '',
      delivery_location: '',
      complementary_info: '',
      declared_total: 1000,
      items: [{ description: 'Item', quantity: 1, unit_price: 10 }],
    }, 'Nota de Empenho 1000').reason).toBe('mismatch');
  });
});
