import { toast as sonnerToast } from 'sonner';

export const toast = {
  success: (message: string) => sonnerToast.success(message),
  error: (message: string) => sonnerToast.error(message),
  warning: (message: string) => sonnerToast.warning(message),
  info: (message: string) => sonnerToast.info(message),
};

export function getDeleteErrorMessage(error: { code?: string; message?: string }, entityLabel = 'registro'): string {
  if (error.code === '23503') {
    return `Não é possível excluir: existem vínculos ativos associados a este ${entityLabel}.`;
  }
  return error.message ?? `Erro ao excluir ${entityLabel}.`;
}

export function getContractDeleteErrorMessage(error: { code?: string; message?: string }): string {
  if (error.code === '23503') {
    return 'Não é possível excluir: existem ordens de serviço, empenhos ou movimentações financeiras vinculadas a este contrato.';
  }
  return error.message ?? 'Erro ao excluir contrato.';
}
