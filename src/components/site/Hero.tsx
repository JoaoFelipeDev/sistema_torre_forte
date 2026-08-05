import { motion } from 'motion/react';
import { CalendarCheck } from 'lucide-react';
import heroImage from '../../assets/institutional/hero-fleet.jpg';
import { HERO, PILLARS } from './content';

export function Hero({ onEnter }: { onEnter: () => void }) {
  return (
    <section id="inicio" className="relative overflow-hidden pt-20">
      <div className="pointer-events-none absolute inset-y-0 right-0 w-full lg:w-[62%]">
        <img
          src={heroImage}
          alt="Frota terrestre e náutica gerenciada pela plataforma Torre Forte"
          width={1600}
          height={1104}
          className="h-full w-full object-cover object-left"
        />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#F9F9F7_2%,transparent_58%)]" />
        <div className="absolute inset-x-0 bottom-0 h-32 bg-[linear-gradient(to_top,#F9F9F7,transparent)]" />
      </div>

      <div className="relative mx-auto max-w-[1180px] px-6 pb-14 pt-16 lg:pt-24">
        <motion.p
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="eyebrow text-inst-primary"
        >
          {HERO.eyebrow}
        </motion.p>

        <h1 className="mt-5 max-w-[16ch] font-archivo text-[13vw] font-extrabold uppercase leading-[0.92] sm:text-6xl lg:text-7xl">
          {HERO.lines.map((line, i) => (
            <span key={line} className="block overflow-hidden">
              <motion.span
                initial={{ y: '110%' }}
                animate={{ y: 0 }}
                transition={{ duration: 0.9, delay: 0.15 + i * 0.12, ease: [0.16, 1, 0.3, 1] }}
                className={`block pb-[0.08em] ${i === 1 ? 'text-inst-primary' : 'text-inst-fg'}`}
              >
                {line}
              </motion.span>
            </span>
          ))}
        </h1>

        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.45 }}
          className="mt-6 max-w-md text-[17px] leading-relaxed text-inst-muted-fg"
        >
          {HERO.copy}
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.55 }}
          className="mt-9 flex flex-wrap items-center gap-3"
        >
          <a
            href="#contato"
            className="inline-flex items-center gap-2 bg-inst-primary px-7 py-4 text-xs font-bold uppercase tracking-[0.16em] text-inst-primary-fg transition-transform duration-200 hover:-translate-y-0.5"
          >
            <CalendarCheck className="h-4 w-4" />
            Solicitar demonstração
          </a>
          <button
            type="button"
            onClick={onEnter}
            className="inline-flex items-center gap-2 border border-inst-fg/20 px-7 py-4 text-xs font-bold uppercase tracking-[0.16em] text-inst-fg transition-colors hover:border-inst-fg/60"
          >
            Acessar o sistema
          </button>
        </motion.div>
      </div>

      <div className="relative mx-auto max-w-[1180px] px-6">
        <motion.div
          initial={{ opacity: 0, y: 36 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-1 bg-inst-ink text-inst-ink-fg sm:grid-cols-2 lg:grid-cols-4"
        >
          {PILLARS.map(({ icon: Icon, title, text }, i) => (
            <div
              key={title}
              className={`group px-8 py-9 transition-colors duration-300 hover:bg-inst-ink-soft ${
                i > 0 ? 'lg:border-l lg:border-inst-ink-fg/12' : ''
              }`}
            >
              <div className="flex items-start gap-4">
                <Icon className="mt-0.5 h-7 w-7 shrink-0 text-inst-primary transition-transform duration-300 group-hover:scale-110" />
                <div>
                  <h3 className="font-archivo text-base font-bold uppercase tracking-wide">
                    {title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-inst-ink-fg/60">{text}</p>
                </div>
              </div>
            </div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
