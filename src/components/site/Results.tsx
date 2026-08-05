import { animate, useInView } from 'motion/react';
import { Users, Truck, TrendingDown, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const stats = [
  { icon: Users, prefix: '+', value: 850, suffix: '', label: 'Clientes ativos' },
  { icon: Truck, prefix: '+', value: 65, suffix: ' MIL', label: 'Veículos monitorados' },
  { icon: TrendingDown, prefix: '-', value: 23, suffix: '%', label: 'Redução média de custos' },
  { icon: ShieldCheck, prefix: '+', value: 98, suffix: '%', label: 'Índice de satisfação' },
];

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
            Resultados que geram <span className="text-inst-primary">confiança</span>
          </h2>
          <p className="mt-5 text-sm leading-relaxed text-inst-ink-fg/60">
            Empresas de diversos segmentos confiam na Torre Forte para transformar a gestão de suas
            frotas.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-y-10 lg:grid-cols-4">
          {stats.map(({ icon: Icon, prefix, value, suffix, label }, i) => (
            <div
              key={label}
              className={`px-2 lg:px-8 ${i > 0 ? 'lg:border-l lg:border-inst-ink-fg/12' : ''}`}
            >
              <Icon className="h-7 w-7 text-inst-ink-fg/70" strokeWidth={1.4} />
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
    </section>
  );
}
