import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api';
import { useAuth } from './auth';

const Ctx = createContext<any>({ year: '2026-2027' });
export const useSchool = () => useContext(Ctx);

export function SchoolProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [school, setSchool] = useState<any>(null);
  const load = useCallback(() => {
    if (!user || user.role === 'SUPER_ADMIN') { setSchool(null); return; }
    api('/school').then(setSchool).catch(() => { /* garde la valeur par defaut */ });
  }, [user?.id, user?.role]);
  useEffect(() => { load(); }, [load]);
  return <Ctx.Provider value={{ year: school?.currentYear ?? '2026-2027', name: school?.name, reload: load, setSchool }}>{children}</Ctx.Provider>;
}
