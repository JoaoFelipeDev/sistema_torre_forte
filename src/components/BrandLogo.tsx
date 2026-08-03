type BrandLogoProps = {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  showWordmark?: boolean;
  wordmarkClassName?: string;
};

const SIZES = {
  sm: 'w-8 h-8',
  md: 'w-9 h-9',
  lg: 'w-12 h-12',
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
        src="/logo-torre-forte.jpeg"
        alt="Torre Forte"
        className={`${SIZES[size]} rounded-xl object-cover flex-shrink-0 border border-steel-600/30`}
      />
      {showWordmark && <span className={wordmarkClassName}>Torre Forte</span>}
    </div>
  );
}
