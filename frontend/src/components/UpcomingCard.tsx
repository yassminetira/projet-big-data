import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import { Badge, Card, CardTitle, Skeleton, useApi } from '../ui';
import { TILE, T, addDays, dayLabel, todayKey } from '../calendarUtil';
import { Icon } from '../icons';

export default function UpcomingCard() {
  const { user } = useAuth();
  const from = todayKey();
  const { data, loading } = useApi<any[]>(`/calendar?from=${from}&to=${addDays(from, 14)}`);
  const items = (data ?? []).slice(0, 6);
  return (
    <Card>
      <CardTitle right={user.role !== 'ACCOUNTANT' ? <Link to="/calendar" className="text-sm font-medium text-brand-text hover:underline">Voir le calendrier</Link> : undefined}>Prochaines échéances</CardTitle>
      {loading && !data && <div className="space-y-3"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>}
      {data && items.length === 0 && <p className="text-sm text-muted">Aucune échéance dans les 14 prochains jours.</p>}
      <ul className="divide-y divide-line">
        {items.map((i) => {
          const t = T(i.type);
          return (
            <li key={i.id} className="flex items-center gap-3 py-3">
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${TILE[t.tone]}`}><Icon name={t.icon} /></span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-ink">{i.title}</div>
                <div className="text-xs text-muted">{dayLabel(i.date)}{i.time ? ` · ${i.time}` : ''}</div>
              </div>
              <Badge tone={t.tone}>{t.label}</Badge>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
