import { Reveal } from './Reveal';
import { WORKFLOW } from './content';

export function Workflow() {
  return (
    <section id="fluxo" className="border-y border-inst-border bg-inst-muted/50">
      <div className="mx-auto max-w-[1180px] px-6 py-24">
        <Reveal>
          <p className="eyebrow text-inst-primary">Fluxo operacional</p>
          <h2 className="mt-5 max-w-2xl font-archivo text-3xl font-extrabold uppercase leading-[1.1] text-inst-fg sm:text-4xl">
            Da solicitação à entrega, em <span className="text-inst-primary">9 etapas</span>
          </h2>
          <p className="mt-5 max-w-2xl text-sm leading-relaxed text-inst-muted-fg">
            Cliente, gestor e rede credenciada no mesmo fluxo — com responsável, data e documentos
            em cada etapa, alimentando o histórico do ativo.
          </p>
        </Reveal>

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {WORKFLOW.map(({ n, title, desc, icon: Icon }, i) => (
            <Reveal key={n} delay={i * 0.04}>
              <article className="relative h-full overflow-hidden border border-inst-border bg-inst-card p-6">
                <span className="absolute -right-1 -top-2 select-none font-archivo text-6xl font-bold text-inst-muted-fg/10">
                  {n}
                </span>
                <div className="relative flex items-center gap-3">
                  <Icon className="h-5 w-5 text-inst-primary" strokeWidth={1.6} />
                  <h3 className="font-archivo text-sm font-bold uppercase tracking-wide text-inst-fg">
                    {title}
                  </h3>
                </div>
                <p className="relative mt-3 text-sm leading-relaxed text-inst-muted-fg">{desc}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
