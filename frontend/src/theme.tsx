import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';

const Ctx = createContext<any>(null);
export const useTheme = () => useContext(Ctx);

export const ACCENTS = [
  { id: 'teal', label: 'Turquoise', hex: '#14B8A6' },
  { id: 'blue', label: 'Bleu', hex: '#2563EB' },
  { id: 'violet', label: 'Violet', hex: '#7C3AED' },
  { id: 'rose', label: 'Rose', hex: '#E11D74' },
  { id: 'amber', label: 'Ambre', hex: '#B45309' },
];

const read = (k: string, d: string) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<string>(() => read('theme', 'light'));
  const [accent, setAccent] = useState<string>(() => read('accent', 'teal'));
  const [sys, setSys] = useState<boolean>(() => matchMedia('(prefers-color-scheme: dark)').matches);

  useEffect(() => {
    const m = matchMedia('(prefers-color-scheme: dark)');
    const f = () => setSys(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);

  const resolved = theme === 'system' ? (sys ? 'dark' : 'light') : theme;
  useEffect(() => { document.documentElement.dataset.theme = resolved; write('theme', theme); }, [theme, resolved]);
  useEffect(() => { document.documentElement.dataset.accent = accent; write('accent', accent); }, [accent]);

  const value = useMemo(() => ({
    theme, resolved, accent, setTheme, setAccent,
    toggle: () => setTheme(resolved === 'dark' ? 'light' : 'dark'),
  }), [theme, resolved, accent]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
