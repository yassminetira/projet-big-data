import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { blobUrl } from '../api';
import { Btn, ErrorBanner, PageHeader, Skeleton } from '../ui';

export default function Receipt() {
  const { id } = useParams();
  const nav = useNavigate();
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    let u = '';
    blobUrl(`/payments/${id}/receipt`).then((x) => { u = x; setUrl(x); }).catch((e) => setErr(e.message));
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [id]);
  return (
    <>
      <PageHeader title="Reçu de paiement">
        {url && <a href={url} download={`recu-${id}.pdf`} className="inline-flex h-11 items-center rounded-lg border border-line px-4 text-sm font-semibold text-ink hover:bg-surface2 sm:h-10">Télécharger</a>}
        <Btn variant="secondary" icon="arrowLeft" onClick={() => nav('/payments')}>Retour</Btn>
      </PageHeader>
      <ErrorBanner msg={err} />
      {!url && !err && <Skeleton className="h-96 w-full" />}
      {url && <iframe title="Reçu" src={url} className="h-[75vh] w-full rounded-xl border border-line bg-white" />}
    </>
  );
}
