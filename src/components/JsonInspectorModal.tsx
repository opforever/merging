import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import type { JsonPreviewResponse, MergedBookSummary, SubjectId } from '../types/api';

interface JsonInspectorModalProps {
  book: MergedBookSummary | null;
  onClose: () => void;
}

export function JsonInspectorModal({ book, onClose }: JsonInspectorModalProps) {
  const [preview, setPreview] = useState<JsonPreviewResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!book) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch(`/api/books/${book.id}/json?preview=1`)
      .then((r) => r.json())
      .then((data: JsonPreviewResponse) => {
        if (!cancelled) {
          setPreview(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [book?.id]);

  if (!book) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="json-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="json-modal-title" className="font-display text-lg font-bold text-slate-900">
              {book.title} — Merged Subject JSON
            </h2>
            <p className="text-xs text-slate-500">
              {book.totalPages} continuous pages · {(book.jsonBytes / (1024 * 1024)).toFixed(2)} MB
            </p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={`/api/books/${book.id}/json`}
              download
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download JSON
            </a>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              aria-label="Close JSON inspector"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-700">Merged Source Chunks</h3>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {book.sourceChunks.map((sc, idx) => (
                <div
                  key={sc.filename}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900">
                      {idx + 1}. {sc.label}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 truncate">
                      {sc.filename}
                    </div>
                  </div>
                  <div className="font-mono text-slate-700 tabular-nums shrink-0">
                    {sc.pages} pages · {sc.kind}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-700">
              Schema &amp; Sample Merged Pages
            </h3>
            {loading ? (
              <div className="p-4 text-xs text-slate-500 bg-slate-50 rounded-lg">
                Loading JSON schema preview...
              </div>
            ) : (
              <pre className="p-4 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono overflow-x-auto max-h-80 leading-relaxed">
                {JSON.stringify(preview, null, 2)}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
