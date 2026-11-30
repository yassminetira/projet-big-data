import { FormEvent, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { useToast } from '../toast';
import { Tabs } from '../ui2';
import { Btn, ConfirmDialog, EmptyState, ErrorBanner, Field, Modal, ModalActions, PageHeader, RowMenu, Skeleton, cx, inp, useApi } from '../ui';
import { Icon } from '../icons';

const DAYS = ['', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const hh = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const TONES = ['bg-brand/10 border-brand/30', 'bg-info/10 border-info/30', 'bg-special/10 border-special/30', 'bg-warn/10 border-warn/30', 'bg-ok/10 border-ok/30'];
const toneOf = (s: string) => TONES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length];
const blank = { classId: '', subjectId: '', teacherId: '', roomId: '', weekday: 1, start: '08:00', end: '09:00' };

export default function Timetable() {
  const { user } = useAuth();
  const toast = useToast();
  const admin = user.role === 'ADMIN';
  const [mode, setMode] = useState('class');
  const [target, setTarget] = useState('');
  const [view, setView] = useState('week');
  const [day, setDay] = useState(Math.min(7, new Date().getDay() || 7));
  const classes = useApi<any[]>(admin ? '/classes' : null);
  const teachers = useApi<any[]>(admin ? '/users?role=TEACHER' : null);
  const rooms = useApi<any[]>(admin ? '/rooms' : null);
  const subjects = useApi<any[]>(admin ? '/subjects' : null);
  const path = admin ? (target ? `/timetable?${mode}Id=${target}` : null) : '/timetable';
  const { data, error, loading, reload } = useApi<any[]>(path);

  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [f, setF] = useState<any>(blank);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<any>(null);

  useEffect(() => { if (admin && !target && mode === 'class' && classes.data?.length) setTarget(classes.data[0].id); }, [admin, target, mode, classes.data]);

  const options = mode === 'class' ? (classes.data ?? []).map((c) => ({ id: c.id, label: `${c.level} ${c.section}` }))
    : mode === 'teacher' ? (teachers.data ?? []).filter((t) => t.isActive).map((t) => ({ id: t.id, label: `${t.firstName} ${t.lastName}` }))
    : (rooms.data ?? []).map((r) => ({ id: r.id, label: r.name }));

  const by = useMemo(() => {
    const m: Record<number, any[]> = {};
    for (const s of data ?? []) (m[s.weekday] ||= []).push(s);
    return m;
  }, [data]);
  const days = [1, 2, 3, 4, 5, 6, ...(by[7]?.length ? [7] : [])];
  const shown = view === 'day' ? [day] : days;

  const level = classes.data?.find((c) => c.id === f.classId)?.level;
  const subs = (subjects.data ?? []).filter((s) => !level || s.level === level);

  const openNew = (weekday = 1) => { setEditId(null); setErr(''); setF({ ...blank, weekday, classId: mode === 'class' ? target : '', teacherId: mode === 'teacher' ? target : '', roomId: mode === 'room' ? target : '' }); setOpen(true); };
  const openEdit = (s: any) => { setEditId(s.id); setErr(''); setF({ classId: s.classId, subjectId: s.subjectId, teacherId: s.teacherId, roomId: s.roomId ?? '', weekday: s.weekday, start: hh(s.startMin), end: hh(s.endMin) }); setOpen(true); };

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    const body = { classId: f.classId, subjectId: f.subjectId, teacherId: f.teacherId, roomId: f.roomId || null, weekday: Number(f.weekday), start: f.start, end: f.end };
    try {
      if (editId) await api(`/timetable/${editId}`, { method: 'PATCH', body }); else await api('/timetable', { body });
      toast.success(editId ? 'Cours modifié' : 'Cours ajouté'); setOpen(false); reload();
    } catch (ex: any) { setErr(ex.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await api(`/timetable/${del.id}`, { method: 'DELETE' }); toast.success('Cours supprimé'); reload(); }
    catch (ex: any) { toast.error(ex.message); } finally { setBusy(false); setDel(null); }
  };

  const SlotCard = ({ s }: { s: any }) => (
    <div className={cx('rounded-lg border p-3 text-sm', toneOf(s.subject.name))}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-medium text-muted"><Icon name="clock" size={13} />{hh(s.startMin)} - {hh(s.endMin)}</div>
          <div className="mt-1 font-semibold text-ink">{s.subject.name}</div>
        </div>
        {admin && <RowMenu items={[{ label: 'Modifier', icon: 'edit', onClick: () => openEdit(s) }, { label: 'Supprimer', icon: 'trash', danger: true, onClick: () => setDel(s) }]} />}
      </div>
      <div className="mt-1 text-xs text-muted">{s.class.level} {s.class.section} · {s.teacher.firstName} {s.teacher.lastName}</div>
      <div className="text-xs text-muted">{s.room ? `Salle ${s.room.name}` : 'Salle non précisée'}</div>
    </div>
  );

  return (
    <>
      <PageHeader title="Emploi du temps" count={`${data?.length ?? 0} cours`}>
        {admin && <Btn icon="plus" onClick={() => openNew(view === 'day' ? day : 1)}>Ajouter un cours</Btn>}
      </PageHeader>
      <ErrorBanner msg={error} />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        {admin && (
          <>
            <div className="w-40"><Field label="Afficher par"><select className={inp} value={mode} onChange={(e) => { setMode(e.target.value); setTarget(''); }}>
              <option value="class">Classe</option><option value="teacher">Enseignant</option><option value="room">Salle</option></select></Field></div>
            <div className="w-56"><Field label={mode === 'class' ? 'Classe' : mode === 'teacher' ? 'Enseignant' : 'Salle'}><select className={inp} value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Choisir</option>{options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></Field></div>
          </>
        )}
        <div className="w-40"><Field label="Vue"><select className={inp} value={view} onChange={(e) => setView(e.target.value)}><option value="week">Semaine</option><option value="day">Jour</option></select></Field></div>
      </div>
      {view === 'day' && <Tabs value={String(day)} onChange={(v: string) => setDay(Number(v))} tabs={days.map((d) => ({ value: String(d), label: DAYS[d], count: by[d]?.length ?? 0 }))} />}

      {admin && !target && <EmptyState icon="calendar" title="Choisissez un élément à afficher" text="Sélectionnez une classe, un enseignant ou une salle." />}
      {loading && !data && path && <div className="grid gap-4 md:grid-cols-3"><Skeleton className="h-32" /><Skeleton className="h-32" /><Skeleton className="h-32" /></div>}
      {data && data.length === 0 && <EmptyState icon="calendar" title="Aucun cours planifié" text={admin ? "Ajoutez un cours avec le bouton « Ajouter un cours »." : "L'emploi du temps n'a pas encore été publié."} />}
      {data && data.length > 0 && (
        <div className={cx('grid gap-4', view === 'day' ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3 xl:grid-cols-6')}>
          {shown.map((d) => (
            <section key={d} aria-label={DAYS[d]}>
              <h2 className="mb-2 text-sm font-semibold text-ink">{DAYS[d]}</h2>
              <div className="space-y-2">
                {(by[d] ?? []).map((s) => <SlotCard key={s.id} s={s} />)}
                {!by[d]?.length && <p className="rounded-lg border border-dashed border-line p-3 text-center text-xs text-muted">Aucun cours</p>}
              </div>
            </section>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} wide title={editId ? 'Modifier le cours' : 'Ajouter un cours'} description="Un conflit est signalé si l'enseignant, la classe ou la salle est déjà occupé sur ce créneau.">
        <form onSubmit={submit}>
          <ErrorBanner msg={err} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Classe" required><select className={inp} value={f.classId} onChange={(e) => setF({ ...f, classId: e.target.value, subjectId: '' })} required>
              <option value="">Choisir</option>{classes.data?.map((c) => <option key={c.id} value={c.id}>{c.level} {c.section}</option>)}</select></Field>
            <Field label="Matière" required><select className={inp} value={f.subjectId} onChange={(e) => setF({ ...f, subjectId: e.target.value })} required>
              <option value="">Choisir</option>{subs.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.level})</option>)}</select></Field>
            <Field label="Enseignant" required><select className={inp} value={f.teacherId} onChange={(e) => setF({ ...f, teacherId: e.target.value })} required>
              <option value="">Choisir</option>{(teachers.data ?? []).filter((t) => t.isActive).map((t) => <option key={t.id} value={t.id}>{t.lastName} {t.firstName}</option>)}</select></Field>
            <Field label="Salle"><select className={inp} value={f.roomId} onChange={(e) => setF({ ...f, roomId: e.target.value })}>
              <option value="">Non précisée</option>{(rooms.data ?? []).filter((r) => r.isAvailable || r.id === f.roomId).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
            <Field label="Jour" required><select className={inp} value={f.weekday} onChange={(e) => setF({ ...f, weekday: e.target.value })}>
              {[1, 2, 3, 4, 5, 6, 7].map((d) => <option key={d} value={d}>{DAYS[d]}</option>)}</select></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Début" required><input className={inp} type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} required /></Field>
              <Field label="Fin" required><input className={inp} type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} required /></Field>
            </div>
          </div>
          <ModalActions><Btn variant="secondary" onClick={() => setOpen(false)}>Annuler</Btn><Btn type="submit" loading={busy}>Enregistrer</Btn></ModalActions>
        </form>
      </Modal>
      <ConfirmDialog open={!!del} loading={busy} confirmLabel="Supprimer" onCancel={() => setDel(null)} onConfirm={remove}
        title="Supprimer ce cours ?" message={`${del?.subject?.name ?? ''} - ${DAYS[del?.weekday ?? 0]} ${del ? hh(del.startMin) : ''} sera retiré de l'emploi du temps.`} />
    </>
  );
}
