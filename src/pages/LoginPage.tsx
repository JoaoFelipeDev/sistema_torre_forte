import { useEffect, useState } from 'react';
import { Anchor, ArrowLeft, Car, Eye, EyeOff, Loader2, Wrench } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface LoginPageProps {
  onBack?: () => void;
}

export default function LoginPage({ onBack }: LoginPageProps) {
  const { signIn, signUp, inactiveAccountError, clearInactiveError } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'gestor' | 'cliente' | 'credenciado'>('gestor');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (inactiveAccountError) {
      setError(inactiveAccountError);
    }
  }, [inactiveAccountError]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    clearInactiveError();
    setLoading(true);

    if (mode === 'login') {
      const { error: signInError } = await signIn(email, password);
      if (signInError) {
        setError(signInError.message);
      }
    } else {
      if (!fullName.trim()) {
        setError('Informe o nome completo.');
        setLoading(false);
        return;
      }
      const { error: signUpError, needsEmailConfirmation } = await signUp(email, password, fullName, role);
      if (signUpError) {
        setError(signUpError.message);
      } else if (needsEmailConfirmation) {
        setSuccess('Conta criada. Confirme seu e-mail pelo link enviado (ou desative "Confirm email" no Supabase para entrar direto).');
        setMode('login');
      } else {
        setSuccess('Conta criada. Entrando...');
        setTimeout(async () => {
          const { error: signInError } = await signIn(email, password);
          if (signInError) setError(signInError.message);
        }, 800);
      }
    }

    setLoading(false);
  }

  return (
    <div className="min-h-screen bg-navy-950 flex">
      <div className="hidden lg:flex flex-1 flex-col justify-between p-12 relative overflow-hidden">
        <div className="absolute inset-0 opacity-20">
          <div className="absolute bottom-0 left-0 right-0 h-1/3 bg-gradient-to-t from-brass-500/20 to-transparent" />
          <div className="absolute top-1/4 left-1/4 w-64 h-64 rounded-full bg-brass-500/5 blur-3xl" />
        </div>

        <div className="relative flex items-center gap-3">
          <div className="w-10 h-10 bg-brass-500/20 border border-brass-500/40 rounded-xl flex items-center justify-center">
            <Wrench size={20} className="text-brass-500" />
          </div>
          <span className="text-fog-100 font-display font-bold text-xl">Torre Forte</span>
        </div>

        <div className="relative">
          <h1 className="text-4xl font-display font-bold text-fog-100 leading-tight mb-4">
            Gestão de manutenção<br />de frotas e embarcações
          </h1>
          <p className="text-steel-400 text-lg leading-relaxed mb-10 max-w-lg">
            Controle contratual, ordens de serviço e orçamentos — com instrumentação financeira em tempo real.
          </p>

          <div className="grid grid-cols-2 gap-4 max-w-lg">
            {[
              { icon: <Car size={20} className="text-brass-500" />, title: 'Veículos', desc: 'Frota automotiva' },
              { icon: <Anchor size={20} className="text-brass-500" />, title: 'Embarcações', desc: 'Gestão náutica' },
              { icon: <Wrench size={20} className="text-brass-500" />, title: 'Manutenção', desc: 'Preventiva e corretiva' },
              { icon: <Wrench size={20} className="text-brass-500" />, title: 'Financeiro', desc: 'Ledger contratual' },
            ].map((item, i) => (
              <div key={i} className="bg-navy-900/50 backdrop-blur rounded-xl p-4 border border-steel-600/20">
                <div className="mb-2">{item.icon}</div>
                <p className="text-fog-100 font-display font-medium text-sm">{item.title}</p>
                <p className="text-steel-600 text-xs">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-steel-600 text-sm">
          &copy; {new Date().getFullYear()} Torre Forte
        </p>
      </div>

      <div className="flex-1 lg:max-w-md flex items-center justify-center p-6 lg:p-12 bg-fog-100">
        <div className="w-full max-w-sm">
          {onBack && (
            <button
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm text-steel-600 hover:text-navy-950 font-medium transition-colors mb-6"
            >
              <ArrowLeft size={15} /> Voltar ao site
            </button>
          )}
          <div className="lg:hidden flex items-center gap-2 mb-8">
            <div className="w-9 h-9 bg-brass-500/20 border border-brass-500/40 rounded-xl flex items-center justify-center">
              <Wrench size={18} className="text-brass-500" />
            </div>
            <span className="text-navy-950 font-display font-bold text-lg">Torre Forte</span>
          </div>

          <div className="panel p-8 shadow-lg">
            <div className="mb-6">
              <h2 className="text-2xl font-display font-bold text-navy-950">
                {mode === 'login' ? 'Entrar' : 'Criar conta'}
              </h2>
              <p className="text-steel-600 text-sm mt-1">
                {mode === 'login' ? 'Acesse sua conta para continuar' : 'Preencha os dados para criar sua conta'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="form-label">Nome completo</label>
                  <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className="form-input" placeholder="Seu nome completo" required />
                </div>
              )}

              <div>
                <label className="form-label">E-mail</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="form-input" placeholder="seunome@gmail.com" required />
                {mode === 'register' && (
                  <p className="text-[11px] text-steel-600 mt-1.5">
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
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-steel-600">
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label className="form-label">Perfil de acesso</label>
                  <select value={role} onChange={(e) => setRole(e.target.value as typeof role)} className="form-select">
                    <option value="gestor">Gestor</option>
                    <option value="cliente">Cliente</option>
                    <option value="credenciado">Credenciado</option>
                  </select>
                </div>
              )}

              {error && (
                <div className="bg-signal-red-600/5 border border-signal-red-600/20 text-signal-red-600 text-sm rounded-lg px-4 py-3">
                  {error}
                </div>
              )}

              {success && (
                <div className="bg-signal-green-600/5 border border-signal-green-600/20 text-signal-green-600 text-sm rounded-lg px-4 py-3">
                  {success}
                </div>
              )}

              <button type="submit" disabled={loading} className="btn-primary w-full justify-center py-2.5">
                {loading ? (
                  <><Loader2 size={16} className="animate-spin" /> Aguarde...</>
                ) : mode === 'login' ? (
                  'Entrar'
                ) : (
                  'Criar conta'
                )}
              </button>
            </form>

            <div className="mt-5 text-center">
              <button
                onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}
                className="text-sm text-brass-500 hover:text-brass-400 font-medium transition-colors"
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
