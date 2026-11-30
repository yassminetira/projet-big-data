import { FormEvent, useEffect, useState } from 'react';
import { api, upload } from '../api';
import { useAuth } from '../auth';
import { useToast } from '../toast';
import { AttachmentList, FilePicker, UploadButton } from '../attachments';
import { Tabs, ta } from '../ui2';
import { Avatar, Badge, Btn, Card, ConfirmDialog, DataTable, EmptyState, ErrorBanner, Field, Modal, ModalActions, PageHeader, RowMenu, Skeleton, cx, inp, useApi } from '../ui';

const ST: Record<string, [string, string]> = {
  TODO: ['info', 'À faire'], SUBMITTED: ['ok', 'Rendu'], LATE: ['warn', 'Rendu en retard'], GRADED: ['special', 'Noté'], MISSING: ['danger', 'Non rendu'],
};
const pad = (n: number) => String(n).padStart(2, '0');
const toInput = (iso: string | Date) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtDT = (iso: string) => new Date(iso).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const defaultDue = () => { const d = new Date(); d.setDate(d.getDate() + 7); d.setHours(18, 0, 0, 0); return toInput(d); };
const rel = (iso: string) => {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms < 0) return 'Date dépassée';
  const d = Math.floor(ms / 86400000);
  return d === 0 ? "Aujourd'hui" : d === 1 ? 'Demain' : `Dans ${d} jours`;
};

/* ---------- Formulaire (enseignant / direction) ---------- */
function HomeworkForm({ state, classes, subjects, onClose, onSaved }: any) {
  const toast = useToast();
  const edit = state?.edit;
  const [f, setF] = useState<any>({});
  const [files, setFiles] = useState<File[]>([]);
  const [existing, setExisting] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!state) return;
    setFiles([]);
    if (edit) {
      setF({ title: edit.title, description: edit.description, dueDate: toInput(edit.dueDate), maxScore: edit.maxScore });
      setExisting(edit.attachments.filter((a: any) => a.kind === 'HOMEWORK'));
    } else {
      setF({ classId: '', subjectId: '', title: '', description: '', dueDate: defaultDue(), maxScore: 20 });
      setExisting([]);
    }
  }, [state]);

  const lvl = classes?.find((c: any) => c.id === f.classId)?.level;
  const subs = (subjects ?? []).filter((s: any) => !lvl || s.level === lvl);

  const dropExisting = async (a: any) => {
    try { await api(`/homeworks/${edit.id}/attachments/${a.id}`, { method: 'DELETE' }); setExisting((x) => x.filter((y) => y.id !== a.id)); }
    catch (e: any) { toast.error(e.message); }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      let id = edit?.id;
      const common = { title: f.title.trim(), description: f.description, dueDate: new Date(f.dueDate).toISOString(), maxScore: Number(f.maxScore) };
      if (edit) await api(`/homeworks/${id}`, { method: 'PATCH', body: common });
      else id = (await api('/homeworks', { body: { ...common, classId: f.classId, subjectId: f.subjectId } })).id;
      for (const file of files) {
        try { await upload(`/homeworks/${id}/attachments?kind=HOMEWORK`, file); }
        catch (ex: any) { toast.error(`${file.name} : ${ex.message}`); }
      }
      toast.success(edit ? 'Devoir modifié' : 'Devoir publié');
      onSaved();
    } catch (ex: any) { toast.error(ex.message); } finally { setBusy(false); }
  };

  return (
    <Modal open={!!state} onClose={onClose} wide title={edit ? 'Modifier le devoir' : 'Nouveau devoir'}
      description={edit ? 'La classe et la matière ne peuvent pas être modifiées.' : 'Les élèves et parents de la classe seront notifiés.'}>
      <form onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          {!edit && <Field label="Classe" required><select className={inp} value={f.classId ?? ''} onChange={(e) => setF({ ...f, classId: e.target.value, subjectId: '' })} required>
            <option value="">Choisir</option>{classes?.map((c: any) => <option key={c.id} value={c.id}>{c.level} {c.section}</option>)}</select></Field>}
          {!edit && <Field label="Matière" required><select className={inp} value={f.subjectId ?? ''} onChange={(e) => setF({ ...f, subjectId: e.target.value })} required>
            <option value="">Choisir</option>{subs.map((s: any) => <option key={s.id} value={s.id}>{s.name} ({s.level})</option>)}</select></Field>}
          <div className="sm:col-span-2"><Field label="Titre" required><input className={inp} value={f.title ?? ''} onChange={(e) => setF({ ...f, title: e.target.value })} required maxLength={200} /></Field></div>
          <div className="sm:col-span-2"><Field label="Consignes" required><textarea className={`${ta} min-h-32`} value={f.description ?? ''} onChange={(e) => setF({ ...f, description: e.target.value })} required maxLength={10000} /></Field></div>
          <Field label="À rendre pour le" required><input className={inp} type="datetime-local" value={f.dueDate ?? ''} onChange={(e) => setF({ ...f, dueDate: e.target.value })} required /></Field>
          <Field label="Barème (sur)" required><input className={inp} type="number" min="1" step="0.5" value={f.maxScore ?? 20} onChange={(e) => setF({ ...f, maxScore: e.target.value })} required /></Field>
        </div>
        <div className="mt-5">
          <h3 className="mb-2 text-sm font-semibold text-ink">Pièces jointes</h3>
          {existing.length > 0 && <div className="mb-3"><AttachmentList files={existing} onRemove={dropExisting} /></div>}
          <FilePicker files={files} onChange={setFiles} max={10} />
        </div>
        <ModalActions><Btn variant="secondary" onClick={onClose}>Annuler</Btn><Btn type="submit" loading={busy}>{edit ? 'Enregistrer' : 'Publier'}</Btn></ModalActions>
      </form>
    </Modal>
  );
}

/* ---------- Depots (enseignant / direction) ---------- */
function Submissions({ hw, onClose, onChanged }: any) {
  const toast = useToast();
  const { data, loading, reload } = useApi<any>(hw ? `/homeworks/${hw.id}/submissions` : null);
  const [g, setG] = useState<Record<string, { score: string; comment: string }>>({});
  const [busyId, setBusyId] = useState('');
  const [up, setUp] = useState(false);

  useEffect(() => {
    if (data) setG(Object.fromEntries(data.rows.filter((r: any) => r.submission).map((r: any) => [r.studentId, { score: r.submission.score ?? '', comment: r.submission.comment ?? '' }])));
  }, [data]);

  const corrections = (hw?.attachments ?? []).filter((a: any) => a.kind === 'CORRECTION');
  const addCorrection = async (files: File[]) => {
    setUp(true);
    for (const f of files) { try { await upload(`/homeworks/${hw.id}/attachments?kind=CORRECTION`, f); toast.success('Corrigé ajouté'); } catch (e: any) { toast.error(`${f.name} : ${e.message}`); break; } }
    setUp(false); onChanged();
  };
  const dropCorrection = async (a: any) => {
    try { await api(`/homeworks/${hw.id}/attachments/${a.id}`, { method: 'DELETE' }); onChanged(); } catch (e: any) { toast.error(e.message); }
  };
  const save = async (studentId: string) => {
    const v = g[studentId];
    if (v.score === '' || Number.isNaN(Number(v.score))) return toast.error('Saisissez une note');
    setBusyId(studentId);
    try {
      await api(`/homeworks/${hw.id}/submissions/${studentId}/grade`, { method: 'PUT', body: { score: Number(v.score), comment: v.comment || undefined } });
      toast.success('Note enregistrée et publiée'); reload(); onChanged();
    } catch (e: any) { toast.error(e.message); } finally { setBusyId(''); }
  };

  return (
    <Modal open={!!hw} onClose={onClose} wide title={hw ? hw.title : ''} description={hw ? `${hw.class.level} ${hw.class.section} · à rendre le ${fmtDT(hw.dueDate)} · barème sur ${hw.maxScore}` : ''}>
      {hw && (
        <>
          <section className="mb-6">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink">Corrigé</h3>
              <UploadButton label="Ajouter un corrigé" onFiles={addCorrection} loading={up} />
            </div>
            <AttachmentList files={corrections} onRemove={dropCorrection} empty="Aucun corrigé. Il sera visible des élèves et parents après la date de remise." />
          </section>
          <h3 className="mb-2 text-sm font-semibold text-ink">Travaux des élèves</h3>
          {loading && !data && <Skeleton className="h-24" />}
          {data?.rows.length === 0 && <EmptyState icon="users" title="Aucun élève dans cette classe" />}
          <ul className="space-y-3">
            {data?.rows.map((r: any) => (
              <li key={r.studentId} className="rounded-xl border border-line p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <Avatar name={`${r.firstName} ${r.lastName}`} size={32} />
                    <div>
                      <div className="text-sm font-medium text-ink">{r.lastName} {r.firstName}</div>
                      {r.submission && <div className="text-xs text-muted">Déposé le {fmtDT(r.submission.submittedAt)}</div>}
                    </div>
                  </div>
                  <Badge tone={ST[r.status][0]}>{ST[r.status][1]}</Badge>
                </div>
                {r.submission && (
                  <>
                    <div className="mt-3"><AttachmentList files={r.submission.files} /></div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-[120px_1fr_auto] sm:items-end">
                      <Field label={`Note / ${hw.maxScore}`}><input className={inp} type="number" min="0" max={hw.maxScore} step="0.25" value={g[r.studentId]?.score ?? ''}
                        onChange={(e) => setG({ ...g, [r.studentId]: { ...g[r.studentId], score: e.target.value } })} /></Field>
                      <Field label="Commentaire"><input className={inp} maxLength={1000} value={g[r.studentId]?.comment ?? ''}
                        onChange={(e) => setG({ ...g, [r.studentId]: { ...g[r.studentId], comment: e.target.value } })} /></Field>
                      <Btn variant="secondary" loading={busyId === r.studentId} onClick={() => save(r.studentId)}>{r.submission.gradedAt ? 'Mettre à jour' : 'Noter'}</Btn>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  );
}

function StaffView() {
  const toast = useToast();
  const [classId, setClassId] = useState('');
  const [tab, setTab] = useState('upcoming');
  const { data, error, loading, reload } = useApi<any[]>(`/homeworks${classId ? `?classId=${classId}` : ''}`);
  const classes = useApi<any[]>('/classes');
  const subjects = useApi<any[]>('/subjects');
  const [form, setForm] = useState<any>(null);
  const [subId, setSubId] = useState<string | null>(null);
  const [del, setDel] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const now = Date.now();
  const all = data ?? [];
  const upcoming = all.filter((h) => new Date(h.dueDate).getTime() >= now).sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
  const past = all.filter((h) => new Date(h.dueDate).getTime() < now);
  const subHw = all.find((h) => h.id === subId) ?? null;

  const remove = async () => {
    setBusy(true);
    try {
      await api(`/homeworks/${del.id}${del.submissionCount > 0 ? '?force=true' : ''}`, { method: 'DELETE' });
      toast.success('Devoir supprimé'); reload();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); setDel(null); }
  };

  const cols = [
    { key: 't', header: 'Devoir', render: (h: any) => <div><div className="font-medium">{h.title}</div><div className="text-xs text-muted">{h.subject.name} · {h.class.level} {h.class.section}</div></div> },
    { key: 'd', header: 'À rendre le', render: (h: any) => fmtDT(h.dueDate) },
    { key: 's', header: 'Dépôts', render: (h: any) => <span>{h.submissionCount} / {h.classSize}</span> },
    { key: 'a', header: <span className="sr-only">Actions</span>, className: 'text-right whitespace-nowrap', render: (h: any) => (
      <div className="flex items-center justify-end gap-1">
        <Btn variant="secondary" onClick={() => setSubId(h.id)}>Dépôts</Btn>
        <RowMenu items={[{ label: 'Modifier', icon: 'edit', onClick: () => setForm({ edit: h }) }, { label: 'Supprimer', icon: 'trash', danger: true, onClick: () => setDel(h) }]} />
      </div>) },
  ];

  return (
    <>
      <PageHeader title="Devoirs" count={`${all.length} devoir(s)`}><Btn icon="plus" onClick={() => setForm({})}>Nouveau devoir</Btn></PageHeader>
      <ErrorBanner msg={error} />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'upcoming', label: 'À venir', count: upcoming.length }, { value: 'past', label: 'Passés', count: past.length }]} />
      <div className="mb-4">
        <select className={`${inp} sm:w-56`} value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Filtrer par classe">
          <option value="">Toutes les classes</option>{classes.data?.map((c) => <option key={c.id} value={c.id}>{c.level} {c.section}</option>)}
        </select>
      </div>
      <DataTable cols={cols} rows={tab === 'upcoming' ? upcoming : past} loading={loading && !data}
        empty={<EmptyState icon="bookopen" title={tab === 'upcoming' ? 'Aucun devoir à venir' : 'Aucun devoir passé'} text="Publiez un devoir avec le bouton « Nouveau devoir »." />} />
      <HomeworkForm state={form} classes={classes.data} subjects={subjects.data} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />
      <Submissions hw={subHw} onClose={() => setSubId(null)} onChanged={reload} />
      <ConfirmDialog open={!!del} loading={busy} confirmLabel="Supprimer" onCancel={() => setDel(null)} onConfirm={remove}
        title="Supprimer ce devoir ?"
        message={del?.submissionCount > 0 ? `${del.submissionCount} travail(aux) déposé(s) par des élèves seront aussi supprimés, avec leurs fichiers et leurs notes.` : 'Le devoir et ses pièces jointes seront supprimés.'} />
    </>
  );
}

/* ---------- Eleve et parent ---------- */
function LearnerView() {
  const { user } = useAuth();
  const toast = useToast();
  const isParent = user.role === 'PARENT';
  const { data, error, loading, reload } = useApi<any[]>('/homeworks');
  const [tab, setTab] = useState('todo');
  const [busy, setBusy] = useState('');

  const done = (h: any) => h.children.length > 0 && h.children.every((c: any) => c.submission);
  const all = data ?? [];
  const byDue = (a: any, b: any) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
  const todo = all.filter((h) => !done(h)).sort(byDue);
  const finished = all.filter(done);
  const rows = tab === 'todo' ? todo : tab === 'done' ? finished : all;

  const add = async (h: any, files: File[]) => {
    setBusy(h.id); let ok = 0;
    for (const f of files) { try { await upload(`/homeworks/${h.id}/submission/files`, f); ok++; } catch (e: any) { toast.error(`${f.name} : ${e.message}`); break; } }
    if (ok) toast.success(ok > 1 ? `${ok} fichiers déposés` : 'Fichier déposé');
    setBusy(''); reload();
  };
  const removeFile = async (h: any, f: any) => {
    try { await api(`/homeworks/${h.id}/submission/files/${f.id}`, { method: 'DELETE' }); reload(); } catch (e: any) { toast.error(e.message); }
  };
  const markSeen = async (h: any) => {
    try { await api(`/homeworks/${h.id}/seen`, { method: 'POST' }); reload(); } catch (e: any) { toast.error(e.message); }
  };

  return (
    <>
      <PageHeader title="Devoirs" count={isParent ? 'Les devoirs de vos enfants' : 'Vos devoirs à rendre'} />
      <ErrorBanner msg={error} />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'todo', label: 'À faire', count: todo.length }, { value: 'done', label: 'Terminés', count: finished.length }, { value: 'all', label: 'Tous', count: all.length }]} />
      {loading && !data && <div className="space-y-4"><Skeleton className="h-40" /><Skeleton className="h-40" /></div>}
      {data && rows.length === 0 && <Card><EmptyState icon="bookopen" title="Aucun devoir ici" text={tab === 'todo' ? 'Rien à faire pour le moment.' : 'Aucun devoir dans cette catégorie.'} /></Card>}
      <div className="space-y-4">
        {rows.map((h) => {
          const consignes = h.attachments.filter((a: any) => a.kind === 'HOMEWORK');
          const corrections = h.attachments.filter((a: any) => a.kind === 'CORRECTION');
          const over = Date.now() > new Date(h.dueDate).getTime();
          return (
            <Card key={h.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><Badge tone="info">{h.subject.name}</Badge><span className="text-xs text-muted">{h.teacher.firstName} {h.teacher.lastName}</span></div>
                  <h2 className="mt-2 text-lg font-semibold text-ink">{h.title}</h2>
                </div>
                <div className="text-right text-sm">
                  <div className="font-medium text-ink">{fmtDT(h.dueDate)}</div>
                  <div className={cx('text-xs', over ? 'text-danger' : 'text-muted')}>{rel(h.dueDate)}</div>
                </div>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-ink">{h.description}</p>
              {consignes.length > 0 && <div className="mt-4"><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Consignes jointes</h3><AttachmentList files={consignes} /></div>}
              {corrections.length > 0 && <div className="mt-4"><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Correction</h3><AttachmentList files={corrections} /></div>}
              <div className="mt-4 space-y-3 border-t border-line pt-4">
                {h.children.map((c: any) => {
                  const [tone, label] = ST[c.status];
                  const sub = c.submission;
                  const editable = !isParent && !sub?.gradedAt && (!sub || sub.isLate || !over);
                  return (
                    <div key={c.studentId} className="rounded-xl bg-surface2 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-medium text-ink">{isParent ? `${c.firstName} ${c.lastName}` : 'Mon travail'}</span>
                        <Badge tone={tone}>{label}</Badge>
                      </div>
                      {sub?.gradedAt && (
                        <div className="mt-2 text-sm">
                          <span className="font-semibold text-ink">Note : {sub.score} / {h.maxScore}</span>
                          {sub.comment && <p className="mt-1 text-muted">{sub.comment}</p>}
                        </div>
                      )}
                      {sub && <div className="mt-2"><AttachmentList files={sub.files} onRemove={editable ? (f: any) => removeFile(h, f) : undefined} /></div>}
                      {editable && (
                        <div className="mt-3 flex flex-wrap items-center gap-3">
                          <UploadButton label={sub ? 'Ajouter un fichier' : 'Déposer mon travail'} loading={busy === h.id} onFiles={(fl: File[]) => add(h, fl)} />
                          {!sub && over && <span className="text-xs text-muted">La date est dépassée : le travail sera marqué « en retard ».</span>}
                        </div>
                      )}
                    </div>
                  );
                })}
                {isParent && (h.seen ? <Badge tone="ok">Vu</Badge> : <Btn variant="secondary" icon="eye" onClick={() => markSeen(h)}>Marquer comme vu</Btn>)}
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}

export default function Homework() {
  const { user } = useAuth();
  return user.role === 'ADMIN' || user.role === 'TEACHER' ? <StaffView /> : <LearnerView />;
}
