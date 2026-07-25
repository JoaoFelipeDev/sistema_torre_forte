import { useState } from 'react';
import { Anchor, Car, Eye, EyeOff, Loader2, Wrench } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export default function LoginPage() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'gestor' | 'cliente' | 'credenciado'>('gestor');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    if (mode === 'login') {
      const { error } = await signIn(email, password);
      if (error) {
        setError('E-mail ou senha inválidos. Verifique suas credenciais.');
      }
    } else {
      if (!fullName.trim()) {
        setError('Informe o nome completo.');
        setLoading(false);
        return;
      }
      const { error } = await signUp(email, password, fullName, role);
      if (error) {
        if (error.message?.includes('already registered')) {
          setError('Este e-mail já está cadastrado. Faça o login.');
        } else {
          setError('Erro ao criar conta. Tente novamente.');
        }
      } else {
        setSuccess('Conta criada com sucesso! Fazendo login...');
        setTimeout(() => {
          signIn(email, password);
        }, 1500);
      }
    }

    setLoading(false);
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 flex">
      {/* Left panel - branding */}
      <div className="hidden lg:flex flex-1 flex-col justify-between p-12">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center">
            <Wrench size={20} className="text-white" />
          </div>
          <span className="text-white font-bold text-xl">FleetManager</span>
        </div>

        <div>
          <h1 className="text-4xl font-bold text-white leading-tight mb-4">
            Gestão inteligente de<br />frotas e embarcações
          </h1>
          <p className="text-slate-300 text-lg leading-relaxed mb-10">
            Controle completo de manutenções preventivas e corretivas, contratos, orçamentos e ordens de serviço — tudo integrado em uma única plataforma.
          </p>

          <div className="grid grid-cols-2 gap-4">
            {[
              { icon: <Car size={20} className="text-blue-400" />, title: 'Veículos', desc: 'Frota automotiva completa' },
              { icon: <Anchor size={20} className="text-blue-400" />, title: 'Embarcações', desc: 'Gestão náutica integrada' },
              { icon: <Wrench size={20} className="text-blue-400" />, title: 'Manutenção', desc: 'Preventiva e corretiva' },
              { icon: <Wrench size={20} className="text-blue-400" />, title: 'Financeiro', desc: 'Controle contratual em tempo real' },
            ].map((item, i) => (
              <div key={i} className="bg-white/5 backdrop-blur rounded-xl p-4 border border-white/10">
                <div className="mb-2">{item.icon}</div>
                <p className="text-white font-medium text-sm">{item.title}</p>
                <p className="text-slate-400 text-xs">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="text-slate-500 text-sm">
          &copy; {new Date().getFullYear()} FleetManager. Sistema de Gestão de Manutenção.
        </p>
      </div>

      {/* Right panel - form */}
      <div className="flex-1 lg:max-w-md flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-sm">
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-2 mb-8">
            <div className="w-9 h-9 bg-blue-600 rounded-xl flex items-center justify-center">
              <Wrench size={18} className="text-white" />
            </div>
            <span className="text-white font-bold text-lg">FleetManager</span>
          </div>

          <div className="bg-white rounded-2xl shadow-2xl p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-gray-900">
                {mode === 'login' ? 'Entrar na plataforma' : 'Criar conta'}
              </h2>
              <p className="text-gray-500 text-sm mt-1">
                {mode === 'login'
                  ? 'Acesse sua conta para continuar'
                  : 'Preencha os dados para criar sua conta'}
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
                  placeholder="seuemail@empresa.com"
                  required
                />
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
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label className="form-label">Perfil de acesso</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as typeof role)}
                    className="form-select"
                  >
                    <option value="gestor">Gestor</option>
                    <option value="cliente">Cliente</option>
                    <option value="credenciado">Credenciado</option>
                  </select>
                </div>
              )}

              {error && (
                <div className="bg-red-50 border border-red-100 text-red-700 text-sm rounded-lg px-4 py-3">
                  {error}
                </div>
              )}

              {success && (
                <div className="bg-emerald-50 border border-emerald-100 text-emerald-700 text-sm rounded-lg px-4 py-3">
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
                className="text-sm text-blue-600 hover:text-blue-700 font-medium transition-colors"
              >
                {mode === 'login'
                  ? 'Não tem conta? Cadastre-se'
                  : 'Já tem conta? Faça login'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
