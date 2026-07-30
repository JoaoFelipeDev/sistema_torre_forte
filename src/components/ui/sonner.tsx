import { Toaster as Sonner } from 'sonner';

export function Toaster() {
  return (
    <Sonner
      theme="dark"
      position="top-right"
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast: 'font-sans text-sm bg-navy-900 text-fog-100 border border-steel-600/25 shadow-panel',
          title: 'font-medium text-fog-100',
          description: 'text-steel-400',
          closeButton: 'text-steel-400 hover:text-fog-100',
        },
      }}
    />
  );
}
