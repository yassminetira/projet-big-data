import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { api } from './api';

const Ctx = createContext<any>(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<any>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem('token')) return setReady(true);
    api('/auth/me').then(setUser).catch(() => localStorage.removeItem('token')).finally(() => setReady(true));
  }, []);

  const login = async (email: string, password: string) => {
    const r = await api('/auth/login', { body: { email, password } });
    localStorage.setItem('token', r.accessToken);
    setUser(r.user);
  };
  const logout = () => { localStorage.removeItem('token'); setUser(null); };
  const update = (patch: any) => setUser((u: any) => (u ? { ...u, ...patch } : u));

  return <Ctx.Provider value={{ user, ready, login, logout, update }}>{children}</Ctx.Provider>;
}
