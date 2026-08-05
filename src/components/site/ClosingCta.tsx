import { CalendarCheck, CheckCircle2 } from 'lucide-react';
import dashboard from '../../assets/institutional/dashboard-mockup.png';
import { Reveal } from './Reveal';

const perks = [
  'Implantação rápida e segura',
  'Suporte especializado',
  'Tecnologia 100% nacional',
  'Soluções personalizadas para seu negócio',
];

export function ClosingCta({ onEnter }: { onEnter: () => void }) {
  return (
    <section id="contato" className="mx-auto max-w-[1180px] px-6 py-24">
      <Reveal>
        <div className="grid items-center gap-10 bg-inst-muted px-8 py-12 lg:grid-cols-3 lg:px-12">
          <div id="quem-somos">
            <h2 className="font-archivo text-3xl font-extrabold uppercase leading-[1.08] text-inst-fg">
              Pronto para levar sua gestão de frota <span className="text-inst-primary">a outro nível?</span>
            </h2>
            <p className="mt-5 text-sm leading-relaxed text-inst-muted-fg">
              Fale com um de nossos especialistas e descubra como a Torre Forte pode transformar
              seus resultados.
            </p>
          </div>
          <img
            src={dashboard}
            alt="Painel da Torre Forte em notebook e celular"
            width={1200}
            height={912}
            loading="lazy"
            className="w-full"
          />
          <div>
            <ul className="space-y-4">
              {perks.map((p) => (
                <li key={p} className="flex items-start gap-3 text-sm text-inst-fg">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-inst-primary" strokeWidth={1.6} />
                  {p}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-col gap-3">
              <a
                href="mailto:contato@torreforte.com.br"
                className="inline-flex w-full items-center justify-center gap-2 bg-inst-primary px-6 py-4 text-xs font-bold uppercase tracking-[0.16em] text-inst-primary-fg transition-transform duration-200 hover:-translate-y-0.5"
              >
                <CalendarCheck className="h-4 w-4" />
                Solicitar demonstração
              </a>
              <button
                type="button"
                onClick={onEnter}
                className="inline-flex w-full items-center justify-center gap-2 border border-inst-fg/20 px-6 py-4 text-xs font-bold uppercase tracking-[0.16em] text-inst-fg transition-colors hover:border-inst-fg/50"
              >
                Acessar o sistema
              </button>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
