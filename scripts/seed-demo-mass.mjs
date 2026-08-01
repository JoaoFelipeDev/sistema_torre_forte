/**
 * Torre Forte — Seed de simulação (massa de demo)
 *
 * Cria:
 * - 4 clientes com contratos, frota e chamados abertos
 * - 12 credenciados geolocalizados (mapa / proximidade)
 * - 4 usuários cliente + 12 usuários credenciado (senha padrão)
 *
 * Requer SUPABASE_SERVICE_ROLE_KEY no .env (Dashboard → Settings → API → service_role)
 *
 * Uso:
 *   node scripts/seed-demo-mass.mjs
 *   node scripts/seed-demo-mass.mjs --reset-users   # recria senhas dos usuários demo
 */

import { createClient } from '@supabase/supabase-js';
import { readFileSync, existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? '123456';
const RESET_USERS = process.argv.includes('--reset-users');

function loadEnvFile() {
  const envPath = join(ROOT, '.env');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvFile();

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error(`
❌ Configure no .env:
   VITE_SUPABASE_URL=https://seu-projeto.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=sua-service-role-key

A service role key está em: Supabase Dashboard → Project Settings → API → service_role (secret)
`);
  process.exit(1);
}

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const CLIENTS = [
  {
    cnpj: '12.345.678/0001-01',
    razao_social: 'TransLog Transportes S/A',
    email: 'contato@translog.demo',
    city: 'São Paulo',
    state: 'SP',
    latitude: -23.5505,
    longitude: -46.6333,
    contact_name: 'Ana Transportes',
    contract_number: 'CTR-DEMO-001',
    total_value: 850_000,
    user: { email: 'sim.cliente1@torreforte.test', full_name: 'Ana — TransLog' },
    vehicles: [
      { plate: 'ABC1D23', brand: 'Volvo', model: 'FH 540', year: 2022, current_km: 142_000 },
      { plate: 'DEF4G56', brand: 'Mercedes', model: 'Actros', year: 2021, current_km: 198_500 },
      { plate: 'GHI7J89', brand: 'Scania', model: 'R450', year: 2023, current_km: 67_200 },
    ],
    openOs: { title: 'Revisão 150 mil km — frota rodoviária', description: 'Troca de filtros, óleo e revisão de freios.' },
  },
  {
    cnpj: '23.456.789/0001-02',
    razao_social: 'Nautilus Operações Marítimas Ltda',
    email: 'operacoes@nautilus.demo',
    city: 'Rio de Janeiro',
    state: 'RJ',
    latitude: -22.9068,
    longitude: -43.1729,
    contact_name: 'Carlos Náutico',
    contract_number: 'CTR-DEMO-002',
    total_value: 1_200_000,
    user: { email: 'sim.cliente2@torreforte.test', full_name: 'Carlos — Nautilus' },
    vessels: [
      { name: 'Nautilus VII', vessel_type: 'Lancha', hour_meter: 890 },
      { name: 'Nautilus IX', vessel_type: 'Balsa', hour_meter: 2_450 },
    ],
    openOs: { title: 'Manutenção motor principal — Nautilus VII', description: 'Ruído anormal no eixo. Diagnóstico completo.' },
  },
  {
    cnpj: '34.567.890/0001-03',
    razao_social: 'Terra Forte Construções e Mineração',
    email: 'frota@terraforte.demo',
    city: 'Belo Horizonte',
    state: 'MG',
    latitude: -19.9167,
    longitude: -43.9345,
    contact_name: 'Marina Construções',
    contract_number: 'CTR-DEMO-003',
    total_value: 620_000,
    user: { email: 'sim.cliente3@torreforte.test', full_name: 'Marina — Terra Forte' },
    machines: [
      { name: 'Escavadeira CAT 320', machine_type: 'Escavadeira', current_hours: 4_200 },
      { name: 'Rolo Compactador', machine_type: 'Compactador', current_hours: 1_850 },
    ],
    openOs: { title: 'Revisão escavadeira CAT — 4.500h', description: 'Preventiva por horímetro.' },
  },
  {
    cnpj: '45.678.901/0001-04',
    razao_social: 'Horizonte Aviação Executiva',
    email: 'manutencao@horizonte.demo',
    city: 'Brasília',
    state: 'DF',
    latitude: -15.7942,
    longitude: -47.8822,
    contact_name: 'Paulo Horizonte',
    contract_number: 'CTR-DEMO-004',
    total_value: 980_000,
    user: { email: 'sim.cliente4@torreforte.test', full_name: 'Paulo — Horizonte' },
    aircraft: [
      { registration: 'PR-HTZ', aircraft_type: 'Jato executivo', flight_hours: 1_240 },
      { registration: 'PR-HRZ', aircraft_type: 'Helicóptero', flight_hours: 680 },
    ],
    openOs: { title: 'Inspeção 100h — PR-HTZ', description: 'Checklist pós-voo estendido.' },
  },
];

const CREDENCIADOS = [
  { cnpj: '11.111.111/0001-01', razao_social: 'Oficina Central SP', type: 'oficina_mecanica', city: 'São Paulo', state: 'SP', lat: -23.5489, lng: -46.6388, email: 'sim.cred01@torreforte.test', full_name: 'João — Oficina Central SP' },
  { cnpj: '11.111.111/0001-02', razao_social: 'Mecânica Rápida Campinas', type: 'oficina_mecanica', city: 'Campinas', state: 'SP', lat: -22.9099, lng: -47.0626, email: 'sim.cred02@torreforte.test', full_name: 'Pedro — Mecânica Campinas' },
  { cnpj: '11.111.111/0001-03', razao_social: 'Auto Service Santos', type: 'oficina_mecanica', city: 'Santos', state: 'SP', lat: -23.9608, lng: -46.3336, email: 'sim.cred03@torreforte.test', full_name: 'Lucas — Auto Service Santos' },
  { cnpj: '22.222.222/0001-01', razao_social: 'Náutica Guanabara', type: 'empresa_nautica', city: 'Rio de Janeiro', state: 'RJ', lat: -22.8878, lng: -43.1687, email: 'sim.cred04@torreforte.test', full_name: 'Ricardo — Náutica Guanabara' },
  { cnpj: '22.222.222/0001-02', razao_social: 'Marítima Serviços RJ', type: 'empresa_nautica', city: 'Niterói', state: 'RJ', lat: -22.8832, lng: -43.1034, email: 'sim.cred05@torreforte.test', full_name: 'Fernanda — Marítima RJ' },
  { cnpj: '33.333.333/0001-01', razao_social: 'Estaleiro Baía de Todos os Santos', type: 'estaleiro', city: 'Salvador', state: 'BA', lat: -12.9714, lng: -38.5014, email: 'sim.cred06@torreforte.test', full_name: 'Antonio — Estaleiro BA' },
  { cnpj: '33.333.333/0001-02', razao_social: 'Estaleiro Paranaguá', type: 'estaleiro', city: 'Paranaguá', state: 'PR', lat: -25.5163, lng: -48.5225, email: 'sim.cred07@torreforte.test', full_name: 'Helena — Estaleiro PR' },
  { cnpj: '44.444.444/0001-01', razao_social: 'Diesel Truck Center', type: 'prestador', city: 'Curitiba', state: 'PR', lat: -25.4284, lng: -49.2733, email: 'sim.cred08@torreforte.test', full_name: 'Marcos — Diesel Truck' },
  { cnpj: '44.444.444/0001-02', razao_social: 'Pneus & Freios BH', type: 'prestador', city: 'Belo Horizonte', state: 'MG', lat: -19.9245, lng: -43.9352, email: 'sim.cred09@torreforte.test', full_name: 'Juliana — Pneus BH' },
  { cnpj: '44.444.444/0001-03', razao_social: 'Elétrica Automotiva Curitiba', type: 'prestador', city: 'Curitiba', state: 'PR', lat: -25.4372, lng: -49.2699, email: 'sim.cred10@torreforte.test', full_name: 'Diego — Elétrica CWB' },
  { cnpj: '22.222.222/0001-03', razao_social: 'Náutica Floripa', type: 'empresa_nautica', city: 'Florianópolis', state: 'SC', lat: -27.5954, lng: -48.5480, email: 'sim.cred11@torreforte.test', full_name: 'Camila — Náutica Floripa' },
  { cnpj: '11.111.111/0001-04', razao_social: 'Oficina Norte Manaus', type: 'oficina_mecanica', city: 'Manaus', state: 'AM', lat: -3.1190, lng: -60.0217, email: 'sim.cred12@torreforte.test', full_name: 'Roberto — Oficina Manaus' },
];

async function findUserByEmail(email) {
  let page = 1;
  while (page <= 10) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const found = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (found) return found;
    if (data.users.length < 200) break;
    page += 1;
  }
  return null;
}

async function ensureAuthUser({ email, password, full_name, role, client_id, credenciado_id }) {
  let user = await findUserByEmail(email);

  if (user && RESET_USERS) {
    const { error } = await admin.auth.admin.updateUserById(user.id, { password });
    if (error) console.warn(`  ⚠ Não foi possível resetar senha de ${email}: ${error.message}`);
  }

  if (!user) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name, role },
    });
    if (error) throw new Error(`Criar usuário ${email}: ${error.message}`);
    user = data.user;
    console.log(`  + Usuário ${email}`);
  } else {
    console.log(`  = Usuário ${email} (já existe)`);
  }

  const { error: profileError } = await admin.from('profiles').update({
    role,
    full_name,
    email,
    client_id: role === 'cliente' ? client_id : null,
    credenciado_id: role === 'credenciado' ? credenciado_id : null,
    active: true,
    updated_at: new Date().toISOString(),
  }).eq('id', user.id);

  if (profileError) throw new Error(`Perfil ${email}: ${profileError.message}`);
  return user.id;
}

async function upsertByField(table, field, value, payload) {
  const { data: existing } = await admin.from(table).select('id').eq(field, value).maybeSingle();
  if (existing?.id) {
    const { error } = await admin.from(table).update({ ...payload, updated_at: new Date().toISOString() }).eq('id', existing.id);
    if (error) throw error;
    return existing.id;
  }
  const { data, error } = await admin.from(table).insert(payload).select('id').single();
  if (error) throw error;
  return data.id;
}

async function seedCredenciados() {
  console.log('\n📍 Credenciados (12)...');
  const ids = [];
  for (const c of CREDENCIADOS) {
    const id = await upsertByField('credenciados', 'cnpj', c.cnpj, {
      razao_social: c.razao_social,
      cnpj: c.cnpj,
      type: c.type,
      email: c.email,
      city: c.city,
      state: c.state,
      latitude: c.lat,
      longitude: c.lng,
      contact_name: c.full_name.split(' — ')[0],
      specialties: c.type.replace('_', ' '),
      status: 'ativo',
    });
    await ensureAuthUser({
      email: c.email,
      password: DEMO_PASSWORD,
      full_name: c.full_name,
      role: 'credenciado',
      credenciado_id: id,
    });
    ids.push({ id, ...c });
  }
  return ids;
}

async function seedClients(credenciadoIds) {
  console.log('\n🏢 Clientes (4)...');
  const today = new Date();
  const end = new Date(today);
  end.setFullYear(end.getFullYear() + 1);

  for (const c of CLIENTS) {
    const clientId = await upsertByField('clients', 'cnpj', c.cnpj, {
      razao_social: c.razao_social,
      cnpj: c.cnpj,
      email: c.email,
      city: c.city,
      state: c.state,
      latitude: c.latitude,
      longitude: c.longitude,
      contact_name: c.contact_name,
      status: 'ativo',
    });

    const contractId = await upsertByField('contracts', 'contract_number', c.contract_number, {
      contract_number: c.contract_number,
      client_id: clientId,
      start_date: today.toISOString().slice(0, 10),
      end_date: end.toISOString().slice(0, 10),
      total_value: c.total_value,
      committed_value: 0,
      executed_value: 0,
      invoiced_value: 0,
      paid_value: 0,
      status: 'ativo',
      block_overdraft: true,
    });

    await ensureAuthUser({
      email: c.user.email,
      password: DEMO_PASSWORD,
      full_name: c.user.full_name,
      role: 'cliente',
      client_id: clientId,
    });

    let firstVehicleId = null;
    let firstVesselId = null;

    if (c.vehicles) {
      for (const v of c.vehicles) {
        const { data: existing } = await admin.from('vehicles').select('id').eq('plate', v.plate).maybeSingle();
        const payload = { ...v, client_id: clientId, contract_id: contractId, status: 'ativo' };
        if (existing?.id) {
          await admin.from('vehicles').update(payload).eq('id', existing.id);
          if (!firstVehicleId) firstVehicleId = existing.id;
        } else {
          const { data, error } = await admin.from('vehicles').insert(payload).select('id').single();
          if (error) throw error;
          if (!firstVehicleId) firstVehicleId = data.id;
        }
      }
    }

    if (c.vessels) {
      for (const v of c.vessels) {
        const { data: existing } = await admin.from('vessels').select('id').eq('client_id', clientId).eq('name', v.name).maybeSingle();
        const payload = { ...v, client_id: clientId, contract_id: contractId, status: 'ativo' };
        if (existing?.id) {
          await admin.from('vessels').update(payload).eq('id', existing.id);
          if (!firstVesselId) firstVesselId = existing.id;
        } else {
          const { data, error } = await admin.from('vessels').insert(payload).select('id').single();
          if (error) throw error;
          if (!firstVesselId) firstVesselId = data.id;
        }
      }
    }

    if (c.machines) {
      for (const m of c.machines) {
        const { data: existing } = await admin.from('machines').select('id').eq('client_id', clientId).eq('name', m.name).maybeSingle();
        const payload = { ...m, client_id: clientId, contract_id: contractId, status: 'ativo' };
        if (existing?.id) {
          await admin.from('machines').update(payload).eq('id', existing.id);
        } else {
          const { error } = await admin.from('machines').insert(payload);
          if (error) throw error;
        }
      }
    }

    if (c.aircraft) {
      for (const a of c.aircraft) {
        const { data: existing } = await admin.from('aircraft').select('id').eq('registration', a.registration).maybeSingle();
        const payload = { ...a, client_id: clientId, contract_id: contractId, status: 'ativo' };
        if (existing?.id) {
          await admin.from('aircraft').update(payload).eq('id', existing.id);
        } else {
          const { error } = await admin.from('aircraft').insert(payload);
          if (error) throw error;
        }
      }
    }

    if (c.openOs) {
      const osKey = `${c.contract_number}-OPEN`;
      const { data: existingOs } = await admin.from('service_orders').select('id').eq('title', c.openOs.title).eq('client_id', clientId).maybeSingle();

      let osId = existingOs?.id;
      if (!osId) {
        const asset_type = c.vehicles ? 'veiculo' : 'embarcacao';
        const { data: osData, error: osError } = await admin.from('service_orders').insert({
          client_id: clientId,
          contract_id: contractId,
          asset_type,
          vehicle_id: firstVehicleId,
          vessel_id: firstVesselId,
          maintenance_type: 'corretiva',
          title: c.openOs.title,
          description: c.openOs.description,
          status: 'aberta',
          priority: 'normal',
          notes: osKey,
        }).select('id').single();
        if (osError) throw osError;
        osId = osData.id;
        console.log(`  + OS aberta: ${c.openOs.title}`);
      }

      // Convida 5 credenciados próximos (primeiros da lista por tipo relevante)
      const invitePool = credenciadoIds.slice(0, 5);
      for (const cred of invitePool) {
        await admin.from('service_order_invites').upsert({
          service_order_id: osId,
          credenciado_id: cred.id,
        }, { onConflict: 'service_order_id,credenciado_id', ignoreDuplicates: true });
      }
    }

    console.log(`  ✓ ${c.razao_social}`);
  }
}

async function main() {
  console.log('🌱 Torre Forte — seed de simulação');
  console.log(`   URL: ${SUPABASE_URL}`);
  console.log(`   Senha demo: ${DEMO_PASSWORD}`);

  const credenciadoIds = await seedCredenciados();
  await seedClients(credenciadoIds);

  console.log('\n✅ Seed concluído!\n');
  console.log('Contas cliente (senha: ' + DEMO_PASSWORD + '):');
  CLIENTS.forEach((c) => console.log(`  • ${c.user.email} → ${c.razao_social}`));
  console.log('\nContas credenciado (senha: ' + DEMO_PASSWORD + '):');
  CREDENCIADOS.forEach((c) => console.log(`  • ${c.email} → ${c.razao_social}`));
  console.log('\nTeste E2E da massa:');
  console.log('  npm run test:e2e -- e2e/demo-mass-flow.spec.ts');
  console.log('\nFluxo manual sugerido:');
  console.log('  1. Login gestor → OS → encaminhar cotação para vários credenciados');
  console.log('  2. Login sim.cred01@torreforte.test → enviar proposta');
  console.log('  3. Login sim.cliente1@torreforte.test → escolher proposta');
}

main().catch((err) => {
  console.error('\n❌ Falha no seed:', err.message ?? err);
  process.exit(1);
});
