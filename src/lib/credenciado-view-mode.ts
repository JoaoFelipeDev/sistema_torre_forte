const KEY = 'torre_forte_credenciado_view_mode';

export type CredenciadoViewMode = 'full' | 'finance';

export function setCredenciadoViewMode(mode: CredenciadoViewMode) {
  sessionStorage.setItem(KEY, mode);
}

export function getCredenciadoViewMode(): CredenciadoViewMode {
  return sessionStorage.getItem(KEY) === 'finance' ? 'finance' : 'full';
}

export function clearCredenciadoViewMode() {
  sessionStorage.removeItem(KEY);
}
