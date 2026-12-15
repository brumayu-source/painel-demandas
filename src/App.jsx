import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { DataProvider } from './context/DataContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { PresenceProvider } from './context/PresenceContext.jsx';
import { MessagesProvider } from './context/MessagesContext.jsx';
import { MentionsProvider } from './context/MentionsContext.jsx';
import { supabaseConfigured } from './lib/supabase.js';
import Login from './pages/Login.jsx';
import ResetPassword from './pages/ResetPassword.jsx';
import AppShell from './components/AppShell.jsx';
import FiscalShell from './components/FiscalShell.jsx';

function Gate() {
  const { session, profile, passwordRecovery } = useAuth();

  // veio de um link de "esqueci minha senha" — mostra a tela de nova senha
  // antes de qualquer outra coisa, mesmo que isso já tenha criado uma sessão.
  if (passwordRecovery) return <ResetPassword />;

  if (session === undefined) return <div className="centered-msg">Carregando…</div>;
  if (session === null) return <Login />;
  // só mostra a tela cheia de "carregando" na primeira vez (profile ainda
  // null). O Supabase revalida a sessão sozinho toda vez que a aba volta a
  // ficar em foco (troca de app no celular, troca de janela no computador) —
  // sem essa checagem, cada revalidação em segundo plano desmontava o
  // DataProvider/AppShell inteiro (resetando filtros, seleção de cliente
  // etc.), dando a impressão de que a página tinha recarregado do zero.
  if (!profile) return <div className="centered-msg">Carregando seu perfil…</div>;

  // a contadora só enxerga o Fiscal: nada de demandas, clientes, chat ou presença
  if (profile.role === 'contador') return <FiscalShell />;

  return (
    <PresenceProvider>
      <MessagesProvider>
        <MentionsProvider>
          <DataProvider>
            <AppShell />
          </DataProvider>
        </MentionsProvider>
      </MessagesProvider>
    </PresenceProvider>
  );
}

export default function App() {
  if (!supabaseConfigured) {
    return (
      <div className="centered-msg" style={{ flexDirection: 'column', gap: 10, textAlign: 'center', padding: 24 }}>
        <div>Configuração pendente.</div>
        <div style={{ fontSize: 13, maxWidth: 420 }}>
          Faltam as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY. Veja o guia de deploy para
          configurá-las (localmente em .env.local, ou nas variáveis de ambiente do Vercel).
        </div>
      </div>
    );
  }

  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <Gate />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
