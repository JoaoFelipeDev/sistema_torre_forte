import {
  Anchor,
  BarChart3,
  Bell,
  Car,
  CheckCircle2,
  ClipboardList,
  FileText,
  Fuel,
  Lock,
  Map,
  Plane,
  Search,
  ShieldCheck,
  Stethoscope,
  Truck,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';

export const NAV_LINKS = [
  { label: 'Início', href: '#inicio' },
  { label: 'Soluções', href: '#solucoes' },
  { label: 'Fluxo', href: '#fluxo' },
  { label: 'Resultados', href: '#resultados' },
  { label: 'Contato', href: '#contato' },
];

export const HERO = {
  eyebrow: 'Manutenção de frotas e embarcações',
  lines: ['Controle total.', 'Gestão inteligente.'],
  copy:
    'Veículos, embarcações, máquinas e aeronaves em um só painel — com ordens de serviço, orçamentos, fotos e saldo do contrato atualizados em tempo real.',
};

export const PILLARS = [
  {
    icon: ClipboardList,
    title: 'Chamados',
    text: 'Abra OS digitais, anexe fotos e acompanhe o status até a finalização.',
  },
  {
    icon: Wallet,
    title: 'Contrato',
    text: 'Empenhado, executado, faturado, pago e saldo disponível — com abatimento automático.',
  },
  {
    icon: Wrench,
    title: 'Preventiva',
    text: 'Planos por km, horas ou dias com abertura assistida de manutenção.',
  },
  {
    icon: ShieldCheck,
    title: 'Auditoria',
    text: 'Permissões por perfil, logs completos e rastreabilidade de cada ação.',
  },
];

export const SOLUTIONS = [
  {
    icon: Wallet,
    title: 'Contratos e financeiro',
    text: 'Valor global, empenho, execução, fatura e pagamento. Cada orçamento aprovado abate o saldo do contrato na hora.',
  },
  {
    icon: Car,
    title: 'Frota mista',
    text: 'Veículos, embarcações, máquinas/caminhões e aeronaves com histórico completo por ativo e vínculo ao cliente.',
  },
  {
    icon: ClipboardList,
    title: 'Ordens de serviço',
    text: 'Numeração automática, status em tempo real, anexos, diagnóstico, peças e mão de obra no mesmo fluxo.',
  },
  {
    icon: Wrench,
    title: 'Manutenção preventiva',
    text: 'Programação por tempo, quilometragem ou horímetro — com alertas e abertura de chamado assistida.',
  },
  {
    icon: Fuel,
    title: 'Abastecimentos e postos',
    text: 'Registre litros, postos e consumo vinculados ao cliente e ao ativo da frota.',
  },
  {
    icon: BarChart3,
    title: 'Dashboards e relatórios',
    text: 'Indicadores operacionais e financeiros, exportações e mapa da rede credenciada.',
  },
];

export const WORKFLOW = [
  { n: '01', title: 'Solicitação', desc: 'Cliente ou gestor abre o chamado de manutenção no sistema.', icon: FileText },
  { n: '02', title: 'Triagem', desc: 'Gestor analisa o ativo e encaminha aos credenciados ideais.', icon: Search },
  { n: '03', title: 'Diagnóstico', desc: 'Credenciado registra laudo, fotos, peças e mão de obra.', icon: Stethoscope },
  { n: '04', title: 'Orçamento', desc: 'Propostas entram em cotação para escolha do cliente.', icon: ClipboardList },
  { n: '05', title: 'Aprovação', desc: 'Cliente aprova conforme as regras do contrato.', icon: CheckCircle2 },
  { n: '06', title: 'Abatimento', desc: 'Valor aprovado atualiza o saldo e o dashboard na hora.', icon: Wallet },
  { n: '07', title: 'Execução', desc: 'Credenciado executa o serviço e atualiza o status em campo.', icon: Wrench },
  { n: '08', title: 'Finalização', desc: 'Fotos finais, nota fiscal e histórico permanente do ativo.', icon: FileText },
  { n: '09', title: 'Rastreabilidade', desc: 'Relatórios, auditoria e KPIs disponíveis a qualquer momento.', icon: ShieldCheck },
];

export const STATS = [
  { icon: Users, prefix: '', value: 3, suffix: '', label: 'Perfis: gestor, cliente e credenciado' },
  { icon: Truck, prefix: '', value: 4, suffix: '', label: 'Tipos de ativo na mesma frota' },
  { icon: ClipboardList, prefix: '', value: 9, suffix: '', label: 'Etapas do fluxo de manutenção' },
  { icon: ShieldCheck, prefix: '', value: 100, suffix: '%', label: 'Ações relevantes auditadas' },
];

export const CLOSING_PERKS = [
  'Frota terrestre e náutica no mesmo contrato',
  'Rede credenciada com propostas e NF no fluxo',
  'Saldo do contrato debitado na aprovação do orçamento',
  'Anexos, notificações e permissões por perfil (RLS)',
];

export const FOOTER_SOLUTIONS = [
  'Contratos e financeiro',
  'Frota mista',
  'Ordens de serviço',
  'Preventiva',
  'Abastecimentos',
  'Relatórios e auditoria',
];

export const ASSET_TYPES = [
  { icon: Car, label: 'Veículos' },
  { icon: Anchor, label: 'Embarcações' },
  { icon: Truck, label: 'Máquinas' },
  { icon: Plane, label: 'Aeronaves' },
];

export const SECURITY = [
  { icon: Lock, title: 'Permissões por perfil', desc: 'Cada usuário vê só o que sua função permite — cliente, credenciado e gestor separados.' },
  { icon: ShieldCheck, title: 'Auditoria completa', desc: 'Logs com usuário, data, hora e registro anterior/novo em ações relevantes.' },
  { icon: Bell, title: 'Notificações', desc: 'Chamado aberto, orçamento, liberação, NF e alertas de contrato/preventiva.' },
  { icon: Map, title: 'Rede credenciada', desc: 'Mapa e proximidade para encaminhar solicitações aos prestadores certos.' },
];
