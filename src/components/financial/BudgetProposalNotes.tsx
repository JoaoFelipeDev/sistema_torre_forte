interface Props {
  notes?: string | null;
  title?: string;
  compact?: boolean;
}

export default function BudgetProposalNotes({
  notes,
  title = 'Observações da oficina',
  compact = false,
}: Props) {
  const text = notes?.trim();
  if (!text) return null;

  if (compact) {
    return (
      <p className="text-[11px] text-steel-500 mt-1 line-clamp-2 whitespace-pre-wrap" title={text}>
        {text}
      </p>
    );
  }

  return (
    <div className="rounded-lg border border-steel-600/25 bg-navy-800/30 px-3 py-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-steel-500 mb-1">{title}</p>
      <p className="text-sm text-fog-100 whitespace-pre-wrap">{text}</p>
    </div>
  );
}
