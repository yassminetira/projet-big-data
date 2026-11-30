import { ChangeEvent, useRef, useState } from 'react';
import { Avatar, Btn } from './ui';
import { useToast } from './toast';

/** Recadre en carre au centre, redimensionne et compresse en JPEG (data URL). */
export function resizeImage(file: File, px = 160, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('Choisissez une image (JPG, PNG ou WebP)'));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(img.width, img.height);
      const c = document.createElement('canvas');
      c.width = c.height = px;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, px, px);
      ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, px, px);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image illisible (formats acceptés : JPG, PNG, WebP)')); };
    img.src = url;
  });
}

export function PhotoPicker({ name, value, onChange, px = 160, size = 80 }: any) {
  const ref = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return toast.error('Image trop lourde (10 Mo maximum)');
    setBusy(true);
    try { await onChange(await resizeImage(file, px)); }
    catch (err: any) { toast.error(err.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="flex items-center gap-4">
      <Avatar name={name || '?'} src={value || null} size={size} />
      <div>
        <div className="flex flex-wrap gap-2">
          <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label="Choisir une photo" onChange={pick} />
          <Btn variant="secondary" icon="camera" loading={busy} onClick={() => ref.current?.click()}>{value ? 'Changer la photo' : 'Ajouter une photo'}</Btn>
          {value && <Btn variant="ghost" icon="trash" onClick={() => onChange(null)}>Retirer</Btn>}
        </div>
        <p className="mt-1.5 text-xs text-muted">JPG, PNG ou WebP. La photo est recadrée en carré.</p>
      </div>
    </div>
  );
}
