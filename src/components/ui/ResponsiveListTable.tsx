import { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

interface ResponsiveListTableProps {
  loading: boolean;
  isEmpty: boolean;
  emptyMessage: string;
  mobile: ReactNode;
  desktop: ReactNode;
}

export default function ResponsiveListTable({
  loading,
  isEmpty,
  emptyMessage,
  mobile,
  desktop,
}: ResponsiveListTableProps) {
  if (loading) {
    return (
      <div className="card overflow-hidden">
        <div className="flex items-center justify-center py-16">
          <Loader2 size={24} className="animate-spin text-brass-500" />
        </div>
      </div>
    );
  }

  if (isEmpty) {
    return (
      <div className="card overflow-hidden">
        <p className="px-4 py-10 text-center text-steel-500 text-sm" data-testid="responsive-empty">
          {emptyMessage}
        </p>
      </div>
    );
  }

  return (
    <div className="card overflow-hidden">
      {/* Cards só no mobile (<768px). A partir de tablet/notebook: tabela completa com scroll horizontal. */}
      <div className="md:hidden divide-y divide-steel-600/20" data-testid="responsive-mobile-list">
        {mobile}
      </div>
      <div className="hidden md:block overflow-x-auto" data-testid="responsive-desktop-table">
        {desktop}
      </div>
    </div>
  );
}
