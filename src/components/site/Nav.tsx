import { motion } from 'motion/react';
import { CalendarCheck, LogIn } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Logo } from './Logo';

const links = [
  { label: 'Início', href: '#inicio' },
  { label: 'Soluções', href: '#solucoes' },
  { label: 'Resultados', href: '#resultados' },
  { label: 'Quem somos', href: '#quem-somos' },
  { label: 'Contato', href: '#contato' },
];

export function Nav({ onEnter }: { onEnter: () => void }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <motion.header
      initial={{ y: -40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${
        scrolled ? 'border-b border-inst-border bg-inst-bg/90 backdrop-blur-md' : 'bg-inst-bg'
      }`}
    >
      <div className="mx-auto flex h-20 max-w-[1180px] items-center justify-between gap-4 px-6">
        <a href="#inicio" aria-label="Torre Forte">
          <Logo />
        </a>
        <nav className="hidden items-center gap-8 lg:flex">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="group relative py-1 text-[13px] font-semibold uppercase tracking-[0.12em] text-inst-muted-fg transition-colors hover:text-inst-fg"
            >
              {l.label}
              <span className="absolute -bottom-0.5 left-0 h-0.5 w-0 bg-inst-primary transition-all duration-300 group-hover:w-full" />
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <a
            href="#contato"
            className="hidden sm:inline-flex items-center gap-2 bg-inst-primary px-5 py-3 text-[12px] font-bold uppercase tracking-[0.14em] text-inst-primary-fg transition-transform duration-200 hover:-translate-y-0.5"
          >
            <CalendarCheck className="h-4 w-4" />
            Solicitar demonstração
          </a>
          <button
            type="button"
            onClick={onEnter}
            className="inline-flex items-center gap-2 border border-inst-fg/15 bg-inst-bg px-4 py-3 text-[12px] font-bold uppercase tracking-[0.14em] text-inst-fg transition-colors hover:border-inst-fg/40"
          >
            <LogIn className="h-4 w-4" />
            Acessar o sistema
          </button>
        </div>
      </div>
    </motion.header>
  );
}
