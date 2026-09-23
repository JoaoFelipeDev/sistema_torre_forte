import type { InspectionFinalResult, InspectionItemStatus, InspectionRecordStatus } from '../types';

export const INSPECTION_ITEM_STATUSES: InspectionItemStatus[] = ['ok', 'nok', 'na'];

export const INSPECTION_RESULTS: InspectionFinalResult[] = ['aprovada', 'aprovada_ressalvas', 'reprovada'];

export const INSPECTION_STATUSES: InspectionRecordStatus[] = ['rascunho', 'finalizada'];

export const VESSEL_INSPECTION_CATEGORIES = [
  { key: 'documentacao', label: 'Documentação' },
  { key: 'seguranca', label: 'Segurança' },
  { key: 'casco', label: 'Casco e estrutura' },
  { key: 'motor', label: 'Motor e sistema mecânico' },
  { key: 'eletrica', label: 'Elétrica e navegação' },
  { key: 'combustivel', label: 'Combustível' },
  { key: 'comandos', label: 'Comandos e navegação' },
] as const;

export type InspectionCategoryKey = (typeof VESSEL_INSPECTION_CATEGORIES)[number]['key'];

export interface InspectionTemplateItem {
  categoryKey: InspectionCategoryKey;
  categoryLabel: string;
  itemKey: string;
  itemLabel: string;
  sortOrder: number;
}

const TEMPLATE_ITEMS: Record<InspectionCategoryKey, string[]> = {
  documentacao: [
    'Documentação da embarcação válida',
    'Documentos do responsável/condutor',
    'Seguro, quando aplicável',
    'Licenças e certificados',
    'Lista de tripulantes/passageiros',
  ],
  seguranca: [
    'Coletes salva-vidas disponíveis e em boas condições',
    'Extintores dentro da validade e acessíveis',
    'Boia circular',
    'Kit de primeiros socorros',
    'Sinalizadores',
    'Lanterna',
    'Apito',
    'Rádio/equipamento de comunicação',
    'EPIs necessários',
  ],
  casco: [
    'Casco sem danos aparentes',
    'Convés em boas condições',
    'Guarda-corpos/corrimãos',
    'Escotilhas em condições adequadas',
    'Compartimentos estanques',
    'Ausência de vazamentos',
    'Drenos e bombas de porão funcionando',
  ],
  motor: [
    'Nível de óleo',
    'Nível de combustível',
    'Sistema de arrefecimento',
    'Correias e mangueiras',
    'Bateria',
    'Ausência de vazamentos',
    'Funcionamento do motor',
    'Sistema de transmissão',
    'Hélice/eixo',
  ],
  eletrica: [
    'Painel elétrico',
    'Luzes de navegação',
    'Buzina',
    'GPS',
    'Sonar/ecobatímetro',
    'Rádio VHF',
    'Bateria/carga',
    'Fusíveis/disjuntores',
  ],
  combustivel: [
    'Nível de combustível adequado',
    'Tanque sem vazamentos',
    'Mangueiras e conexões',
    'Filtro de combustível',
    'Tampa do tanque',
  ],
  comandos: [
    'Sistema de direção',
    'Acelerador',
    'Marcha à frente/ré',
    'Trim, quando aplicável',
    'Âncora',
    'Cabo/corrente',
    'Guincho, quando aplicável',
  ],
};

function slugify(label: string, index: number): string {
  const base = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40);
  return `${base || 'item'}_${index + 1}`;
}

export const VESSEL_INSPECTION_TEMPLATE: InspectionTemplateItem[] = VESSEL_INSPECTION_CATEGORIES.flatMap((category) =>
  TEMPLATE_ITEMS[category.key].map((label, index) => ({
    categoryKey: category.key,
    categoryLabel: category.label,
    itemKey: `${category.key}_${slugify(label, index)}`,
    itemLabel: label,
    sortOrder: index,
  })),
);

export const INSPECTION_STATUS_LABELS: Record<InspectionItemStatus, string> = {
  ok: 'OK',
  nok: 'NOK',
  na: 'N/A',
};

export const INSPECTION_RESULT_LABELS: Record<InspectionFinalResult, string> = {
  aprovada: 'Aprovada para operação',
  aprovada_ressalvas: 'Aprovada com ressalvas',
  reprovada: 'Reprovada',
};

export const INSPECTION_RECORD_STATUS_LABELS: Record<InspectionRecordStatus, string> = {
  rascunho: 'Rascunho',
  finalizada: 'Finalizada',
};

export interface InspectionItemDraft {
  itemKey: string;
  status: InspectionItemStatus | null;
  observation: string;
}

export interface InspectionHeaderDraft {
  vessel_id: string;
  inspection_date: string;
  inspection_time: string;
  location: string;
  inspector_name: string;
  hour_meter: number | null;
  final_result: InspectionFinalResult | null;
  general_observation: string;
}

export function countNokItems(items: Array<{ status?: string | null }>): number {
  return items.filter((item) => item.status === 'nok').length;
}

export function validateInspectionDraft(header: InspectionHeaderDraft): string[] {
  const errors: string[] = [];
  if (!header.vessel_id) errors.push('Selecione a embarcação.');
  if (!header.inspection_date) errors.push('Informe a data da inspeção.');
  if (!header.inspection_time) errors.push('Informe o horário da inspeção.');
  if (!header.location.trim()) errors.push('Informe o local da inspeção.');
  if (!header.inspector_name.trim()) errors.push('Informe o responsável pela inspeção.');
  return errors;
}

export function validateInspectionForFinalize(
  header: InspectionHeaderDraft,
  items: InspectionItemDraft[],
): string[] {
  const errors = validateInspectionDraft(header);
  if (!header.final_result) errors.push('Informe o resultado final da inspeção.');

  const missing = items.filter((item) => !item.status);
  if (missing.length > 0) {
    errors.push(`Todos os itens precisam de status. Faltam ${missing.length}.`);
  }

  const nokWithoutObservation = items.filter(
    (item) => item.status === 'nok' && !item.observation.trim(),
  );
  if (nokWithoutObservation.length > 0) {
    errors.push(`Itens NOK exigem observação. Faltam ${nokWithoutObservation.length}.`);
  }

  return errors;
}

export function groupItemsByCategory<T extends { category_key?: string; categoryKey?: string }>(
  items: T[],
): { key: string; label: string; items: T[] }[] {
  return VESSEL_INSPECTION_CATEGORIES.map((category) => ({
    key: category.key,
    label: category.label,
    items: items.filter((item) => (item.category_key ?? item.categoryKey) === category.key),
  })).filter((group) => group.items.length > 0);
}
