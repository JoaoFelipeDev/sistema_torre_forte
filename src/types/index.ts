export type UserRole = 'gestor' | 'cliente' | 'credenciado';
export type AssetStatus = 'ativo' | 'inativo' | 'em_manutencao' | 'bloqueado' | 'vendido';
export type ContractStatus = 'ativo' | 'encerrado' | 'suspenso' | 'em_renovacao';

export type ContractObjective = 'servico' | 'material' | 'misto' | 'outro';
export type OsStatus =
  | 'aberta'
  | 'em_analise'
  | 'aguardando_diagnostico'
  | 'aguardando_orcamento'
  | 'aguardando_aprovacao'
  | 'aguardando_liberacao'
  | 'aprovada'
  | 'em_execucao'
  | 'aguardando_confirmacao_cliente'
  | 'finalizada'
  | 'faturada'
  | 'aguardando_validacao_pagamento'
  | 'paga'
  | 'cancelada'
  | 'reprovada';
export type BudgetStatus = 'pendente' | 'aprovado' | 'reprovado' | 'ajuste_solicitado';
export type CredenciadoType = 'oficina_mecanica' | 'empresa_nautica' | 'estaleiro' | 'prestador';
export type MaintenanceType = 'preventiva' | 'corretiva' | 'outros';
export type AssetType = 'veiculo' | 'embarcacao';
export type PreventiveAssetType = 'veiculo' | 'embarcacao' | 'maquina' | 'aeronave';
export type PreventiveIntervalType = 'km' | 'horas' | 'dias';

export type FinancialTransactionType =
  | 'empenho'
  | 'estorno_empenho'
  | 'execucao'
  | 'faturamento'
  | 'pagamento'
  | 'cancelamento';

export interface ClientSummary {
  id: string;
  razao_social: string;
}

export interface NearbyWorkshop {
  id: string;
  name: string;
  city?: string | null;
  state?: string | null;
  phone?: string | null;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  kind: 'rede' | 'planilha';
  already_partner: boolean;
  distanceKm?: number | null;
}

export interface IndicatedWorkshop {
  id: string;
  name: string;
  phone?: string | null;
  city?: string | null;
  state?: string | null;
  kind: 'rede' | 'planilha';
}

export interface Profile {
  id: string;
  role: UserRole;
  full_name: string;
  email: string;
  phone?: string;
  client_id?: string;
  credenciado_id?: string;
  active: boolean;
  created_at: string;
}

export interface Client {
  id: string;
  razao_social: string;
  cnpj?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  contact_name?: string;
  status: string;
  notes?: string;
  latitude?: number | null;
  longitude?: number | null;
  see_nearby_credenciados?: boolean;
  nearby_radius_km?: number;
  nearby_cities?: string[];
  /** Dados da Receita Federal (Cartão CNPJ) — todos opcionais */
  nome_fantasia?: string | null;
  porte?: string | null;
  natureza_juridica?: string | null;
  cnae_principal?: string | null;
  cnaes_secundarios?: string | null;
  cep?: string | null;
  opening_date?: string | null;
  situacao_cadastral?: string | null;
  situacao_cadastral_data?: string | null;
  situacao_cadastral_motivo?: string | null;
  situacao_especial?: string | null;
  situacao_especial_data?: string | null;
  ente_federativo_responsavel?: string | null;
  created_at: string;
}

export interface Contract {
  id: string;
  contract_number: string;
  client_id: string;
  start_date: string;
  end_date: string;
  total_value: number;
  committed_value: number;
  executed_value: number;
  invoiced_value: number;
  paid_value: number;
  available_balance?: number;
  block_overdraft?: boolean;
  /** Prazo de recebimento do contrato (dias), ex.: 20 Marinha */
  payment_term_days?: number;
  /** @deprecated Pagamento da oficina usa payment_days_after_close no credenciado */
  credenciado_payment_buffer_days?: number;
  /** Desconto da licitação (%). @deprecated Preferir parts/services_discount_percent */
  contractual_discount_percent?: number;
  /** Desconto % em peças na cotação (contrato). Oficina não edita. */
  parts_discount_percent?: number;
  /** Desconto % em serviços e M.O. na cotação. Oficina não edita. */
  services_discount_percent?: number;
  /** Destinatário retém impostos federais na NF */
  tax_withholding?: boolean;
  /** Alvo do contrato para relatórios (serviço, material, misto) */
  contract_objective?: ContractObjective;
  /** Detalhamento do objetivo, ex.: manutenção de aeronaves */
  objective_description?: string | null;
  cost_center?: string;
  status: ContractStatus;
  notes?: string;
  attachment_url?: string | null;
  created_at: string;
  clients?: Client;
}

export interface CommitmentNoteItem {
  id?: string;
  commitment_note_id?: string;
  description: string;
  quantity: number;
  unit_price: number;
  total_price?: number;
  sort_order?: number;
}

export interface CommitmentNote {
  id: string;
  contract_id: string;
  year: number;
  type: string;
  number: string;
  ug_emitente?: string | null;
  favorecido?: string | null;
  processo?: string | null;
  licitacao?: string | null;
  issue_date: string;
  validity_date?: string | null;
  ptres?: string | null;
  fonte?: string | null;
  natureza?: string | null;
  ugr?: string | null;
  plano_interno?: string | null;
  delivery_location?: string | null;
  complementary_info?: string | null;
  total_value: number;
  pdf_url?: string | null;
  created_by: string;
  created_at: string;
  commitment_note_items?: CommitmentNoteItem[];
}

export interface RegisterCommitmentNoteResult {
  success: boolean;
  commitment_note_id: string;
  total_value: number;
  committed_value: number;
}

export type UpdateCommitmentNoteResult = RegisterCommitmentNoteResult;

export interface FinancialTransaction {
  id: string;
  contract_id: string;
  budget_id?: string;
  service_order_id?: string;
  commitment_note_id?: string;
  transaction_type: FinancialTransactionType;
  amount: number;
  balance_before: number;
  balance_after: number;
  created_by: string;
  notes?: string;
  created_at: string;
}

export interface ContractFinancialSnapshot {
  total: number;
  committed: number;
  executed: number;
  invoiced: number;
  paid: number;
  /** @deprecated Use executionBalance — mantido por compatibilidade */
  availableBalance: number;
  /** Saldo para execução: empenhado − executado */
  executionBalance: number;
  /** Saldo do contrato: contratado − executado */
  contractRemaining: number;
  pctCommitted: number;
  pctExecuted: number;
  /** Percentual do contratado já executado (base para alertas) */
  pctContractUsed: number;
}

export interface ApproveBudgetResult {
  success: boolean;
  balance_before: number;
  balance_after: number;
  amount: number;
}

export interface Credenciado {
  id: string;
  razao_social: string;
  cnpj?: string;
  type: CredenciadoType;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  contact_name?: string;
  specialties?: string;
  status: string;
  notes?: string;
  created_at: string;
  latitude?: number | null;
  longitude?: number | null;
  payment_methods?: string;
  pix_key?: string;
  bank_name?: string;
  bank_agency?: string;
  bank_account?: string;
  bank_account_type?: string;
  torre_fee_percent?: number;
  payment_days_after_close?: 15 | 30 | 45 | 60;
  cadastro_fee?: number;
  parts_discount_percent?: number;
  services_discount_percent?: number;
  simples_nacional?: boolean;
  tax_withholding_percent?: number;
  agreement_accepted_at?: string | null;
  agreement_accepted_by?: string | null;
}

export interface Vehicle {
  id: string;
  client_id: string;
  contract_id?: string;
  plate: string;
  renavam?: string;
  chassis?: string;
  brand: string;
  model: string;
  year?: number;
  fuel_type?: string;
  current_km: number;
  tank_capacity_liters?: number | null;
  vehicle_type?: string;
  cost_center?: string;
  responsible_unit?: string;
  responsible_person?: string;
  status: AssetStatus;
  notes?: string;
  photo_path?: string | null;
  created_at: string;
  clients?: Client;
}

export interface Vessel {
  id: string;
  client_id: string;
  contract_id?: string;
  name: string;
  registration_number?: string;
  vessel_type: string;
  employment_type?: string | null;
  operation_area?: string | null;
  manufacturer?: string;
  model?: string;
  year?: number;
  motorization?: string;
  hour_meter: number;
  contract_hour_meter?: number | null;
  tank_capacity_liters?: number | null;
  capacity?: string;
  operation_location?: string;
  length_total_m?: number | null;
  beam_m?: number | null;
  depth_m?: number | null;
  draft_m?: number | null;
  endurance?: string | null;
  range_text?: string | null;
  max_speed_knots?: number | null;
  hull_material?: string | null;
  armament?: string | null;
  engine_count?: number | null;
  engine_power_hp?: number | null;
  propeller_count?: number | null;
  cargo_type?: string | null;
  crew_count?: number | null;
  passenger_capacity?: number | null;
  responsible_person?: string;
  status: AssetStatus;
  notes?: string;
  photo_path?: string | null;
  created_at: string;
  clients?: Client;
  engines?: VesselEngine[];
}

export interface VesselEngine {
  id: string;
  vessel_id: string;
  name: string;
  manufacturer?: string | null;
  model?: string | null;
  power_hp?: number | null;
  serial_number?: string | null;
  fuel_type?: string | null;
  contract_hour_meter: number;
  hour_meter: number;
  notes?: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Machine {
  id: string;
  client_id: string;
  contract_id?: string;
  name: string;
  machine_type: string;
  brand?: string;
  model?: string;
  year?: number;
  plate?: string;
  chassis?: string;
  serial_number?: string;
  fuel_type?: string;
  engine_power_hp?: number | null;
  load_capacity_kg?: number | null;
  current_hours?: number;
  current_km?: number;
  cost_center?: string;
  responsible_unit?: string;
  responsible_person?: string;
  status: AssetStatus;
  notes?: string;
  created_at: string;
  clients?: Client;
}

export interface Aircraft {
  id: string;
  client_id: string;
  contract_id?: string;
  registration: string;
  aircraft_type: string;
  manufacturer?: string;
  model?: string;
  year?: number;
  serial_number?: string;
  engine_type?: string;
  flight_hours?: number;
  passenger_capacity?: number | null;
  cargo_capacity_kg?: number | null;
  max_takeoff_weight_kg?: number | null;
  cruise_speed_kt?: number | null;
  range_nm?: number | null;
  base_location?: string;
  responsible_person?: string;
  status: AssetStatus;
  notes?: string;
  created_at: string;
  clients?: Client;
}

export type OsAttachmentCategory =
  | 'diagnostico'
  | 'execucao'
  | 'finalizacao'
  | 'nota_fiscal'
  | 'comprovante_pagamento'
  | 'outro';

export type CredenciadoDocCategory =
  | 'contrato_social'
  | 'cnpj'
  | 'alvara'
  | 'certificado'
  | 'certidao_trabalhista'
  | 'certidao_iss'
  | 'certidao_icms'
  | 'cnh'
  | 'contrato'
  | 'termo_adesao'
  | 'outro';

export type ClientDocCategory =
  | 'contrato'
  | 'cnpj'
  | 'procuracao'
  | 'certidao_trabalhista'
  | 'certidao_procuradoria'
  | 'certidao_positiva'
  | 'certidao_iss'
  | 'certidao_icms'
  | 'alvara'
  | 'cnh'
  | 'certificado'
  | 'outro';

export type ContractDocCategory = 'contrato' | 'aditivo' | 'termo' | 'anexo' | 'outro';

export interface ContractAttachment {
  id: string;
  contract_id: string;
  file_path: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  category: ContractDocCategory;
  caption?: string | null;
  uploaded_by: string;
  created_at: string;
}

export interface ClientAttachment {
  id: string;
  client_id: string;
  file_path: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  category: ClientDocCategory;
  caption?: string | null;
  uploaded_by: string;
  created_at: string;
}

export interface CredenciadoAttachment {
  id: string;
  credenciado_id: string;
  file_path: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  category: CredenciadoDocCategory;
  caption?: string | null;
  uploaded_by: string;
  created_at: string;
}

export interface ServiceOrderAttachment {
  id: string;
  service_order_id: string;
  file_path: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  category: OsAttachmentCategory;
  caption?: string | null;
  uploaded_by: string;
  created_at: string;
}

export interface ServiceOrder {
  id: string;
  os_number: string;
  client_id: string;
  contract_id: string;
  asset_type: AssetType;
  vehicle_id?: string;
  vessel_id?: string;
  credenciado_id?: string;
  maintenance_type: MaintenanceType;
  title: string;
  description?: string;
  diagnosis?: string;
  proposal_suggestions?: {
    items: Array<{
      item_type: 'peca' | 'servico' | 'mao_de_obra';
      description: string;
      quantity: number;
      unit_price: number;
      brand?: string | null;
      origin?: 'original' | 'genuino' | null;
      confidence?: number;
    }>;
    notes_suggestion?: string | null;
  } | null;
  proposal_suggestions_hash?: string | null;
  proposal_suggestions_at?: string | null;
  proposal_suggestions_source?: string | null;
  approved_value: number;
  status: OsStatus;
  priority: string;
  opened_at: string;
  approved_at?: string;
  execution_deadline?: string;
  released_at?: string;
  started_at?: string;
  finished_at?: string;
  invoiced_at?: string;
  paid_at?: string;
  payment_method?: string | null;
  payment_reference?: string | null;
  payment_notes?: string | null;
  paid_by?: string | null;
  invoice_number?: string | null;
  invoice_submitted_at?: string | null;
  invoice_submitted_by?: string | null;
  client_service_confirmed_at?: string | null;
  client_service_confirmed_by?: string | null;
  client_payment_submitted_at?: string | null;
  client_payment_submitted_by?: string | null;
  client_paid_at?: string | null;
  client_payment_method?: string | null;
  client_payment_reference?: string | null;
  client_payment_notes?: string | null;
  client_payment_rejected_at?: string | null;
  client_payment_rejected_reason?: string | null;
  /** Previsão de pagamento à oficina (fechamento do mês + prazo do credenciado) */
  payment_due_date?: string | null;
  notes?: string;
  created_at: string;
  preventive_plan_id?: string | null;
  approved_budget_id?: string | null;
  meter_at_open?: number | null;
  meter_at_completion?: number | null;
  completion_due_date?: string | null;
  indicated_workshop?: IndicatedWorkshop | null;
  clients?: Client;
  contracts?: Contract;
  credenciados?: Credenciado;
  vehicles?: Vehicle;
  vessels?: Vessel;
  preventive_plans?: Pick<PreventivePlan, 'id' | 'title' | 'interval_type' | 'interval_value' | 'next_due_value' | 'next_due_date'>;
}

export interface Budget {
  id: string;
  service_order_id: string;
  credenciado_id: string;
  total_parts: number;
  total_services: number;
  total_labor: number;
  total_value: number;
  status: BudgetStatus;
  rejection_reason?: string;
  adjustment_notes?: string;
  submitted_at: string;
  reviewed_at?: string;
  notes?: string;
  delivery_days?: number | null;
  valid_until?: string | null;
  start_forecast?: string | null;
  contractual_discount_percent?: number;
  created_at: string;
  credenciados?: Credenciado;
  service_orders?: ServiceOrder;
}

export interface FuelStation {
  id: string;
  name: string;
  cnpj?: string;
  supplier_type: string;
  fuel_types: string[];
  address?: string;
  city?: string;
  state?: string;
  phone?: string;
  contact_name?: string;
  email?: string;
  status: string;
  notes?: string;
  created_at: string;
  updated_at?: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface BudgetItem {
  id: string;
  budget_id: string;
  item_type: 'peca' | 'servico' | 'mao_de_obra';
  description: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  sku?: string | null;
  brand?: string | null;
  category?: string | null;
  origin?: string | null;
  discount_percent?: number;
  labor_minutes?: number | null;
  hourly_rate?: number | null;
  warranty_months?: number | null;
  warranty_km?: number | null;
  created_at: string;
}

export type CatalogItemKind = 'produto' | 'servico';

export interface CatalogItem {
  id: string;
  kind: CatalogItemKind;
  name: string;
  description?: string | null;
  unit: string;
  default_price: number;
  active: boolean;
  created_at: string;
  updated_at?: string;
}

export type DirectOrderStatus =
  | 'rascunho'
  | 'orcamento_enviado'
  | 'aprovado'
  | 'recusado'
  | 'em_execucao'
  | 'concluido'
  | 'pago';

export interface DirectOrderItem {
  id: string;
  direct_order_id: string;
  catalog_item_id?: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  sort_order: number;
  created_at?: string;
}

export interface DirectOrder {
  id: string;
  order_number: string;
  client_id?: string | null;
  client_name?: string | null;
  client_phone?: string | null;
  status: DirectOrderStatus;
  quote_valid_until?: string | null;
  discount_amount: number;
  subtotal: number;
  total: number;
  notes?: string | null;
  payment_method?: string | null;
  paid_at?: string | null;
  created_at: string;
  updated_at?: string;
  direct_order_items?: DirectOrderItem[];
  receipts?: Receipt[];
  clients?: { razao_social: string; phone?: string | null };
}

export interface Receipt {
  id: string;
  receipt_number: string;
  direct_order_id: string;
  amount: number;
  payment_method?: string | null;
  payment_date: string;
  notes?: string | null;
  created_at: string;
}

export interface Appointment {
  id: string;
  title: string;
  description?: string | null;
  starts_at: string;
  ends_at?: string | null;
  all_day: boolean;
  location?: string | null;
  client_id?: string | null;
  direct_order_id?: string | null;
  service_order_id?: string | null;
  remind_minutes_before: number;
  reminded_at?: string | null;
  completed_at?: string | null;
  created_at: string;
  updated_at?: string;
  clients?: { razao_social: string };
}

export type ExpenseStatus = 'pendente' | 'paga';

export interface ExpenseSeries {
  id: string;
  description: string;
  category: string;
  supplier?: string | null;
  payment_method?: string | null;
  installment_amount: number;
  installment_count: number;
  first_due_date: string;
  created_at: string;
  updated_at?: string;
}

export interface BusinessExpense {
  id: string;
  category: string;
  description?: string | null;
  amount: number;
  expense_date: string;
  payment_method?: string | null;
  supplier?: string | null;
  series_id?: string | null;
  installment_number?: number | null;
  status: ExpenseStatus;
  paid_at?: string | null;
  paid_notes?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface PreventivePlan {
  id: string;
  client_id: string;
  asset_type: PreventiveAssetType;
  vehicle_id?: string | null;
  vessel_id?: string | null;
  machine_id?: string | null;
  aircraft_id?: string | null;
  title: string;
  description?: string | null;
  interval_type: PreventiveIntervalType;
  interval_value: number;
  last_done_value?: number | null;
  last_done_date?: string | null;
  next_due_value?: number | null;
  next_due_date?: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
  clients?: ClientSummary;
  vehicles?: Pick<Vehicle, 'plate' | 'brand' | 'model' | 'current_km' | 'contract_id'>;
  vessels?: Pick<Vessel, 'name' | 'vessel_type' | 'hour_meter' | 'contract_id'>;
  machines?: Pick<Machine, 'name' | 'machine_type' | 'current_hours' | 'current_km' | 'contract_id'>;
  aircraft?: Pick<Aircraft, 'registration' | 'aircraft_type' | 'flight_hours' | 'contract_id'>;
}

export type ProspeccaoLeadStatus =
  | 'novo'
  | 'contatado'
  | 'em_conversa'
  | 'interessado'
  | 'recusou'
  | 'pronto_cadastro'
  | 'credenciado'
  | 'invalido';

export type ProspeccaoChannel = 'email' | 'whatsapp';
export type ProspeccaoCampaignStatus = 'draft' | 'running' | 'paused' | 'completed' | 'cancelled';
export type ProspeccaoTargetStatus = 'pending' | 'sending' | 'sent' | 'failed' | 'skipped' | 'replied';

export interface ProspeccaoLead {
  id: string;
  fantasia?: string | null;
  razao_social?: string | null;
  cnpj?: string | null;
  inscricao_estadual?: string | null;
  email?: string | null;
  phone?: string | null;
  mobile?: string | null;
  address?: string | null;
  address_number?: string | null;
  neighborhood?: string | null;
  zip?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  source: string;
  status: ProspeccaoLeadStatus;
  notes?: string | null;
  ai_enabled: boolean;
  taken_over_at?: string | null;
  taken_over_by?: string | null;
  credenciado_id?: string | null;
  last_contacted_at?: string | null;
  is_sandbox: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProspeccaoAudienceFilter {
  states: string[];
  city?: string | null;
  cities?: string[];
}

export interface ProspeccaoCampaign {
  id: string;
  name: string;
  channel: ProspeccaoChannel;
  subject?: string | null;
  body: string;
  variations: string[];
  status: ProspeccaoCampaignStatus;
  hour_start: string;
  hour_end: string;
  weekdays: number[];
  daily_limit: number;
  audience_filter?: ProspeccaoAudienceFilter;
  created_by?: string | null;
  started_at?: string | null;
  paused_at?: string | null;
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProspeccaoCampaignTarget {
  id: string;
  campaign_id: string;
  lead_id: string;
  status: ProspeccaoTargetStatus;
  error_message?: string | null;
  sent_at?: string | null;
  created_at: string;
  prospeccao_leads?: Pick<ProspeccaoLead, 'id' | 'fantasia' | 'email' | 'mobile' | 'phone' | 'city' | 'state' | 'status'>;
}

export interface ProspeccaoMessage {
  id: string;
  lead_id: string;
  campaign_id?: string | null;
  channel: ProspeccaoChannel;
  direction: 'outbound' | 'inbound';
  body: string;
  generated_by: 'ia' | 'gestor' | 'sistema';
  created_by?: string | null;
  created_at: string;
}

export interface ProspeccaoSettings {
  id: string;
  zapi_instance_id?: string | null;
  zapi_token?: string | null;
  zapi_client_token?: string | null;
  email_from: string;
  email_reply_to?: string | null;
  resend_api_key?: string | null;
  anthropic_api_key?: string | null;
  ai_prompt: string;
  daily_email_limit: number;
  daily_whatsapp_limit: number;
  delay_min_seconds: number;
  delay_max_seconds: number;
  lgpd_accepted_at?: string | null;
  lgpd_accepted_by?: string | null;
  updated_at: string;
}

export type InspectionItemStatus = 'ok' | 'nok' | 'na';
export type InspectionFinalResult = 'aprovada' | 'aprovada_ressalvas' | 'reprovada';
export type InspectionRecordStatus = 'rascunho' | 'finalizada';

export interface VesselInspectionItem {
  id: string;
  inspection_id: string;
  category_key: string;
  category_label: string;
  item_key: string;
  item_label: string;
  sort_order: number;
  status: InspectionItemStatus | null;
  observation?: string | null;
  photo_path?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface VesselInspection {
  id: string;
  vessel_id: string;
  inspector_id?: string | null;
  inspector_name: string;
  inspection_date: string;
  inspection_time: string;
  location?: string | null;
  hour_meter?: number | null;
  previous_inspection_date?: string | null;
  vessel_name: string;
  registration_number?: string | null;
  vessel_type?: string | null;
  owner_name?: string | null;
  status: InspectionRecordStatus;
  final_result?: InspectionFinalResult | null;
  general_observation?: string | null;
  finalized_at?: string | null;
  created_at: string;
  updated_at?: string;
  vessels?: Pick<Vessel, 'id' | 'name' | 'registration_number' | 'vessel_type'>;
  vessel_inspection_items?: VesselInspectionItem[];
}
