import { ReactNode } from 'react';

export interface FleetMobileField {
  label: string;
  value: ReactNode;
}

interface FleetMobileCardProps {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  fields: FleetMobileField[];
  actions?: ReactNode;
}

export default function FleetMobileCard({
  icon,
  title,
  subtitle,
  badge,
  fields,
  actions,
}: FleetMobileCardProps) {
  return (
    <div className="p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <div className="shrink-0">{icon}</div>
          <div className="min-w-0">
            <p className="font-medium text-fog-100 break-words">{title}</p>
            {subtitle && <p className="text-xs text-steel-400 mt-0.5 break-words">{subtitle}</p>}
          </div>
        </div>
        {badge && <div className="shrink-0 max-w-[40%]">{badge}</div>}
      </div>
      {fields.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
          {fields.map((field) => (
            <div key={field.label} className="min-w-0">
              <dt className="text-steel-500 uppercase tracking-wide text-[10px]">{field.label}</dt>
              <dd className="text-fog-200 mt-0.5 break-words">{field.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {actions && (
        <div className="flex items-center justify-end flex-wrap gap-2 pt-2 border-t border-steel-600/20">
          {actions}
        </div>
      )}
    </div>
  );
}
