import { ChangeEvent, useRef } from 'react';
import { downloadFile } from './api';
import { Icon } from './icons';
import { useToast } from './toast';
import { Btn } from './ui';

export const MAX_MB = 8;
const ALLOWED = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt'];
export const ACCEPT = ALLOWED.map((e) => `.${e}`).join(',');
export const fmtSize = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} Ko` : `${(n / 1024 / 1024).toFixed(1)} Mo`);

function valid(f: File, toast: any) {
  const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
  if (!ALLOWED.includes(ext)) { toast.error(`${f.name} : type de fichier non autorisé`); return false; }
  if (f.size === 0) { toast.error(`${f.name} : fichier vide`); return false; }
  if (f.size > MAX_MB * 1024 * 1024) { toast.error(`${f.name} : ${MAX_MB} Mo maximum`); return false; }
  return true;
}

export function UploadButton({ onFiles, loading, disabled, label = 'Ajouter un fichier', multiple = true, variant = 'secondary' }: any) {
  const ref = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files ?? []);
    e.target.value = '';
    const ok = list.filter((f) => valid(f, toast));
    if (ok.length) onFiles(ok);
  };
  return (
    <>
      <input ref={ref} type="file" multiple={multiple} accept={ACCEPT} className="sr-only" tabIndex={-1} aria-label={label} onChange={pick} />
      <Btn variant={variant} icon="upload" loading={loading} disabled={disabled} onClick={() => ref.current?.click()}>{label}</Btn>
    </>
  );
}

export function AttachmentList({ files, onRemove, empty }: { files: any[]; onRemove?: (f: any) => void; empty?: string }) {
  const toast = useToast();
  if (!files?.length) return empty ? <p className="text-sm text-muted">{empty}</p> : null;
  return (
    <ul className="space-y-1.5">
      {files.map((f) => (
        <li key={f.id} className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm">
          <Icon name="paperclip" size={16} className="text-muted" />
          <button type="button" title="Télécharger" onClick={() => downloadFile(`/files/${f.id}`, f.name).catch((e) => toast.error(e.message))}
            className="min-w-0 flex-1 truncate text-left text-ink hover:underline">{f.name}</button>
          <span className="shrink-0 text-xs text-muted">{fmtSize(f.size)}</span>
          {onRemove && (
            <button type="button" aria-label={`Retirer ${f.name}`} onClick={() => onRemove(f)}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-danger hover:bg-surface2"><Icon name="trash" size={15} /></button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Selection de fichiers avant envoi (ils partent a l'enregistrement du formulaire). */
export function FilePicker({ files, onChange, max = 5, label = 'Ajouter des fichiers' }: any) {
  const toast = useToast();
  const add = (list: File[]) => {
    const next = [...files, ...list];
    if (next.length > max) toast.error(`${max} fichiers maximum`);
    onChange(next.slice(0, max));
  };
  return (
    <div>
      <UploadButton label={label} onFiles={add} disabled={files.length >= max} />
      <p className="mt-1.5 text-xs text-muted">PDF, images, Word, Excel, PowerPoint ou texte · {MAX_MB} Mo maximum par fichier.</p>
      {files.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {files.map((f: File, i: number) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm">
              <Icon name="paperclip" size={16} className="text-muted" />
              <span className="min-w-0 flex-1 truncate text-ink">{f.name}</span>
              <span className="text-xs text-muted">{fmtSize(f.size)}</span>
              <button type="button" aria-label={`Retirer ${f.name}`} onClick={() => onChange(files.filter((_: File, j: number) => j !== i))}
                className="grid h-8 w-8 place-items-center rounded-lg text-danger hover:bg-surface2"><Icon name="x" size={15} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
