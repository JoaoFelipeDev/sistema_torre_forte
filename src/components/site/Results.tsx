import { animate, useInView } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { Reveal } from './Reveal';
import { SECURITY, STATS } from './content';

function Counter({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const controls = animate(0, to, {
      duration: 1.4,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setDisplay(Math.round(v)),
    });
    return () => controls.stop();
  }, [inView, to]);

  return <span ref={ref}>{display}</span>;
}

export function Results() {
  return (
    <section id="resultados" className="bg-inst-ink text-inst-ink-fg">
      <div className="mx-auto grid max-w-[1180px] gap-12 px-6 py-20 lg:grid-cols-[minmax(0,300px)_1fr] lg:items-center lg:py-24">
        <div>
          <h2 className="font-archivo text-3xl font-extrabold uppercase leading-[1.1]">
            O que a plataforma <span className="text-inst-primary">entrega</span>
          </h2>
          <p className="mt-5 text-sm leading-relaxed text-inst-ink-fg/60">
            Números do produto real: perfis com permissões distintas, frota mista, fluxo completo
            de manutenção e auditoria ponta a ponta.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-y-10 lg:grid-cols-4">
          {STATS.map(({ icon: Icon, prefix, value, suffix, label }, i) => (
            <div
              key={label}
              className={`px-2 lg:px-8 ${i > 0 ? 'lg:border-l lg:border-inst-ink-fg/12' : ''}`}
            >
              <Icon className="h-7 w-7 text-inst-primary" strokeWidth={1.4} />
              <div className="mt-5 font-archivo text-4xl font-extrabold tracking-tight">
                {prefix}
                <Counter to={value} />
                {suffix}
              </div>
              <p className="mt-2 text-[13px] text-inst-ink-fg/55">{label}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-inst-ink-fg/10">
        <div className="mx-auto grid max-w-[1180px] gap-4 px-6 py-14 sm:grid-cols-2 lg:grid-cols-4">
          {SECURITY.map(({ icon: Icon, title, desc }, i) => (
            <Reveal key={title} delay={i * 0.05}>
              <div className="h-full border border-inst-ink-fg/10 bg-inst-ink-soft/40 p-6">
                <Icon className="h-6 w-6 text-inst-primary" strokeWidth={1.5} />
                <h3 className="mt-4 font-archivo text-sm font-bold uppercase tracking-wide">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-inst-ink-fg/55">{desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
