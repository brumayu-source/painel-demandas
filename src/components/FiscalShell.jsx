import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import FiscalView from '../pages/FiscalView.jsx';
import { IconMoon, IconSignOut, IconSun } from './icons.jsx';

// Casca enxuta da contadora: só o Fiscal. Sem demandas, clientes, chat nem presença.
export default function FiscalShell() {
  const { profile, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  return (
    <div className="fx-shell">
      <header className="fx-shell-top">
        <img src="/brand-mark.png" alt="umê" className="fx-shell-mark" />
        <div className="fx-shell-title">
          <strong>umê</strong>
          <span>fiscal</span>
        </div>
        <div className="fx-shell-right">
          <span className="fx-shell-user">{profile?.name}</span>
          <button type="button" className="btn btn-ghost" onClick={toggleTheme} aria-label="Alternar tema">
            {theme === 'dark' ? <IconMoon /> : <IconSun />}
          </button>
          <button type="button" className="btn btn-ghost" onClick={signOut}><IconSignOut /> Sair</button>
        </div>
      </header>
      <main className="fx-shell-main">
        <FiscalView />
      </main>
    </div>
  );
}
