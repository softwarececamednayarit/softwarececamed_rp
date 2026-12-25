import { useEffect, useRef, useState } from 'react';
import archivosService from '../services/archivosService';

export default function PdfPreview({ file, onClose }) {
  const dialog = useRef(null);
  const [pdfUrl, setPdfUrl] = useState(null);
  const [error, setError] = useState(null);
  const { id, nombreOriginal } = file;

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl;
    if (!dialog.current.open) dialog.current.showModal();

    archivosService.obtenerPdf(id, controller.signal)
      .then(pdf => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(pdf);
        setPdfUrl(objectUrl);
      })
      .catch(requestError => {
        if (controller.signal.aborted) return;
        setError(requestError.response?.status === 403
          ? 'No tienes permiso para ver este archivo.'
          : 'No se pudo abrir el PDF.');
      });

    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="pdf-preview-title"
      onClose={onClose}
      className="fixed inset-0 m-auto w-[min(95vw,70rem)] max-w-none rounded-2xl bg-white p-0 backdrop:bg-slate-900/60"
    >
      <header className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3">
        <h2 id="pdf-preview-title" className="truncate font-semibold text-slate-900">{nombreOriginal || 'Archivo PDF'}</h2>
        <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold">
          Cerrar
        </button>
      </header>
      {pdfUrl && <iframe src={pdfUrl} title={nombreOriginal || 'Archivo PDF'} className="h-[75vh] w-full" />}
      {!pdfUrl && <p role={error ? 'alert' : 'status'} className="p-5 text-sm text-slate-700">{error || 'Cargando PDF...'}</p>}
    </dialog>
  );
}
