import { ArrowRight, Mail, MapPin, Phone } from 'lucide-react';
import { Logo } from './Logo';

const nav = [
  { label: 'Início', href: '#inicio' },
  { label: 'Soluções', href: '#solucoes' },
  { label: 'Resultados', href: '#resultados' },
  { label: 'Quem somos', href: '#quem-somos' },
  { label: 'Contato', href: '#contato' },
];
const sols = ['Rastreamento', 'Abastecimento', 'Manutenção', 'Motoristas', 'Financeiro', 'Relatórios'];

export function SiteFooter() {
  return (
    <footer className="bg-inst-ink text-inst-ink-fg">
      <div className="mx-auto grid max-w-[1180px] gap-12 px-6 py-16 lg:grid-cols-[1.2fr_.7fr_.7fr_1fr_1.1fr]">
        <div>
          <Logo tone="light" className="h-16" />
          <p className="mt-5 max-w-[24ch] text-sm text-inst-ink-fg/55">
            Tecnologia e inteligência para mover o que importa.
          </p>
        </div>

        <div>
          <h3 className="eyebrow text-inst-ink-fg/50">Navegação</h3>
          <ul className="mt-5 space-y-2.5 text-sm text-inst-ink-fg/70">
            {nav.map((n) => (
              <li key={n.label}>
                <a href={n.href} className="transition-colors hover:text-inst-primary">
                  {n.label}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="eyebrow text-inst-ink-fg/50">Soluções</h3>
          <ul className="mt-5 space-y-2.5 text-sm text-inst-ink-fg/70">
            {sols.map((n) => (
              <li key={n}>
                <a href="#solucoes" className="transition-colors hover:text-inst-primary">
                  {n}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="eyebrow text-inst-ink-fg/50">Contato</h3>
          <ul className="mt-5 space-y-3.5 text-sm text-inst-ink-fg/70">
            <li className="flex items-center gap-3">
              <Phone className="h-4 w-4 text-inst-primary" /> (11) 4000-1234
            </li>
            <li className="flex items-center gap-3">
              <Mail className="h-4 w-4 text-inst-primary" /> contato@torreforte.com.br
            </li>
            <li className="flex gap-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-inst-primary" />
              Av. das Nações Unidas, 12901
              <br />
              São Paulo · SP
            </li>
          </ul>
        </div>

        <div>
          <h3 className="eyebrow text-inst-ink-fg/50">Newsletter</h3>
          <p className="mt-5 text-sm text-inst-ink-fg/60">
            Receba conteúdos e novidades sobre gestão de frota.
          </p>
          <form
            className="mt-5 flex"
            onSubmit={(e) => {
              e.preventDefault();
              (e.currentTarget as HTMLFormElement).reset();
            }}
          >
            <label htmlFor="news" className="sr-only">
              Seu melhor e-mail
            </label>
            <input
              id="news"
              type="email"
              required
              placeholder="Seu melhor e-mail"
              className="w-full border border-inst-ink-fg/15 bg-inst-ink-soft px-4 py-3 text-sm outline-none placeholder:text-inst-ink-fg/35 focus:border-inst-primary"
            />
            <button
              type="submit"
              aria-label="Inscrever"
              className="grid w-12 shrink-0 place-items-center bg-inst-primary text-inst-primary-fg"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>

      <div className="border-t border-inst-ink-fg/10">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-3 px-6 py-6 text-xs text-inst-ink-fg/45">
          <span>© {new Date().getFullYear()} Torre Forte. Todos os direitos reservados.</span>
          <span className="flex gap-6">
            <a href="#inicio" className="hover:text-inst-primary">
              Política de Privacidade
            </a>
            <a href="#inicio" className="hover:text-inst-primary">
              Termos de Uso
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
