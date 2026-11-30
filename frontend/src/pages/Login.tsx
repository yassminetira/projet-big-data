import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { Icon } from '../icons';
import { Btn, ErrorBanner, Field, inp } from '../ui';

const DEMO = [['Direction', 'admin.a@demo.tn'], ['Enseignant', 'prof.a@demo.tn'], ['Parent', 'parent.a@demo.tn'], ['Comptable', 'compta.a@demo.tn']];

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await login(email.trim(), password); const r = sessionStorage.getItem('redirect'); sessionStorage.removeItem('redirect'); nav(r || '/'); }
    catch (err: any) { setError(err.message === 'Failed to fetch' ? "Impossible de joindre le serveur. Vérifiez que l'API est démarrée." : err.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-side p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand"><Icon name="cap" size={22} /></span>
          <span className="text-xl font-semibold">EduSchool</span>
        </div>
        <div>
          <h2 className="max-w-md text-3xl font-semibold leading-tight">La gestion scolaire, simple et centralisée.</h2>
          <ul className="mt-8 space-y-3 text-slate-300">
            {['Élèves, classes, notes et bulletins', 'Paiements et reçus automatiques', 'Chaque école dans son espace isolé'].map((t) => (
              <li key={t} className="flex items-center gap-3"><span className="grid h-6 w-6 place-items-center rounded-full bg-brand/20 text-brand"><Icon name="check" size={14} /></span>{t}</li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-slate-400">© EduSchool</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="anim-pop w-full max-w-sm">
          <h1 className="text-2xl font-semibold text-ink">Connexion</h1>
          <p className="mb-6 mt-1 text-sm text-muted">Accédez à votre espace.</p>
          <ErrorBanner msg={error} />
          <form onSubmit={submit} className="space-y-4">
            <Field label="Adresse e-mail" required><input className={inp} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
            <Field label="Mot de passe" required><input className={inp} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
            <Btn type="submit" loading={busy} className="w-full">Se connecter</Btn>
          </form>
          {import.meta.env.DEV && (
            <div className="mt-6 border-t border-line pt-4">
              <p className="mb-2 text-xs text-muted">Comptes de démonstration (mot de passe Passw0rd!)</p>
              <div className="flex flex-wrap gap-2">
                {DEMO.map(([l, m]) => (
                  <button key={m} type="button" onClick={() => { setEmail(m); setPassword('Passw0rd!'); }}
                    className="rounded-lg border border-line px-3 py-1.5 text-xs text-ink hover:bg-surface2">{l}</button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
