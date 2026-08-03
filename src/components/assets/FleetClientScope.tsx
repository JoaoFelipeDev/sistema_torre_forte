type ClientOption = { id: string; razao_social: string };

type Props = {
  clients: ClientOption[];
  /** Contagem deste tipo de ativo por client_id */
  countsByClient: Record<string, number>;
  value: string;
  onChange: (clientId: string) => void;
  assetLabelPlural: string;
};

/**
 * Filtro e resumo da frota por cliente nas telas de cadastro de ativos.
 */
export default function FleetClientScope({
  clients,
  countsByClient,
  value,
  onChange,
  assetLabelPlural,
}: Props) {
  const total = Object.values(countsByClient).reduce((s, n) => s + n, 0);
  const rows = clients
    .map((c) => ({ ...c, count: countsByClient[c.id] ?? 0 }))
    .filter((c) => c.count > 0 || value === c.id)
    .sort((a, b) => b.count - a.count || a.razao_social.localeCompare(b.razao_social));

  return (
    <div className="card p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <label className="form-label">Cliente / frota</label>
          <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="form-select"
          >
            <option value="">Todos os clientes ({total} {assetLabelPlural})</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.razao_social} ({countsByClient[c.id] ?? 0})
              </option>
            ))}
          </select>
        </div>
        <p className="text-xs text-steel-400 pb-2 sm:max-w-xs">
          Cada ativo pertence a um cliente. No chamado, só aparece a frota do cliente selecionado.
        </p>
      </div>

      {rows.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onChange('')}
            className={`text-xs px-2.5 py-1 rounded-md border transition-colors ${
              !value
                ? 'border-brass-500/40 bg-brass-500/10 text-brass-400'
                : 'border-steel-600/30 text-steel-400 hover:border-steel-500/50'
            }`}
          >
            Todos · {total}
          </button>
          {rows.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onChange(c.id)}
              className={`text-xs px-2.5 py-1 rounded-md border transition-colors ${
                value === c.id
                  ? 'border-brass-500/40 bg-brass-500/10 text-brass-400'
                  : 'border-steel-600/30 text-steel-400 hover:border-steel-500/50'
              }`}
            >
              {c.razao_social} · {c.count}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
