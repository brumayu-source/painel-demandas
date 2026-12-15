import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase.js';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined); // undefined = ainda não sabemos, null = deslogado
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  // true quando o usuário chegou aqui por um link de "esqueci minha senha" —
  // nesse caso o Supabase já cria uma sessão temporária, mas precisamos
  // mostrar a tela de "defina uma nova senha" em vez de deixar passar direto
  // pro app.
  const [passwordRecovery, setPasswordRecovery] = useState(false);

  const loadProfile = useCallback(async (userId) => {
    if (!userId) { setProfile(null); return; }
    setProfileLoading(true);
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (error) {
      // eslint-disable-next-line no-console
      console.error('Falha ao carregar perfil:', error.message);
      setProfile(null);
    } else {
      setProfile(data);
    }
    setProfileLoading(false);
  }, []);

  useEffect(() => {
    if (!supabase) { setSession(null); return; }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
      if (data.session?.user?.id) loadProfile(data.session.user.id);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
      setSession(s ?? null);
      if (s?.user?.id) loadProfile(s.user.id);
      else setProfile(null);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  const signInWithPassword = useCallback(async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error };
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  // dispara o e-mail de "esqueci minha senha" do próprio Supabase — qualquer
  // pessoa pode chamar isso sem estar logada, é o mesmo fluxo público de
  // qualquer "forgot password".
  const sendPasswordReset = useCallback(async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    return { error };
  }, []);

  // chamado na tela de "defina uma nova senha", já dentro da sessão
  // temporária criada pelo link de recuperação.
  const updatePassword = useCallback(async (newPassword) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (!error) setPasswordRecovery(false);
    return { error };
  }, []);

  // "cancelar" na tela de recuperação: derruba a sessão temporária e volta
  // pro login normal.
  const cancelPasswordRecovery = useCallback(async () => {
    setPasswordRecovery(false);
    await supabase.auth.signOut();
  }, []);

  const value = {
    session,
    user: session?.user ?? null,
    profile,
    profileLoading,
    passwordRecovery,
    role: profile?.role ?? null,
    isAdmin: profile?.role === 'admin',
    isEditor: profile?.role === 'editor',
    isEditorOrAdmin: profile?.role === 'admin' || profile?.role === 'editor',
    canWrite: profile?.role === 'admin' || profile?.role === 'editor',
    signInWithPassword,
    signOut,
    sendPasswordReset,
    updatePassword,
    cancelPasswordRecovery,
    reloadProfile: () => session?.user?.id && loadProfile(session.user.id),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>');
  return ctx;
}
