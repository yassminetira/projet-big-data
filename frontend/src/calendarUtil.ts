export const pad = (n: number) => String(n).padStart(2, '0');
export const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayKey = () => keyOf(new Date());
export const addDays = (k: string, n: number) => { const d = new Date(`${k}T12:00:00`); d.setDate(d.getDate() + n); return keyOf(d); };
export const dayLabel = (k: string, long = false) =>
  new Date(`${k}T12:00:00`).toLocaleDateString('fr-FR', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' });

export const TYPES: Record<string, { label: string; tone: string; icon: string }> = {
  HOMEWORK: { label: 'Devoir', tone: 'info', icon: 'bookopen' },
  CONTROL: { label: 'Contrôle', tone: 'special', icon: 'clipboard' },
  SUPERVISED: { label: 'Devoir surveillé', tone: 'special', icon: 'clipboard' },
  EXAM: { label: 'Examen', tone: 'warn', icon: 'alert' },
  ORAL: { label: 'Oral', tone: 'warn', icon: 'message' },
  EVENT: { label: 'Événement', tone: 'brand', icon: 'calendar' },
  HOLIDAY: { label: 'Congé', tone: 'ok', icon: 'sun' },
};
export const T = (t: string) => TYPES[t] ?? TYPES.EVENT;
export const DOT: Record<string, string> = { info: 'bg-info', special: 'bg-special', warn: 'bg-warn', brand: 'bg-brand', ok: 'bg-ok' };
export const TILE: Record<string, string> = {
  info: 'bg-info/10 text-info', special: 'bg-special/10 text-special', warn: 'bg-warn/10 text-warn', brand: 'bg-brand/10 text-brand-text', ok: 'bg-ok/10 text-ok',
};
