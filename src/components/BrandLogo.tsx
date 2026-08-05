type BrandLogoProps = {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  showWordmark?: boolean;
  wordmarkClassName?: string;
};

const SIZES = {
  sm: 'w-8 h-8',
  md: 'w-10 h-10',
  lg: 'w-14 h-14',
} as const;

export default function BrandLogo({
  size = 'md',
  className = '',
  showWordmark = false,
  wordmarkClassName = 'text-fog-100 font-display font-bold text-lg tracking-tight',
}: BrandLogoProps) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <img
        src="/logo-torre-forte.png"
        alt="Torre Forte"
        className={`${SIZES[size]} rounded-xl object-contain bg-white flex-shrink-0 border border-steel-600/20`}
      />
      {showWordmark && <span className={wordmarkClassName}>Torre Forte</span>}
    </div>
  );
}
