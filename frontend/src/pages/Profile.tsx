import { FormEvent, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { ACCENTS, useTheme } from '../theme';
import { useToast } from '../toast';
import { Icon } from '../icons';
import { PhotoPicker } from '../photo';
import { Tabs } from '../ui2';
import { Badge, Btn, Card, CardTitle, ErrorBanner, Field, PageHeader, ROLE_LABEL, Skeleton, cx, fmtDate, inp, useApi } from '../ui';

const ROLE_TONE: Record<string, string> = { SUPER_ADMIN: 'special', ADMIN: 'special', TEACHER: 'info', PARENT: 'brand', STUDENT: 'warn', ACCOUNTANT: 'ok' };
const MODES = [['light', 'Clair', 'sun'], ['dark', 'Sombre', 'moon'], ['system', 'Système', 'monitor']];
const STRENGTH = ['Trop court', 'Faible', 'Moyen', 'Bon', 'Excellent'];
const score = (p: string) => (p.length < 8 ? 0 : [/[a-z]/.test(p) && /[A-Z]/.test(p), /\d/.test(p), /[^A-Za-z0-9]/.test(p), p.length >= 12].filter(Boolean).length);

export default function Profile() {
  const { update } = useAuth();
  const toast = useToast();
  const { theme, setTheme, accent, setAccent } = useTheme();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || 'info';
  const { data, error, loading, reload } = useApi<any>('/profile');
  const [f, setF] = useState({ firstName: '', lastName: '', phone: '' });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (data) setF({ firstName: data.firstName, lastName: data.lastName, phone: data.phone ?? '' }); }, [data]);

  const savePhoto = async (avatar: string | null) => {
    try {
      const r = await api('/profile', { method: 'PATCH', body: { avatar } });
      update({ avatar: r.avatar }); reload();
      toast.success(avatar ? 'Photo mise à jour' : 'Photo retirée');
    } catch (e: any) { toast.error(e.message); }
  };
  const saveInfo = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      const r = await api('/profile', { method: 'PATCH', body: { firstName: f.firstName.trim(), lastName: f.lastName.trim(), phone: f.phone.trim() } });
      update({ firstName: r.firstName, lastName: r.lastName, phone: r.phone });
      toast.success('Profil enregistré'); reload();
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };
  const savePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (pw.newPassword !== pw.confirm) return toast.error('La confirmation ne correspond pas au nouveau mot de passe');
    setBusy(true);
    try {
      await api('/profile/password', { body: { currentPassword: pw.currentPassword, newPassword: pw.newPassword } });
      toast.success('Mot de passe modifié'); setPw({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };

  const s = score(pw.newPassword);
  const fullName = data ? `${data.firstName} ${data.lastName}` : '';

  return (
    <>
      <PageHeader title="Mon profil" count="Vos informations, votre sécurité et l'apparence de l'application" />
      <ErrorBanner msg={error} />
      <Card className="mb-6">
        {loading && !data ? <Skeleton className="h-24 w-full" /> : data && (
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <PhotoPicker name={fullName} value={data.avatar} onChange={savePhoto} px={160} size={96} />
              <h2 className="mt-4 text-xl font-semibold text-ink">{fullName}</h2>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge tone={ROLE_TONE[data.role]}>{ROLE_LABEL[data.role]}</Badge>
                {data.school?.name && <span className="text-sm text-muted">{data.school.name}</span>}
              </div>
            </div>
            <dl className="grid gap-x-10 gap-y-3 text-sm sm:grid-cols-2">
              <div><dt className="text-xs text-muted">E-mail</dt><dd className="font-medium text-ink">{data.email}</dd></div>
              <div><dt className="text-xs text-muted">Téléphone</dt><dd className="font-medium text-ink">{data.phone || 'Non renseigné'}</dd></div>
              <div><dt className="text-xs text-muted">Membre depuis</dt><dd className="font-medium text-ink">{fmtDate(data.createdAt)}</dd></div>
            </dl>
          </div>
        )}
      </Card>

      <Tabs value={tab} onChange={(v: string) => setSp({ tab: v }, { replace: true })}
        tabs={[{ value: 'info', label: 'Informations' }, { value: 'security', label: 'Sécurité' }, { value: 'appearance', label: 'Apparence' }]} />

      {tab === 'info' && (
        <Card className="max-w-2xl">
          <CardTitle>Informations personnelles</CardTitle>
          <form onSubmit={saveInfo} className="grid gap-4 sm:grid-cols-2">
            <Field label="Prénom" required><input className={inp} value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} required maxLength={80} /></Field>
            <Field label="Nom" required><input className={inp} value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} required maxLength={80} /></Field>
            <Field label="Téléphone"><input className={inp} type="tel" inputMode="tel" placeholder="+216 20 000 000" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} maxLength={30} /></Field>
            <Field label="E-mail"><input className={inp} value={data?.email ?? ''} disabled /></Field>
            <p className="text-xs text-muted sm:col-span-2">L'adresse e-mail sert d'identifiant. Pour la changer, contactez la direction de l'établissement.</p>
            <div className="sm:col-span-2"><Btn type="submit" loading={busy}>Enregistrer</Btn></div>
          </form>
        </Card>
      )}

      {tab === 'security' && (
        <Card className="max-w-2xl">
          <CardTitle>Changer le mot de passe</CardTitle>
          <form onSubmit={savePassword} className="space-y-4">
            <Field label="Mot de passe actuel" required><input className={inp} type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required /></Field>
            <Field label="Nouveau mot de passe (8 caractères min.)" required><input className={inp} type="password" autoComplete="new-password" minLength={8} maxLength={72} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required /></Field>
            {pw.newPassword && (
              <div aria-live="polite">
                <div className="flex gap-1" aria-hidden="true">
                  {[1, 2, 3, 4].map((i) => <span key={i} className={cx('h-1.5 flex-1 rounded-full', i <= s ? (s <= 1 ? 'bg-danger' : s === 2 ? 'bg-warn' : 'bg-ok') : 'bg-surface2')} />)}
                </div>
                <p className="mt-1 text-xs text-muted">Robustesse : <span className="font-medium text-ink">{STRENGTH[s]}</span></p>
              </div>
            )}
            <Field label="Confirmer le nouveau mot de passe" required><input className={inp} type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} required /></Field>
            <Btn type="submit" icon="key" loading={busy}>Modifier le mot de passe</Btn>
          </form>
        </Card>
      )}

      {tab === 'appearance' && (
        <div className="grid max-w-3xl gap-6">
          <Card>
            <CardTitle>Thème</CardTitle>
            <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label="Thème">
              {MODES.map(([id, label, icon]) => (
                <button key={id} type="button" aria-pressed={theme === id} onClick={() => setTheme(id)}
                  className={cx('flex h-16 items-center gap-3 rounded-xl border px-4 text-left text-sm font-medium transition-colors',
                    theme === id ? 'border-brand bg-brand/10 text-ink' : 'border-line text-muted hover:bg-surface2')}>
                  <Icon name={icon} />
                  <span className="flex-1">{label}</span>
                  {theme === id && <Icon name="check" size={16} className="text-brand-text" />}
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted">« Système » suit le réglage clair ou sombre de votre appareil.</p>
          </Card>
          <Card>
            <CardTitle>Couleur d'accent</CardTitle>
            <div className="flex flex-wrap gap-4" role="group" aria-label="Couleur d'accent">
              {ACCENTS.map((a) => (
                <button key={a.id} type="button" aria-pressed={accent === a.id} onClick={() => setAccent(a.id)} className="flex flex-col items-center gap-1.5 text-xs text-muted">
                  <span className="grid h-11 w-11 place-items-center rounded-full text-white transition-shadow"
                    style={{ backgroundColor: a.hex, boxShadow: accent === a.id ? `0 0 0 2px var(--surface), 0 0 0 4px ${a.hex}` : undefined }}>
                    {accent === a.id && <Icon name="check" size={18} />}
                  </span>
                  <span className={accent === a.id ? 'font-medium text-ink' : ''}>{a.label}</span>
                </button>
              ))}
            </div>
            <p className="mt-4 text-xs text-muted">Ces préférences sont enregistrées sur cet appareil.</p>
          </Card>
        </div>
      )}
    </>
  );
}
