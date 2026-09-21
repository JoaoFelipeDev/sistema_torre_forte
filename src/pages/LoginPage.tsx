import { useEffect, useState } from 'react';
import { ArrowLeft, Building2, Eye, EyeOff, Loader2, Shield, Store, Wallet, type LucideIcon } from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import { useAuth } from '../contexts/AuthContext';
import { toast } from '../lib/toast';
import {
  clearCredenciadoViewMode,
  setCredenciadoViewMode,
  type CredenciadoViewMode,
} from '../lib/credenciado-view-mode';
import { UserRole } from '../types';

interface LoginPageProps {
  onBack?: () => void;
}

const LOGIN_ROLES: {
  tileId: string;
  role: UserRole;
  title: string;
  description: string;
  icon: LucideIcon;
  /** Fundo do card na seleção */
  tileClass: string;
  hoverClass: string;
  /** Accent no formulário */
  accentText: string;
  accentBar: string;
  accentBtn: string;
  viewMode?: CredenciadoViewMode;
}[] = [
  {
    tileId: 'cliente',
    role: 'cliente',
    title: 'Empresa Cliente',
    description: 'Empresas e frota sob contrato',
    icon: Building2,
    tileClass: 'bg-brass-500',
    hoverClass: 'hover:bg-[#6f8600]',
    accentText: 'text-brass-500',
    accentBar: 'bg-brass-500',
    accentBtn: 'bg-brass-500 hover:bg-brass-400 border-brass-500',
  },
  {
    tileId: 'credenciado',
    role: 'credenciado',
    title: 'Oficina Credenciado',
    description: 'Oficinas e rede de serviços',
    icon: Store,
    tileClass: 'bg-accent-orange',
    hoverClass: 'hover:bg-[#d4621a]',
    accentText: 'text-accent-orange',
    accentBar: 'bg-accent-orange',
    accentBtn: 'bg-accent-orange hover:bg-[#d4621a] border-accent-orange',
  },
  {
    tileId: 'credenciado-financeiro',
    role: 'credenciado',
    title: 'Finanças Credenciado',
    description: 'Só pagamentos e taxas do estabelecimento',
    icon: Wallet,
    tileClass: 'bg-signal-green-600',
    hoverClass: 'hover:bg-[#1a7a4c]',
    accentText: 'text-signal-green-600',
    accentBar: 'bg-signal-green-600',
    accentBtn: 'bg-signal-green-600 hover:bg-[#1a7a4c] border-signal-green-600',
    viewMode: 'finance',
  },
  {
    tileId: 'gestor',
    role: 'gestor',
    title: 'Gestor',
    description: 'Operação da plataforma',
    icon: Shield,
    tileClass: 'bg-[#2A2E36]',
    hoverClass: 'hover:bg-[#1a1d22]',
    accentText: 'text-brass-400',
    accentBar: 'bg-brass-500',
    accentBtn: 'bg-brass-500 hover:bg-brass-400 border-brass-500',
  },
];

function tileForRole(role: UserRole, viewMode: CredenciadoViewMode = 'full') {
  return LOGIN_ROLES.find((r) =>
    r.role === role && (viewMode === 'finance' ? r.viewMode === 'finance' : r.viewMode !== 'finance'),
  );
}

export default function LoginPage({ onBack }: LoginPageProps) {
  const { signIn, signUp, inactiveAccountError, clearInactiveError } = useAuth();
  const [step, setStep] = useState<'role' | 'auth'>('role');
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [roleNotice, setRoleNotice] = useState('');

  const roleMeta = LOGIN_ROLES.find((r) => r.tileId === selectedTileId);
  const financeOnly = roleMeta?.viewMode === 'finance';

  useEffect(() => {
    if (inactiveAccountError) {
      setError(inactiveAccountError);
    }
  }, [inactiveAccountError]);

  function selectRole(role: UserRole, notice = '', viewMode: CredenciadoViewMode = 'full') {
    const tile = tileForRole(role, viewMode);
    setSelectedRole(role);
    setSelectedTileId(tile?.tileId ?? role);
    setStep('auth');
    setMode('login');
    setError('');
    setSuccess('');
    setRoleNotice(notice);
    setPassword('');
    clearInactiveError();
    if (role === 'credenciado') {
      setCredenciadoViewMode(viewMode);
    } else {
      clearCredenciadoViewMode();
    }
  }

  function backToRoles() {
    setStep('role');
    setSelectedRole(null);
    setSelectedTileId(null);
    setError('');
    setSuccess('');
    setRoleNotice('');
    clearInactiveError();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRole) return;

    setError('');
    setSuccess('');
    setRoleNotice('');
    clearInactiveError();
    setLoading(true);

    if (mode === 'login') {
      const { error: signInError, roleMismatch } = await signIn(email, password, selectedRole);
      if (roleMismatch) {
        const correct = tileForRole(roleMismatch);
        const wrong = roleMeta ?? tileForRole(selectedRole);
        const msg =
          signInError?.message ??
          `Esta conta é de ${correct?.title}. Abrimos o login correto para você.`;
        toast.warning(msg);
        selectRole(
          roleMismatch,
          `Você tentou entrar como ${wrong?.title}, mas esta conta é de ${correct?.title}. Continue o login abaixo.`,
        );
        setLoading(false);
        return;
      }
      if (signInError) {
        setError(signInError.message);
      }
    } else {
      if (financeOnly) {
        setLoading(false);
        return;
      }
      if (!fullName.trim()) {
        setError('Informe o nome completo.');
        setLoading(false);
        return;
      }
      const { error: signUpError, needsEmailConfirmation } = await signUp(
        email,
        password,
        fullName,
        selectedRole,
      );
      if (signUpError) {
        setError(signUpError.message);
      } else if (needsEmailConfirmation) {
        setSuccess('Conta criada. Confirme seu e-mail pelo link enviado (ou desative "Confirm email" no Supabase para entrar direto).');
        setMode('login');
      } else {
        setSuccess('Conta criada. Entrando...');
        setTimeout(async () => {
          const { error: signInError, roleMismatch } = await signIn(email, password, selectedRole);
          if (roleMismatch) {
            selectRole(roleMismatch, signInError?.message ?? '');
            return;
          }
          if (signInError) setError(signInError.message);
        }, 800);
      }
    }

    setLoading(false);
  }

  if (step === 'role') {
    return (
      <div className="theme-dark flex min-h-screen flex-col bg-navy-950" data-testid="login-role-select">
        <header className="flex items-center justify-between border-b border-white/10 bg-navy-900 px-5 py-4 sm:px-8">
          <BrandLogo
            size="md"
            showWordmark
            wordmarkClassName="text-fog-100 font-display font-bold text-lg"
          />
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-steel-400 transition-colors hover:text-fog-100"
            >
              <ArrowLeft size={15} /> Voltar ao site
            </button>
          )}
        </header>

        <div className="flex flex-1 flex-col">
          <div className="px-5 py-8 text-center sm:px-8">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brass-400">Acesso ao sistema</p>
            <h1 className="mt-2 font-display text-2xl font-bold text-fog-100 sm:text-3xl">
              Quem está entrando?
            </h1>
            <p className="mx-auto mt-2 max-w-md text-sm text-steel-400">
              Escolha o perfil de acesso para continuar ao login.
            </p>
          </div>

          <div className="grid flex-1 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
            {LOGIN_ROLES.map(({ tileId, role, title, description, icon: Icon, tileClass, hoverClass, viewMode }) => (
              <button
                key={tileId}
                type="button"
                data-testid={`login-role-${tileId}`}
                onClick={() => selectRole(role, '', viewMode ?? 'full')}
                className={`group relative flex min-h-[220px] flex-col items-center justify-center gap-4 border border-white/10 px-6 py-10 text-center transition-colors duration-300 sm:min-h-0 ${tileClass} ${hoverClass}`}
              >
                {role === 'gestor' && (
                  <span className="absolute inset-x-0 top-0 h-1 bg-brass-500" />
                )}
                <div className={`grid h-16 w-16 place-items-center rounded-2xl bg-white/15 ${role === 'gestor' ? 'ring-1 ring-brass-500/50' : ''}`}>
                  <Icon
                    className="h-9 w-9 text-white transition-transform duration-300 group-hover:scale-110"
                    strokeWidth={1.4}
                  />
                </div>
                <div>
                  <p className="font-display text-xl font-bold uppercase tracking-[0.08em] text-white">
                    {title}
                  </p>
                  <p className="mt-2 text-sm text-white/80 group-hover:hidden">{description}</p>
                  <div className="mt-3 hidden group-hover:block">
                    <span className="mx-auto mb-3 block h-px w-16 bg-white/50" />
                    <span className="text-sm font-semibold uppercase tracking-[0.16em] text-white">
                      Acessar
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="theme-dark flex min-h-screen bg-navy-950">
      <div className="relative hidden min-h-screen flex-1 overflow-hidden lg:block">
        <img
          src="/logo_torre_svg.svg"
          alt="Torre Forte"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
      </div>

      <div className="flex min-h-screen flex-1 items-center justify-center bg-navy-800 p-6 lg:max-w-md lg:flex-none lg:p-12">
        <div className="w-full max-w-sm">
          <button
            type="button"
            onClick={backToRoles}
            className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-steel-600 transition-colors hover:text-fog-100"
          >
            <ArrowLeft size={15} /> Trocar perfil
          </button>
          <div className="mb-8 lg:hidden">
            <BrandLogo showWordmark />
          </div>

          <div className="panel relative overflow-hidden p-8 shadow-lg">
            <span className={`absolute inset-x-0 top-0 h-1 ${roleMeta?.accentBar ?? 'bg-brass-500'}`} />
            <div className="mb-6">
              <div className="mb-3 flex items-center gap-2">
                {roleMeta && (() => {
                  const RoleIcon = roleMeta.icon;
                  return (
                    <span className={`grid h-9 w-9 place-items-center rounded-xl bg-navy-950/40 ${roleMeta.accentText}`}>
                      <RoleIcon size={18} strokeWidth={1.6} />
                    </span>
                  );
                })()}
                <p className={`text-xs font-semibold uppercase tracking-[0.18em] ${roleMeta?.accentText ?? 'text-brass-500'}`}>
                  {roleMeta?.title ?? 'Acesso'}
                </p>
              </div>
              <h2 className="mt-1 text-2xl font-display font-bold text-fog-100">
                {mode === 'login' ? 'Entrar' : 'Criar conta'}
              </h2>
              <p className="mt-1 text-sm text-steel-600">
                {mode === 'login'
                  ? `Acesse sua conta de ${roleMeta?.title?.toLowerCase() ?? 'usuário'}`
                  : `Cadastro como ${roleMeta?.title?.toLowerCase() ?? 'usuário'}`}
              </p>
            </div>

            {roleNotice && (
              <div
                className="mb-4 rounded-lg border border-accent-orange/30 bg-accent-orange/10 px-4 py-3 text-sm text-accent-orange"
                data-testid="login-role-mismatch"
              >
                {roleNotice}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="form-label">Nome completo</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="form-input"
                    placeholder="Seu nome completo"
                    required
                  />
                </div>
              )}

              <div>
                <label className="form-label">E-mail</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="form-input"
                  placeholder="seunome@gmail.com"
                  required
                />
                {mode === 'register' && (
                  <p className="mt-1.5 text-[11px] text-steel-600">
                    Use um e-mail real. O Supabase não aceita @exemplo.com ou domínios de teste.
                  </p>
                )}
              </div>

              <div>
                <label className="form-label">Senha</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="form-input pr-10"
                    placeholder={mode === 'register' ? 'Mínimo 6 caracteres' : '••••••••'}
                    minLength={6}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-steel-600"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-lg border border-signal-red-600/20 bg-signal-red-600/5 px-4 py-3 text-sm text-signal-red-600">
                  {error}
                </div>
              )}

              {success && (
                <div className="rounded-lg border border-signal-green-600/20 bg-signal-green-600/5 px-4 py-3 text-sm text-signal-green-600">
                  {success}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${roleMeta?.accentBtn ?? 'btn-primary'}`}
              >
                {loading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Aguarde...
                  </>
                ) : mode === 'login' ? (
                  'Entrar'
                ) : (
                  'Criar conta'
                )}
              </button>
            </form>

            {!financeOnly && (
              <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setMode(mode === 'login' ? 'register' : 'login');
                    setError('');
                    setRoleNotice('');
                  }}
                  className={`text-sm font-medium transition-colors ${roleMeta?.accentText ?? 'text-brass-500'} hover:opacity-80`}
                >
                  {mode === 'login' ? 'Não tem conta? Cadastre-se' : 'Já tem conta? Faça login'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
