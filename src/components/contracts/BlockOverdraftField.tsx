interface BlockOverdraftFieldProps {
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  id?: string;
}

export default function BlockOverdraftField({
  checked,
  onChange,
  disabled = false,
  id = 'block-overdraft',
}: BlockOverdraftFieldProps) {
  return (
    <div className="col-span-2 flex items-start gap-3 rounded-lg border border-steel-600/20 bg-navy-800/40 px-4 py-3">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
        data-testid="block-overdraft-checkbox"
        className="mt-0.5 w-4 h-4 rounded border-steel-600/30 text-brass-500 focus:ring-brass-500 disabled:opacity-50"
      />
      <div>
        <label htmlFor={id} className={`text-sm font-medium ${disabled ? 'text-ink-muted' : 'text-ink'}`}>
          Bloquear estouro de saldo
        </label>
        <p className="text-xs text-steel-500 mt-0.5">
          Quando ativo, orçamentos e notas de empenho que excedam o saldo disponível são rejeitados automaticamente.
          Desativado: apenas alerta visual, sem bloqueio na aprovação.
        </p>
      </div>
    </div>
  );
}

export function BlockOverdraftBadge({ blockOverdraft }: { blockOverdraft?: boolean }) {
  if (blockOverdraft !== false) return null;
  return (
    <span className="badge bg-accent-orange/15 text-accent-orange" title="Aprovações podem exceder o saldo contratual">
      Estouro permitido
    </span>
  );
}
