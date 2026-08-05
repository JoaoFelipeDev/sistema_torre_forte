import { Nav } from '../components/site/Nav';
import { Hero } from '../components/site/Hero';
import { Solutions } from '../components/site/Solutions';
import { Workflow } from '../components/site/Workflow';
import { Results } from '../components/site/Results';
import { ClosingCta } from '../components/site/ClosingCta';
import { SiteFooter } from '../components/site/SiteFooter';

interface InstitutionalPageProps {
  onEnter: () => void;
}

export default function InstitutionalPage({ onEnter }: InstitutionalPageProps) {
  return (
    <main className="institutional min-h-screen bg-inst-bg text-inst-fg">
      <Nav onEnter={onEnter} />
      <Hero onEnter={onEnter} />
      <Solutions />
      <Workflow />
      <Results />
      <ClosingCta onEnter={onEnter} />
      <SiteFooter />
    </main>
  );
}
