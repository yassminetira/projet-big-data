import { FormEvent, useEffect, useState } from 'react';
import { api } from '../api';
import { useSchool } from '../school';
import { useToast } from '../toast';
import { Btn, Card, CardTitle, ConfirmDialog, Field, PageHeader, inp } from '../ui';

export default function Settings() {
  const { year, name, setSchool } = useSchool();
  const toast = useToast();
  const [f, setF] = useState({ name: '', currentYear: '' });
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { setF({ name: name ?? '', currentYear: year }); }, [name, year]);
  const [a] = year.split('-').map(Number);
  const next = `${a + 1}-${a + 2}`;

  const save = async () => {
    setBusy(true);
    try {
      const r = await api('/school', { method: 'PATCH', body: f });
      setSchool(r); toast.success('Paramètres enregistrés'); setConfirm(false);
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const submit = (e: FormEvent) => { e.preventDefault(); if (f.currentYear !== year) setConfirm(true); else save(); };

  return (
    <>
      <PageHeader title="Paramètres" count="Établissement et année scolaire" />
      <Card className="max-w-2xl">
        <CardTitle>Établissement</CardTitle>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Nom de l'école" required><input className={inp} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required minLength={2} /></Field>
          <Field label="Année scolaire active" required>
            <div className="flex gap-2">
              <input className={inp} value={f.currentYear} onChange={(e) => setF({ ...f, currentYear: e.target.value })} required pattern="\d{4}-\d{4}" title="Format 2026-2027" />
              <Btn variant="secondary" onClick={() => setF({ ...f, currentYear: next })} className="whitespace-nowrap">Passer à {next}</Btn>
            </div>
          </Field>
          <p className="text-sm text-muted">Les nouveaux paiements, reçus, classes, contrôles et bulletins utilisent l'année active. Les données des années précédentes sont conservées.</p>
          <Btn type="submit" loading={busy && !confirm}>Enregistrer</Btn>
        </form>
      </Card>
      <ConfirmDialog open={confirm} loading={busy} confirmLabel="Changer d'année" onCancel={() => setConfirm(false)} onConfirm={save}
        title={`Passer à l'année ${f.currentYear} ?`}
        message="Les nouveaux reçus seront numérotés pour cette année et les soldes seront calculés avec la grille tarifaire de cette année. Pensez à la saisir dans Tarifs." />
    </>
  );
}
