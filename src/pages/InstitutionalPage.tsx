import { useEffect, useRef } from 'react';
import {
  Anchor,
  ArrowRight,
  BarChart3,
  Bell,
  Car,
  CheckCircle2,
  ClipboardList,
  FileText,
  Gauge,
  Lock,
  LineChart,
  Search,
  ShieldCheck,
  Stethoscope,
  Wallet,
  Wrench,
} from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useReducedMotion } from '../hooks/useReducedMotion';

gsap.registerPlugin(ScrollTrigger);

interface InstitutionalPageProps {
  onEnter: () => void;
}

const MODULOS = [
  {
    icon: Wallet,
    title: 'Contratos e Financeiro',
    desc: 'Valor global, empenhado, executado, faturado, pago e saldo disponível — cada orçamento aprovado abate automaticamente o saldo do contrato.',
  },
  {
    icon: Car,
    title: 'Frota Automotiva',
    desc: 'Automóveis, utilitários, caminhões e motocicletas com placa, Renavam, quilometragem, centro de custo e histórico completo por ativo.',
  },
  {
    icon: Anchor,
    title: 'Embarcações',
    desc: 'Lanchas, rebocadores e embarcações operacionais com horímetro, motorização, certificados, vistorias e licenças vinculadas.',
  },
  {
    icon: Wrench,
    title: 'Manutenção Preventiva e Corretiva',
    desc: 'Programação por tempo, quilometragem ou horímetro. Ocorrências com fotos, diagnóstico técnico e registro permanente no histórico.',
  },
  {
    icon: ClipboardList,
    title: 'Ordens de Serviço Digitais',
    desc: 'Numeração automática, status em tempo real, peças, mão de obra, anexos e responsáveis — o documento central da manutenção.',
  },
  {
    icon: BarChart3,
    title: 'Dashboards e Auditoria',
    desc: 'Indicadores operacionais e financeiros em tempo real, logs de auditoria e rastreabilidade de todas as ações do sistema.',
  },
];

const FLUXO = [
  { n: '01', title: 'Solicitação', desc: 'Você abre a solicitação de manutenção direto pelo sistema', icon: FileText },
  { n: '02', title: 'Triagem', desc: 'Avaliamos o ativo e a urgência e acionamos o credenciado ideal', icon: Search },
  { n: '03', title: 'Diagnóstico', desc: 'O credenciado registra laudo, fotos, peças e mão de obra', icon: Stethoscope },
  { n: '04', title: 'Orçamento', desc: 'Você recebe o orçamento detalhado para análise', icon: ClipboardList },
  { n: '05', title: 'Aprovação', desc: 'Aprovação conforme a regra definida no seu contrato', icon: CheckCircle2 },
  { n: '06', title: 'Abatimento', desc: 'Valor aprovado atualiza o saldo e o seu dashboard na hora', icon: Wallet },
  { n: '07', title: 'Execução', desc: 'O credenciado executa o serviço e atualiza o status em campo', icon: Wrench },
  { n: '08', title: 'Finalização', desc: 'OS digital, fotos finais, fatura e histórico do ativo', icon: FileText },
  { n: '09', title: 'Rastreabilidade', desc: 'Relatórios, logs e KPIs disponíveis a qualquer momento', icon: ShieldCheck },
];

const PERFIS = [
  {
    title: 'Para a sua empresa',
    subtitle: 'Transparência total do contrato',
    icon: LineChart,
    items: [
      'Frota, embarcações e ordens de serviço em um só painel',
      'Valor contratado, utilizado e saldo disponível em tempo real',
      'Histórico de manutenção completo por veículo e embarcação',
      'Documentos, laudos, fotos e relatórios do seu contrato',
      'Alertas de preventivas, vencimentos e consumo do contrato',
    ],
  },
  {
    title: 'Para a rede credenciada',
    subtitle: 'Integração de ponta a ponta',
    icon: Wrench,
    items: [
      'Oficinas, estaleiros e prestadores recebem solicitações direto no sistema',
      'Diagnóstico, orçamento e status atualizados pelo celular, em campo',
      'Faturas e situação de pagamento acompanhadas pelo próprio credenciado',
      'Cada credenciado vê somente os próprios serviços — seus dados de contrato ficam protegidos',
    ],
  },
];

const SEGURANCA = [
  { icon: Lock, title: 'Permissões por perfil', desc: 'Cada usuário enxerga somente o que sua função permite, com separação de dados por cliente e credenciado.' },
  { icon: ShieldCheck, title: 'Auditoria completa', desc: 'Toda ação relevante gera log com usuário, perfil, data, hora e registro anterior e novo.' },
  { icon: Bell, title: 'Notificações automáticas', desc: 'Orçamento aprovado, serviço concluído, contrato próximo do limite e preventivas a vencer.' },
  { icon: FileText, title: 'LGPD', desc: 'Tratamento adequado de dados pessoais, controle de acesso e registro das operações relevantes.' },
];

function formatBRL(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 });
}

export default function InstitutionalPage({ onEnter }: InstitutionalPageProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const needleRef = useRef<SVGGElement>(null);
  const saldoRef = useRef<HTMLSpanElement>(null);
  const abatimentoRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) {
      if (saldoRef.current) saldoRef.current.textContent = formatBRL(91500);
      if (needleRef.current) needleRef.current.style.transform = 'rotate(50deg)';
      return;
    }

    const ctx = gsap.context(() => {
      // Hero: revelação orquestrada em sequência
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
      tl.fromTo('.hero-badge', { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.5 })
        .fromTo('.hero-title-line', { opacity: 0, y: 28 }, { opacity: 1, y: 0, duration: 0.7, stagger: 0.12 }, '-=0.2')
        .fromTo('.hero-sub', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.6 }, '-=0.35')
        .fromTo('.hero-cta', { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.08 }, '-=0.3')
        .fromTo('.hero-panel', { opacity: 0, y: 32, scale: 0.97 }, { opacity: 1, y: 0, scale: 1, duration: 0.8 }, '-=0.4');

      // Medidor: ponteiro varre até a posição do saldo
      if (needleRef.current) {
        tl.fromTo(
          needleRef.current,
          { rotate: -90, transformOrigin: '100px 100px' },
          { rotate: 50, duration: 1.4, ease: 'power2.inOut' },
          '-=0.5'
        );
      }

      // Revelação por scroll das seções
      gsap.utils.toArray<HTMLElement>('.reveal').forEach((el) => {
        gsap.fromTo(
          el,
          { opacity: 0, y: 28 },
          {
            opacity: 1,
            y: 0,
            duration: 0.7,
            ease: 'power2.out',
            scrollTrigger: { trigger: el, start: 'top 85%' },
          }
        );
      });

      gsap.utils.toArray<HTMLElement>('.reveal-group').forEach((group) => {
        gsap.fromTo(
          group.children,
          { opacity: 0, y: 24 },
          {
            opacity: 1,
            y: 0,
            duration: 0.55,
            stagger: 0.09,
            ease: 'power2.out',
            scrollTrigger: { trigger: group, start: 'top 82%' },
          }
        );
      });

      // Contador do exemplo financeiro: 100.000 → 91.500
      if (saldoRef.current && abatimentoRef.current) {
        const counter = { value: 100000 };
        gsap.to(counter, {
          value: 91500,
          duration: 1.6,
          ease: 'power2.out',
          delay: 0.4,
          scrollTrigger: { trigger: abatimentoRef.current, start: 'top 75%' },
          onUpdate: () => {
            if (saldoRef.current) saldoRef.current.textContent = formatBRL(Math.round(counter.value));
          },
        });
      }
    }, rootRef);

    return () => ctx.revert();
  }, [reduced]);

  return (
    <div ref={rootRef} className="min-h-screen bg-navy-950 text-fog-100">
      {/* ============ NAV ============ */}
      <header className="sticky top-0 z-50 border-b border-steel-600/20 bg-navy-950/90 backdrop-blur">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-brass-500/20 border border-brass-500/40 rounded-xl flex items-center justify-center">
              <Wrench size={18} className="text-brass-500" />
            </div>
            <span className="font-display font-bold text-lg tracking-tight">Torre Forte</span>
          </div>
          <nav className="hidden md:flex items-center gap-7 text-sm text-steel-400">
            <a href="#modulos" className="hover:text-fog-100 transition-colors">Módulos</a>
            <a href="#fluxo" className="hover:text-fog-100 transition-colors">Fluxo</a>
            <a href="#financeiro" className="hover:text-fog-100 transition-colors">Financeiro</a>
            <a href="#perfis" className="hover:text-fog-100 transition-colors">Integração</a>
          </nav>
          <button onClick={onEnter} className="btn-primary">
            Entrar <ArrowRight size={15} />
          </button>
        </div>
      </header>

      {/* ============ HERO ============ */}
      <section ref={heroRef} className="relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none" aria-hidden>
          <div className="absolute top-1/3 left-1/4 w-96 h-96 rounded-full bg-brass-500/5 blur-3xl" />
          <div className="absolute bottom-0 left-0 right-0 h-48 bg-gradient-to-t from-brass-500/10 to-transparent" />
        </div>

        <div className="relative max-w-6xl mx-auto px-6 pt-20 pb-24 grid lg:grid-cols-[1.1fr_0.9fr] gap-14 items-center">
          <div>
            <div className="hero-badge inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-brass-500/30 bg-brass-500/10 text-brass-400 text-xs font-medium mb-6">
              <Anchor size={13} />
              Frotas automotivas e náuticas em um único painel
            </div>
            <h1 className="font-display font-bold leading-[1.08] text-4xl sm:text-5xl mb-6">
              <span className="hero-title-line block">Manutenção de frotas</span>
              <span className="hero-title-line block">e embarcações com</span>
              <span className="hero-title-line block text-brass-500">transparência total.</span>
            </h1>
            <p className="hero-sub text-steel-400 text-lg leading-relaxed max-w-xl mb-9">
              Seus veículos e embarcações atendidos por uma rede credenciada integrada —
              ordens de serviço, orçamentos e fotos em um só lugar, e cada aprovação
              abatendo o saldo do seu contrato automaticamente.
            </p>
            <div className="flex flex-wrap gap-3">
              <button onClick={onEnter} className="hero-cta btn-primary px-6 py-3 text-base">
                Acessar o sistema <ArrowRight size={17} />
              </button>
              <a
                href="#modulos"
                className="hero-cta inline-flex items-center gap-2 px-6 py-3 text-base font-medium rounded-lg border border-steel-600/40 text-fog-100 hover:bg-navy-900 transition-colors"
              >
                Conhecer os módulos
              </a>
            </div>
          </div>

          {/* Painel de instrumentos: medidor de saldo (elemento-assinatura) */}
          <div className="hero-panel bg-navy-900/70 border border-steel-600/25 rounded-panel p-6 backdrop-blur">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-medium uppercase tracking-widest text-steel-400">Saldo do contrato</span>
              <span className="badge bg-signal-green-600/15 text-signal-green-600 border border-signal-green-600/30">Saudável</span>
            </div>

            <svg viewBox="0 0 200 120" className="w-full max-w-xs mx-auto" aria-hidden>
              <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="#162d4a" strokeWidth="12" strokeLinecap="round" />
              <path d="M 20 100 A 80 80 0 0 1 152 40" fill="none" stroke="#C08A3E" strokeWidth="12" strokeLinecap="round" />
              {[0, 30, 60, 90, 120, 150, 180].map((a) => {
                const rad = ((180 - a) * Math.PI) / 180;
                const x1 = 100 + 64 * Math.cos(rad);
                const y1 = 100 - 64 * Math.sin(rad);
                const x2 = 100 + 71 * Math.cos(rad);
                const y2 = 100 - 71 * Math.sin(rad);
                return <line key={a} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#4A5A68" strokeWidth="2" />;
              })}
              <g ref={needleRef} style={{ transformOrigin: '100px 100px' }}>
                <line x1="100" y1="100" x2="100" y2="34" stroke="#EDF1F4" strokeWidth="3" strokeLinecap="round" />
                <circle cx="100" cy="100" r="7" fill="#C08A3E" />
              </g>
              <text x="22" y="116" fill="#7a8996" fontSize="9" fontFamily="JetBrains Mono, monospace">0%</text>
              <text x="162" y="116" fill="#7a8996" fontSize="9" fontFamily="JetBrains Mono, monospace">100%</text>
            </svg>

            <div className="grid grid-cols-3 gap-3 mt-5 text-center">
              <div className="bg-navy-950/60 rounded-lg py-3 px-2 border border-steel-600/15">
                <p className="text-[10px] uppercase tracking-wider text-steel-400 mb-1">Contratado</p>
                <p className="financial-value text-sm font-semibold">R$ 100.000</p>
              </div>
              <div className="bg-navy-950/60 rounded-lg py-3 px-2 border border-steel-600/15">
                <p className="text-[10px] uppercase tracking-wider text-steel-400 mb-1">Empenhado</p>
                <p className="financial-value text-sm font-semibold text-brass-400">R$ 27.300</p>
              </div>
              <div className="bg-navy-950/60 rounded-lg py-3 px-2 border border-steel-600/15">
                <p className="text-[10px] uppercase tracking-wider text-steel-400 mb-1">Disponível</p>
                <p className="financial-value text-sm font-semibold text-signal-green-600">R$ 72.700</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============ MÓDULOS ============ */}
      <section id="modulos" className="bg-navy-800 text-fog-100 py-24">
        <div className="max-w-6xl mx-auto px-6">
          <div className="reveal max-w-2xl mb-14">
            <p className="text-brass-500 text-sm font-semibold uppercase tracking-widest mb-3">Plataforma integrada</p>
            <h2 className="font-display font-bold text-3xl sm:text-4xl mb-4">Tudo sobre a sua frota, conectado</h2>
            <p className="text-steel-600 leading-relaxed">
              Uma ação reflete automaticamente em tudo: um orçamento aprovado atualiza o saldo do
              contrato, a ordem de serviço, o histórico do ativo e o seu dashboard — sem planilhas
              paralelas nem informação desencontrada.
            </p>
          </div>

          <div className="reveal-group grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {MODULOS.map((m) => (
              <div key={m.title} className="panel p-6 hover:border-brass-500/40 hover:-translate-y-1 transition-all duration-200">
                <div className="w-11 h-11 rounded-xl bg-brass-500/10 border border-brass-500/25 flex items-center justify-center mb-4">
                  <m.icon size={20} className="text-brass-500" />
                </div>
                <h3 className="font-display font-semibold text-lg mb-2">{m.title}</h3>
                <p className="text-steel-600 text-sm leading-relaxed">{m.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============ FLUXO OPERACIONAL ============ */}
      <section id="fluxo" className="py-24 border-t border-steel-600/15">
        <div className="max-w-6xl mx-auto px-6">
          <div className="reveal max-w-2xl mb-14">
            <p className="text-brass-500 text-sm font-semibold uppercase tracking-widest mb-3">Fluxo operacional</p>
            <h2 className="font-display font-bold text-3xl sm:text-4xl mb-4">Da solicitação à entrega, em 9 etapas</h2>
            <p className="text-steel-400 leading-relaxed">
              Você acompanha o ciclo completo da manutenção em tempo real — cada etapa registra
              responsável, data e documentos, alimentando o histórico permanente do seu ativo.
            </p>
          </div>

          <div className="reveal-group grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {FLUXO.map((f) => (
              <div key={f.n} className="relative bg-navy-900/60 border border-steel-600/20 rounded-panel p-5 overflow-hidden">
                <span className="absolute -top-2 -right-1 font-mono text-6xl font-bold text-steel-600/10 select-none" aria-hidden>
                  {f.n}
                </span>
                <div className="flex items-center gap-3 mb-2.5">
                  <f.icon size={18} className="text-brass-500 shrink-0" />
                  <h3 className="font-display font-semibold">{f.title}</h3>
                </div>
                <p className="text-steel-400 text-sm leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============ FINANCEIRO ============ */}
      <section id="financeiro" className="bg-navy-800 text-fog-100 py-24">
        <div className="max-w-6xl mx-auto px-6 grid lg:grid-cols-2 gap-14 items-center">
          <div className="reveal">
            <p className="text-brass-500 text-sm font-semibold uppercase tracking-widest mb-3">Controle financeiro contratual</p>
            <h2 className="font-display font-bold text-3xl sm:text-4xl mb-5">
              Aprovou o orçamento? O saldo abate na hora.
            </h2>
            <p className="text-steel-600 leading-relaxed mb-6">
              Todas as movimentações — do orçamento à fatura e ao pagamento — ficam registradas
              em um livro-razão imutável. Você acompanha valor contratado, empenhado, executado,
              faturado, pago e saldo disponível, com alertas de saldo baixo ou consumo elevado.
            </p>
            <ul className="space-y-3 text-sm text-steel-600">
              {[
                'Abatimento automático a cada aprovação — sem surpresa no fim do mês',
                'Gasto por veículo, embarcação, categoria e período',
                'Percentual consumido e projeção de consumo do contrato',
                'Seus dados de contrato nunca são expostos à rede credenciada',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 size={17} className="text-signal-green-600 shrink-0 mt-0.5" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Exemplo do documento: R$ 100.000 − R$ 8.500 */}
          <div ref={abatimentoRef} className="reveal panel p-7">
            <p className="text-xs font-medium uppercase tracking-widest text-steel-600 mb-5">Exemplo real de funcionamento</p>
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-4 border-b border-steel-600/10">
                <span className="text-sm text-steel-600">Contrato inicial</span>
                <span className="financial-value font-semibold">R$ 100.000,00</span>
              </div>
              <div className="flex items-center justify-between pb-4 border-b border-steel-600/10">
                <div className="flex items-center gap-2">
                  <ClipboardList size={15} className="text-brass-500" />
                  <span className="text-sm text-steel-600">OS aprovada</span>
                </div>
                <span className="financial-value font-semibold text-signal-red-600">− R$ 8.500,00</span>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-sm font-medium">Saldo atualizado</span>
                <span ref={saldoRef} className="financial-value text-2xl font-bold text-signal-green-600">
                  R$ 100.000,00
                </span>
              </div>
            </div>
            <div className="mt-6 flex items-center gap-2 text-xs text-steel-600 bg-navy-800 rounded-lg px-3 py-2.5">
              <Gauge size={14} className="text-brass-500 shrink-0" />
              Seu dashboard atualizado no mesmo instante da aprovação.
            </div>
          </div>
        </div>
      </section>

      {/* ============ PERFIS ============ */}
      <section id="perfis" className="py-24 border-t border-steel-600/15">
        <div className="max-w-6xl mx-auto px-6">
          <div className="reveal max-w-2xl mb-14">
            <p className="text-brass-500 text-sm font-semibold uppercase tracking-widest mb-3">Cliente e rede credenciada</p>
            <h2 className="font-display font-bold text-3xl sm:text-4xl mb-4">Você acompanha, a rede executa</h2>
            <p className="text-steel-400 leading-relaxed">
              Sua empresa e os credenciados trabalham no mesmo sistema, cada um vendo exatamente
              o que deve ver — com confidencialidade garantida por perfil de acesso.
            </p>
          </div>

          <div className="reveal-group grid md:grid-cols-2 gap-5">
            {PERFIS.map((p) => (
              <div key={p.title} className="bg-navy-900/60 border border-steel-600/20 rounded-panel p-6">
                <div className="w-11 h-11 rounded-xl bg-brass-500/15 border border-brass-500/30 flex items-center justify-center mb-4">
                  <p.icon size={20} className="text-brass-500" />
                </div>
                <h3 className="font-display font-bold text-xl">{p.title}</h3>
                <p className="text-brass-400 text-xs font-medium uppercase tracking-wider mt-1 mb-4">{p.subtitle}</p>
                <ul className="space-y-2.5 text-sm text-steel-400">
                  {p.items.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <CheckCircle2 size={15} className="text-signal-green-600 shrink-0 mt-0.5" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============ SEGURANÇA ============ */}
      <section className="bg-navy-800 text-fog-100 py-24">
        <div className="max-w-6xl mx-auto px-6">
          <div className="reveal max-w-2xl mb-14">
            <p className="text-brass-500 text-sm font-semibold uppercase tracking-widest mb-3">Segurança e rastreabilidade</p>
            <h2 className="font-display font-bold text-3xl sm:text-4xl">
              Dados financeiros exigem segurança de verdade
            </h2>
          </div>
          <div className="reveal-group grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {SEGURANCA.map((s) => (
              <div key={s.title} className="panel p-6">
                <s.icon size={22} className="text-brass-500 mb-4" />
                <h3 className="font-display font-semibold mb-2">{s.title}</h3>
                <p className="text-steel-600 text-sm leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============ CTA FINAL ============ */}
      <section className="py-24 border-t border-steel-600/15 relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none" aria-hidden>
          <div className="absolute bottom-0 left-0 right-0 h-40 bg-gradient-to-t from-brass-500/10 to-transparent" />
        </div>
        <div className="reveal relative max-w-3xl mx-auto px-6 text-center">
          <h2 className="font-display font-bold text-3xl sm:text-4xl mb-5">
            Menos planilhas paralelas.<br />Mais controle da sua operação.
          </h2>
          <p className="text-steel-400 text-lg leading-relaxed mb-9">
            Transparência total sobre o seu contrato, rede credenciada integrada e
            histórico completo de cada veículo e embarcação — em uma única plataforma.
          </p>
          <button onClick={onEnter} className="btn-primary px-8 py-3.5 text-base">
            Acessar o sistema <ArrowRight size={17} />
          </button>
        </div>
      </section>

      {/* ============ FOOTER ============ */}
      <footer className="border-t border-steel-600/20 py-8">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-brass-500/20 border border-brass-500/40 rounded-lg flex items-center justify-center">
              <Wrench size={15} className="text-brass-500" />
            </div>
            <span className="font-display font-semibold">Torre Forte</span>
          </div>
          <p className="text-steel-500 text-sm">
            &copy; {new Date().getFullYear()} Torre Forte — Gestão de Manutenção de Frotas e Embarcações
          </p>
        </div>
      </footer>
    </div>
  );
}
