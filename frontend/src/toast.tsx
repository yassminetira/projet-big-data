import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import { Icon } from './icons';

const Ctx = createContext<any>(null);
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; type: string; text: string }[]>([]);
  const push = useCallback((type: string, text: string) => {
    const id = Date.now() + Math.random();
    setItems((i) => [...i, { id, type, text }]);
    setTimeout(() => setItems((i) => i.filter((x) => x.id !== id)), 4000);
  }, []);
  const api = useMemo(() => ({ success: (t: string) => push('success', t), error: (t: string) => push('error', t) }), [push]);
  return (
    <Ctx.Provider value={api}>
      {children}
      <div aria-live="polite" className="fixed bottom-4 right-4 left-4 sm:left-auto z-[60] flex flex-col gap-2 sm:w-80">
        {items.map((t) => (
          <div key={t.id} role="status"
            className={`anim-pop flex items-start gap-3 rounded-xl border border-line border-l-4 bg-surface p-3 text-sm shadow-lg ${t.type === 'success' ? 'border-l-ok' : 'border-l-danger'}`}>
            <span className={t.type === 'success' ? 'text-ok' : 'text-danger'}><Icon name={t.type === 'success' ? 'check' : 'alert'} /></span>
            <span className="text-ink">{t.text}</span>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
