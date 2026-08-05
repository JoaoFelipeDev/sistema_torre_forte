import { CalendarCheck, CheckCircle2 } from 'lucide-react';
import dashboard from '../../assets/institutional/dashboard-mockup.png';
import { Reveal } from './Reveal';
import { CLOSING_PERKS } from './content';

export function ClosingCta({ onEnter }: { onEnter: () => void }) {
  return (
    <section id="contato" className="mx-auto max-w-[1180px] px-6 py-24">
      <Reveal>
        <div className="grid items-center gap-10 bg-inst-muted px-8 py-12 lg:grid-cols-3 lg:px-12">
          <div id="quem-somos">
            <h2 className="font-archivo text-3xl font-extrabold uppercase leading-[1.08] text-inst-fg">
              Menos planilhas. <span className="text-inst-primary">Mais controle.</span>
            </h2>
            <p className="mt-5 text-sm leading-relaxed text-inst-muted-fg">
              Transparência total do contrato, rede credenciada integrada e histórico completo de
              cada ativo — em uma única plataforma.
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
              {CLOSING_PERKS.map((p) => (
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
