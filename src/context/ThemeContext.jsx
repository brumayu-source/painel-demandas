import { createContext, useContext, useState, useCallback, useEffect } from 'react';

const ThemeContext = createContext(null);
const STORAGE_KEY = 'ume-theme';

// a aparência é uma escolha da pessoa, não o que o sistema operacional dela
// está configurado — por isso ignoramos prefers-color-scheme aqui e só
// olhamos o que foi salvo antes (ou 'light', que é o padrão da marca).
function getInitialTheme() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(getInitialTheme);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // sem localStorage (modo privado etc.) — só não persiste entre sessões
    }
  }, [theme]);

  const setTheme = useCallback((t) => setThemeState(t === 'dark' ? 'dark' : 'light'), []);
  const toggleTheme = useCallback(() => setThemeState((t) => (t === 'dark' ? 'light' : 'dark')), []);

  return <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme precisa estar dentro de <ThemeProvider>');
  return ctx;
}
