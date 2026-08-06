import logoDark from '../../assets/institutional/logo-dark.png';
import logoLight from '../../assets/institutional/logo-light.png';

export function Logo({
  tone = 'dark',
  className = 'h-[4.25rem] sm:h-[4.75rem]',
}: {
  tone?: 'dark' | 'light';
  className?: string;
}) {
  return (
    <img
      src={tone === 'dark' ? logoDark : logoLight}
      alt="Torre Forte — Sistema de gestão de frota"
      width={1280}
      height={853}
      className={`w-auto max-w-[min(280px,42vw)] object-contain object-left ${className}`}
    />
  );
}
