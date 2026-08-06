import { useEffect, useState } from 'react';
import { ArrowLeft, Building2, Eye, EyeOff, Loader2, Shield, Store, type LucideIcon } from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import { useAuth } from '../contexts/AuthContext';
import { UserRole } from '../types';

interface LoginPageProps {
  onBack?: () => void;
}

const LOGIN_ROLES: {
  role: UserRole;
  title: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    role: 'cliente',
    title: 'Cliente',
    description: 'Empresas e frota sob contrato',
    icon: Building2,
  },
  {
    role: 'credenciado',
    title: 'Credenciado',
    description: 'Oficinas e rede de serviços',
    icon: Store,
  },
  {
    role: 'gestor',
    title: 'Gestor',
    description: 'Operação da plataforma',
    icon: Shield,
  },
];

export default function LoginPage({ onBack }: LoginPageProps) {
  const { signIn, signUp, inactiveAccountError, clearInactiveError } = useAuth();
  const [step, setStep] = useState<'role' | 'auth'>('role');
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const roleMeta = LOGIN_ROLES.find((r) => r.role === selectedRole);

  useEffect(() => {
    if (inactiveAccountError) {
      setError(inactiveAccountError);
    }
  }, [inactiveAccountError]);

  function selectRole(role: UserRole) {
    setSelectedRole(role);
    setStep('auth');
    setMode('login');
    setError('');
    setSuccess('');
    clearInactiveError();
  }

  function backToRoles() {
    setStep('role');
    setSelectedRole(null);
    setError('');
    setSuccess('');
    clearInactiveError();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRole) return;

    setError('');
    setSuccess('');
    clearInactiveError();
    setLoading(true);

    if (mode === 'login') {
      const { error: signInError } = await signIn(email, password, selectedRole);
      if (signInError) {
        setError(signInError.message);
      }
    } else {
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
          const { error: signInError } = await signIn(email, password, selectedRole);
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

          <div className="grid flex-1 grid-cols-1 sm:grid-cols-3">
            {LOGIN_ROLES.map(({ role, title, description, icon: Icon }) => (
              <button
                key={role}
                type="button"
                data-testid={`login-role-${role}`}
                onClick={() => selectRole(role)}
                className="group relative flex min-h-[220px] flex-col items-center justify-center gap-4 border border-white/10 bg-brass-500 px-6 py-10 text-center transition-colors duration-300 hover:bg-[#2A2E36] sm:min-h-0"
              >
                <Icon
                  className="h-14 w-14 text-white transition-transform duration-300 group-hover:scale-110"
                  strokeWidth={1.4}
                />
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

          <div className="panel p-8 shadow-lg">
            <div className="mb-6">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brass-500">
                {roleMeta?.title ?? 'Acesso'}
              </p>
              <h2 className="mt-1 text-2xl font-display font-bold text-fog-100">
                {mode === 'login' ? 'Entrar' : 'Criar conta'}
              </h2>
              <p className="mt-1 text-sm text-steel-600">
                {mode === 'login'
                  ? `Acesse sua conta de ${roleMeta?.title?.toLowerCase() ?? 'usuário'}`
                  : `Cadastro como ${roleMeta?.title?.toLowerCase() ?? 'usuário'}`}
              </p>
            </div>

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

              <button type="submit" disabled={loading} className="btn-primary w-full justify-center py-2.5">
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

            <div className="mt-5 text-center">
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'login' ? 'register' : 'login');
                  setError('');
                }}
                className="text-sm font-medium text-brass-500 transition-colors hover:text-brass-400"
              >
                {mode === 'login' ? 'Não tem conta? Cadastre-se' : 'Já tem conta? Faça login'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
