import { useNavigate } from 'react-router-dom';
import UpcomingCard from '../components/UpcomingCard';
import { useAuth } from '../auth';
import { useSchool } from '../school';
import { Avatar, Badge, BarList, Btn, Card, CardTitle, EmptyState, SchoolBadge, StatCard, fmtDate, fmtMoney, useApi } from '../ui';

const today = () => new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

function Header({ title, sub, children }: any) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold text-ink">{title}</h1>
        <p className="mt-1 text-sm capitalize text-muted">{sub}</p>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function PlatformDashboard() {
  const { user } = useAuth();
  const nav = useNavigate();
  const { data, loading } = useApi<any[]>('/schools');
  const n = (f: (s: any) => boolean) => data?.filter(f).length ?? 0;
  const students = data?.reduce((a, s) => a + s._count.students, 0) ?? 0;
  const risky = data?.filter((s) => s.status === 'SUSPENDED' || (s.subscriptionEnd && new Date(s.subscriptionEnd) < new Date())) ?? [];
  return (
    <>
      <Header title={`Bonjour, ${user.firstName}`} sub={`Vue globale de la plateforme · ${today()}`}>
        <Btn icon="plus" onClick={() => nav('/schools')}>Ajouter un établissement</Btn>
      </Header>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Établissements" value={data?.length ?? 0} icon="school" loading={loading} />
        <StatCard label="Actifs" value={n((s) => s.status === 'ACTIVE')} icon="check" tone="ok" loading={loading} hint={`${n((s) => s.status === 'TRIAL')} en essai`} />
        <StatCard label="Suspendus" value={n((s) => s.status === 'SUSPENDED')} icon="alert" tone="danger" loading={loading} />
        <StatCard label="Élèves au total" value={students} icon="users" tone="info" loading={loading} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardTitle right={<Btn variant="secondary" onClick={() => nav('/schools')}>Tout voir</Btn>}>Derniers établissements</CardTitle>
          {data?.length === 0 && <EmptyState icon="school" title="Aucun établissement" text="Créez votre première école pour commencer." />}
          <ul className="divide-y divide-line">
            {data?.slice(0, 6).map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-3">
                <Avatar name={s.name} />
                <div className="min-w-0 flex-1"><div className="truncate font-medium text-ink">{s.name}</div><div className="text-xs text-muted">{s._count.students} élèves · {s._count.users} comptes</div></div>
                <SchoolBadge s={s} />
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardTitle>À surveiller</CardTitle>
          {risky.length === 0 ? <p className="text-sm text-muted">Aucune alerte : tous les établissements sont en règle.</p> : (
            <ul className="space-y-3">{risky.map((s) => <li key={s.id} className="flex items-center justify-between gap-2 text-sm"><span className="truncate text-ink">{s.name}</span><SchoolBadge s={s} /></li>)}</ul>
          )}
        </Card>
      </div>
    </>
  );
}

function SchoolDashboard() {
  const { user } = useAuth();
  const nav = useNavigate();
  const role = user.role;
  const { year: YEAR } = useSchool();
  const staff = ['ADMIN', 'TEACHER', 'ACCOUNTANT'].includes(role);
  const students = useApi<any[]>('/students');
  const classes = useApi<any[]>(staff ? '/classes' : null);
  const payments = useApi<any[]>(['ADMIN', 'ACCOUNTANT', 'PARENT'].includes(role) ? '/payments' : null);
  const inbox = useApi<any[]>('/messages/inbox');
  const unread = inbox.data?.filter((r) => !r.readAt).length ?? 0;
  const total = payments.data?.reduce((a, p) => a + Number(p.amount), 0) ?? 0;
  const full = classes.data?.filter((c) => c._count.students >= c.capacity * 0.9) ?? [];

  return (
    <>
      <Header title={`Bonjour, ${user.firstName}`} sub={`${user.schoolName} · Année ${YEAR} · ${today()}`}>
        {role === 'ADMIN' && <Btn icon="plus" onClick={() => nav('/students')}>Ajouter un élève</Btn>}
        {(role === 'ADMIN' || role === 'ACCOUNTANT') && <Btn variant="secondary" icon="wallet" onClick={() => nav('/payments')}>Encaisser</Btn>}
        {(role === 'ADMIN' || role === 'TEACHER') && <Btn variant="secondary" icon="clipboard" onClick={() => nav('/grades')}>Saisir des notes</Btn>}
      </Header>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={role === 'PARENT' ? 'Mes enfants' : 'Élèves'} value={students.data?.length ?? 0} icon="users" loading={students.loading && !students.data} />
        {staff && <StatCard label="Classes" value={classes.data?.length ?? 0} icon="book" tone="info" loading={classes.loading && !classes.data} />}
        {payments.data && <StatCard label={role === 'PARENT' ? 'Total payé' : 'Paiements encaissés'} value={fmtMoney(total)} icon="wallet" tone="ok" hint={`${payments.data.length} reçu(s)`} />}
        <StatCard label="Messages non lus" value={unread} icon="message" tone={unread ? 'warn' : 'brand'} loading={inbox.loading && !inbox.data} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        {classes.data && (
          <Card className="lg:col-span-2">
            <CardTitle>Élèves par classe</CardTitle>
            {classes.data.length === 0 ? <EmptyState icon="book" title="Aucune classe" text="Créez une classe pour voir la répartition." />
              : <BarList data={classes.data.map((c) => ({ label: `${c.level} ${c.section}`, value: c._count.students, max: c.capacity }))} />}
          </Card>
        )}
        <Card>
          <CardTitle>À surveiller</CardTitle>
          <ul className="space-y-3 text-sm">
            {full.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2"><span className="text-ink">Classe {c.level} {c.section}</span>
                <Badge tone={c._count.students >= c.capacity ? 'danger' : 'warn'}>{c._count.students >= c.capacity ? 'Pleine' : 'Presque pleine'}</Badge></li>
            ))}
            {unread > 0 && <li className="flex items-center justify-between gap-2"><span className="text-ink">Messages à lire</span><Badge tone="info">{unread}</Badge></li>}
            {full.length === 0 && unread === 0 && <li className="text-muted">Rien à signaler pour le moment.</li>}
          </ul>
        </Card>
        {payments.data && (
          <Card className={classes.data ? 'lg:col-span-3' : 'lg:col-span-3'}>
            <CardTitle>Activité récente</CardTitle>
            {payments.data.length === 0 ? <p className="text-sm text-muted">Aucun paiement enregistré.</p> : (
              <ul className="divide-y divide-line">
                {payments.data.slice(0, 5).map((p) => (
                  <li key={p.id} className="flex items-center gap-3 py-3">
                    <Avatar name={`${p.student.firstName} ${p.student.lastName}`} />
                    <div className="min-w-0 flex-1"><div className="truncate text-sm text-ink">Paiement de {fmtMoney(p.amount)} · {p.student.lastName} {p.student.firstName}</div><div className="text-xs text-muted">Reçu {p.receiptNumber} · {fmtDate(p.paidAt)}</div></div>
                    <Badge tone="ok">Payé</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  if (user.role === 'SUPER_ADMIN') return <PlatformDashboard />;
  return (<><SchoolDashboard /><div className="mt-6"><UpcomingCard /></div></>);
}
