import { createContext, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { User, Session, AuthError } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { Profile, UserRole } from '../types';
import { getAuthErrorMessage } from '../lib/auth-errors';
import { clearCredenciadoViewMode } from '../lib/credenciado-view-mode';

const ROLE_LOGIN_LABELS: Record<UserRole, string> = {
  gestor: 'Gestor',
  cliente: 'Cliente',
  credenciado: 'Credenciado',
};

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  session: Session | null;
  loading: boolean;
  /** true enquanto valida perfil/role no login — App não deve abrir o dashboard */
  verifyingLogin: boolean;
  inactiveAccountError: string | null;
  signIn: (
    email: string,
    password: string,
    expectedRole?: UserRole,
  ) => Promise<{ error: Error | null; roleMismatch?: UserRole }>;
  signUp: (email: string, password: string, fullName: string, role: string) => Promise<{ error: Error | null; needsEmailConfirmation?: boolean }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  clearInactiveError: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

type ProfileLoad =
  | { status: 'ok'; profile: Profile }
  | { status: 'inactive' }
  | { status: 'not_found' };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [verifyingLogin, setVerifyingLogin] = useState(false);
  const [inactiveAccountError, setInactiveAccountError] = useState<string | null>(null);
  /** Evita que onAuthStateChange aplique sessão/perfil no meio da verificação de role */
  const suppressAuthSyncRef = useRef(false);

  async function loadProfileData(userId: string): Promise<ProfileLoad> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error || !data) return { status: 'not_found' };
    if (data.active === false) return { status: 'inactive' };
    return { status: 'ok', profile: data as Profile };
  }

  async function applySession(next: Session | null) {
    setSession(next);
    setUser(next?.user ?? null);
    if (!next?.user) {
      setProfile(null);
      return;
    }
    const result = await loadProfileData(next.user.id);
    if (result.status === 'inactive') {
      setInactiveAccountError('Sua conta está desativada. Contate o gestor do sistema.');
      await supabase.auth.signOut();
      setProfile(null);
      setUser(null);
      setSession(null);
      return;
    }
    if (result.status === 'not_found') {
      setProfile(null);
      return;
    }
    setProfile(result.profile);
    setInactiveAccountError(null);
  }

  function clearInactiveError() {
    setInactiveAccountError(null);
  }

  async function refreshProfile() {
    if (user) {
      const result = await loadProfileData(user.id);
      if (result.status === 'ok') setProfile(result.profile);
    }
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      applySession(session).finally(() => setLoading(false));
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (suppressAuthSyncRef.current) return;
      void (async () => {
        await applySession(nextSession);
        setLoading(false);
      })();
    });

    return () => subscription.unsubscribe();
  }, []);

  async function signIn(email: string, password: string, expectedRole?: UserRole) {
    setInactiveAccountError(null);
    setVerifyingLogin(true);
    suppressAuthSyncRef.current = true;

    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        return { error: new Error(getAuthErrorMessage(error)) };
      }
      if (!data.user) {
        return { error: new Error('Não foi possível autenticar.') };
      }

      const result = await loadProfileData(data.user.id);

      if (result.status === 'inactive') {
        await supabase.auth.signOut();
        setUser(null);
        setProfile(null);
        setSession(null);
        setInactiveAccountError('Sua conta está desativada. Contate o gestor do sistema.');
        return { error: new Error('Sua conta está desativada. Contate o gestor do sistema.') };
      }

      if (result.status === 'not_found') {
        await supabase.auth.signOut();
        setUser(null);
        setProfile(null);
        setSession(null);
        return { error: new Error('Perfil não encontrado.') };
      }

      if (expectedRole && result.profile.role !== expectedRole) {
        const actualRole = result.profile.role;
        await supabase.auth.signOut();
        setUser(null);
        setProfile(null);
        setSession(null);
        const expected = ROLE_LOGIN_LABELS[expectedRole];
        const actual = ROLE_LOGIN_LABELS[actualRole];
        return {
          error: new Error(
            `Esta conta é de ${actual}, não de ${expected}. Redirecionamos você para o login correto.`,
          ),
          roleMismatch: actualRole,
        };
      }

      // Só libera sessão/perfil para o App depois da validação
      setSession(data.session);
      setUser(data.user);
      setProfile(result.profile);
      setInactiveAccountError(null);
      return { error: null };
    } finally {
      suppressAuthSyncRef.current = false;
      setVerifyingLogin(false);
    }
  }

  async function signUp(email: string, password: string, fullName: string, role: string) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, role },
      },
    });
    if (error) {
      return { error: new Error(getAuthErrorMessage(error as AuthError)), needsEmailConfirmation: false };
    }
    const needsEmailConfirmation = Boolean(data.user && !data.session);
    return { error: null, needsEmailConfirmation };
  }

  async function signOut() {
    await supabase.auth.signOut();
    clearCredenciadoViewMode();
    setProfile(null);
    setUser(null);
    setSession(null);
    setInactiveAccountError(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        session,
        loading,
        verifyingLogin,
        inactiveAccountError,
        signIn,
        signUp,
        signOut,
        refreshProfile,
        clearInactiveError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
