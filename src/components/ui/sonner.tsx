import { Toaster as Sonner } from 'sonner';

export function Toaster() {
  return (
    <Sonner
      theme="light"
      position="top-right"
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast: 'font-sans text-sm bg-paper text-ink border border-accent-gray shadow-panel',
          title: 'font-medium text-ink',
          description: 'text-ink-muted',
          closeButton: 'text-ink-muted hover:text-ink',
        },
      }}
    />
  );
}
