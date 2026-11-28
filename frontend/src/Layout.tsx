import { ReactNode, useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import { useTheme } from './theme';
import { Icon } from './icons';
import { Avatar, Menu, ROLE_LABEL, cx, useApi } from './ui';

type Item = { to: string; label: string; icon: string };
type Group = { title: string; items: Item[] };
const I = {
  dash: { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  students: { to: '/students', label: 'Élèves', icon: 'users' },
  classes: { to: '/classes', label: 'Classes', icon: 'book' },
  grades: { to: '/grades', label: 'Notes', icon: 'clipboard' },
  payments: { to: '/payments', label: 'Paiements', icon: 'wallet' },
  messages: { to: '/messages', label: 'Messagerie', icon: 'message' },
  schools: { to: '/schools', label: 'Établissements', icon: 'school' },
};

export function groupsFor(role: string): Group[] {
  const g = (title: string, ...items: Item[]): Group => ({ title, items });
  switch (role) {
    case 'SUPER_ADMIN': return [g('Plateforme', I.dash, I.schools)];
    case 'ADMIN': return [g('Vue générale', I.dash), g('Vie scolaire', I.students, I.classes), g('Pédagogie', I.grades), g('Administration', I.payments), g('Communication', I.messages)];
    case 'TEACHER': return [g('Vue générale', I.dash), g('Vie scolaire', I.students, I.classes), g('Pédagogie', I.grades), g('Communication', I.messages)];
    case 'ACCOUNTANT': return [g('Vue générale', I.dash), g('Vie scolaire', I.students), g('Administration', I.payments), g('Communication', I.messages)];
    case 'PARENT': return [g('Vue générale', I.dash), g('Mon espace', { ...I.students, label: 'Mes enfants' }, I.payments), g('Communication', I.messages)];
    default: return [g('Vue générale', I.dash), g('Mon espace', { ...I.students, label: 'Mon profil' }), g('Communication', I.messages)];
  }
}

export default function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem('collapsed') === '1'; } catch { return false; } });
  const [drawer, setDrawer] = useState(false);
  const groups = groupsFor(user.role);
  const flat = groups.flatMap((x) => x.items);
  const current = flat.find((i) => pathname.startsWith(i.to))?.label ?? 'Dashboard';
  const isPlatform = user.role === 'SUPER_ADMIN';
  const inbox = useApi<any[]>(isPlatform ? null : '/messages/inbox');
  const unread = inbox.data?.filter((r) => !r.readAt).length ?? 0;

  useEffect(() => { try { localStorage.setItem('collapsed', collapsed ? '1' : '0'); } catch { /* ignore */ } }, [collapsed]);
  useEffect(() => { setDrawer(false); if (!isPlatform) inbox.reload(); }, [pathname]);

  const lab = collapsed ? 'lg:hidden' : '';
  const fullName = `${user.firstName} ${user.lastName}`;
  const schoolName = user.schoolName ?? 'Administration';

  return (
    <div className="min-h-screen">
      {drawer && <div className="anim-fade fixed inset-0 z-30 bg-slate-900/50 lg:hidden" onClick={() => setDrawer(false)} />}
      <aside aria-label="Navigation principale"
        className={cx('fixed inset-y-0 left-0 z-40 flex w-[264px] flex-col bg-side text-white transition-all duration-200 lg:translate-x-0',
          drawer ? 'translate-x-0' : '-translate-x-full', collapsed ? 'lg:w-[72px]' : 'lg:w-[264px]')}>
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand text-white"><Icon name="cap" size={20} /></span>
          <span className={cx('text-lg font-semibold', lab)}>EduSchool</span>
        </div>
        <div className="px-3 pt-4">
          <div className="flex items-center gap-3 rounded-xl bg-white/5 p-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/10 text-xs font-bold">
              {schoolName.split(' ').slice(0, 2).map((p: string) => p[0]).join('').toUpperCase()}
            </span>
            <div className={cx('min-w-0', lab)}>
              <div className="truncate text-sm font-medium">{schoolName}</div>
              <div className="text-xs text-slate-400">{isPlatform ? 'Plateforme' : 'Établissement actuel'}</div>
            </div>
          </div>
        </div>
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-5">
          {groups.map((grp) => (
            <div key={grp.title}>
              <div className={cx('mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400', lab)}>{grp.title}</div>
              <div className="space-y-0.5">
                {grp.items.map((it) => (
                  <NavLink key={it.to} to={it.to} title={it.label}
                    className={({ isActive }) => cx('relative flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-150',
                      isActive ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5 hover:text-white')}>
                    {({ isActive }) => (
                      <>
                        {isActive && <span className="absolute bottom-2 left-0 top-2 w-1 rounded-r bg-brand" />}
                        <Icon name={it.icon} /><span className={lab}>{it.label}</span>
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      <div className={cx('transition-all duration-200', collapsed ? 'lg:pl-[72px]' : 'lg:pl-[264px]')}>
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur sm:px-6">
          <button aria-label="Ouvrir ou fermer le menu" className="grid h-10 w-10 place-items-center rounded-lg text-muted hover:bg-surface2"
            onClick={() => (window.innerWidth >= 1024 ? setCollapsed(!collapsed) : setDrawer(true))}>
            <Icon name="menu" />
          </button>
          <nav aria-label="Fil d'Ariane" className="min-w-0 truncate text-sm text-muted">
            <span className="hidden sm:inline">{schoolName} / </span><span className="font-medium text-ink">{current}</span>
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <button onClick={toggle} aria-label={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
              className="grid h-10 w-10 place-items-center rounded-lg text-muted hover:bg-surface2">
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
            </button>
            {!isPlatform && (
              <Link to="/messages" aria-label={`Messages non lus : ${unread}`} className="relative grid h-10 w-10 place-items-center rounded-lg text-muted hover:bg-surface2">
                <Icon name="bell" />
                {unread > 0 && <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{unread}</span>}
              </Link>
            )}
            <Menu label="Menu du profil" buttonClass="ml-1 flex items-center gap-2 rounded-lg p-1 hover:bg-surface2"
              button={<><Avatar name={fullName} size={32} /><span className="hidden pr-2 text-left sm:block"><span className="block text-sm font-medium leading-4 text-ink">{user.firstName}</span><span className="text-xs text-muted">{ROLE_LABEL[user.role]}</span></span></>}
              header={<><div className="text-sm font-medium text-ink">{fullName}</div><div className="text-xs text-muted">{user.email}</div></>}
              items={[{ label: 'Déconnexion', icon: 'logout', onClick: logout }]} />
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] p-4 sm:p-6 lg:p-8">
          <div key={pathname} className="anim-fade">{children}</div>
        </main>
      </div>
    </div>
  );
}
