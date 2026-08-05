import { ArrowRight, MapPin, Fuel, Wrench, UserCog, DollarSign, LineChart } from 'lucide-react';
import { Reveal } from './Reveal';

const items = [
  { icon: MapPin, title: 'Rastreamento em tempo real', text: 'Localização precisa 24h por dia, com histórico de rotas e paradas.' },
  { icon: Fuel, title: 'Controle de abastecimento', text: 'Gestão completa de combustível e desempenho da frota.' },
  { icon: Wrench, title: 'Manutenção preventiva', text: 'Planeje manutenções e evite falhas e custos inesperados.' },
  { icon: UserCog, title: 'Gestão de motoristas', text: 'Avalie desempenho, comportamento e segurança dos motoristas.' },
  { icon: DollarSign, title: 'Controle financeiro', text: 'Tenha total controle de custos e aumente a rentabilidade.' },
  { icon: LineChart, title: 'Relatórios e indicadores', text: 'Dashboards inteligentes para decisões mais assertivas.' },
];

export function Solutions() {
  return (
    <section id="solucoes" className="mx-auto max-w-[1180px] px-6 py-24 lg:py-32">
      <div className="grid gap-14 lg:grid-cols-[minmax(0,340px)_1fr] lg:gap-16">
        <Reveal>
          <p className="eyebrow text-inst-primary">Nossas soluções</p>
          <h2 className="mt-5 font-archivo text-4xl font-extrabold leading-[1.05] text-inst-fg lg:text-[2.75rem]">
            Tecnologia completa para sua frota <span className="text-inst-primary">não parar nunca.</span>
          </h2>
          <p className="mt-6 text-[15px] leading-relaxed text-inst-muted-fg">
            Sistemas integrados que conectam veículos, pessoas e informações para transformar a
            gestão da sua frota em resultados reais.
          </p>
          <a
            href="#contato"
            className="mt-9 inline-flex items-center gap-3 border border-inst-border px-6 py-3.5 text-[11px] font-bold uppercase tracking-[0.16em] text-inst-fg transition-colors hover:border-inst-primary hover:text-inst-primary"
          >
            Conhecer soluções <ArrowRight className="h-4 w-4" />
          </a>
        </Reveal>

        <div className="grid gap-px bg-inst-border sm:grid-cols-2 lg:grid-cols-3">
          {items.map(({ icon: Icon, title, text }, i) => (
            <Reveal key={title} delay={i * 0.06}>
              <article className="group relative h-full bg-inst-card p-7 transition-shadow duration-300 hover:shadow-instLift">
                <span className="absolute right-6 top-6 font-archivo text-xs font-bold text-inst-muted-fg/40">
                  0{i + 1}
                </span>
                <Icon className="h-7 w-7 text-inst-primary" strokeWidth={1.6} />
                <h3 className="mt-6 font-archivo text-[15px] font-bold uppercase leading-snug text-inst-fg">
                  {title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-inst-muted-fg">{text}</p>
                <span className="mt-6 inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-inst-primary">
                  Saiba mais
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1" />
                </span>
                <span className="absolute inset-x-0 bottom-0 h-0.5 w-0 bg-inst-primary transition-all duration-300 group-hover:w-full" />
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
