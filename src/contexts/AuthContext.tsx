import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User, Session, AuthError } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { Profile } from '../types';
import { getAuthErrorMessage } from '../lib/auth-errors';

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  session: Session | null;
  loading: boolean;
  inactiveAccountError: string | null;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string, fullName: string, role: string) => Promise<{ error: Error | null; needsEmailConfirmation?: boolean }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  clearInactiveError: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [inactiveAccountError, setInactiveAccountError] = useState<string | null>(null);

  async function fetchProfile(userId: string): Promise<'ok' | 'inactive' | 'not_found'> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (!error && data) {
      if (data.active === false) {
        setInactiveAccountError('Sua conta está desativada. Contate o gestor do sistema.');
        await supabase.auth.signOut();
        setProfile(null);
        setUser(null);
        setSession(null);
        return 'inactive';
      }
      setProfile(data as Profile);
      setInactiveAccountError(null);
      return 'ok';
    }
    return 'not_found';
  }

  function clearInactiveError() {
    setInactiveAccountError(null);
  }

  async function refreshProfile() {
    if (user) await fetchProfile(user.id);
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchProfile(session.user.id).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        (async () => {
          await fetchProfile(session.user.id);
          setLoading(false);
        })();
      } else {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  async function signIn(email: string, password: string) {
    setInactiveAccountError(null);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      return { error: new Error(getAuthErrorMessage(error)) };
    }
    if (data.user) {
      const result = await fetchProfile(data.user.id);
      if (result === 'inactive') {
        return { error: new Error('Sua conta está desativada. Contate o gestor do sistema.') };
      }
      if (result === 'not_found') {
        return { error: new Error('Perfil não encontrado.') };
      }
    }
    return { error: null };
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
    setProfile(null);
    setInactiveAccountError(null);
  }

  return (
    <AuthContext.Provider value={{ user, profile, session, loading, inactiveAccountError, signIn, signUp, signOut, refreshProfile, clearInactiveError }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
