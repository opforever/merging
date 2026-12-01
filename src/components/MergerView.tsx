import { Download, Eye } from 'lucide-react';
import type { MergedBookSummary, SubjectId } from '../types/api';

interface MergerViewProps {
  books: MergedBookSummary[];
  onInspectJson: (id: SubjectId) => void;
}

function formatMb(bytes: number): string {
  if (!bytes) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function MergerView({ books, onInspectJson }: MergerViewProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Subject-Wise MinerU JSON Merger
        </h1>
        <p className="text-sm text-slate-600">
          Each subject combines its ordered MinerU JSON and Markdown chunks into a single
          continuous <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">pdf_info</code> document with re-indexed pages and preserved block metadata.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {books.map((book) => (
          <section
            key={book.id}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {book.title}
                </h2>
                <span className="font-mono text-xs text-slate-600 tabular-nums">
                  {book.totalPages} pages · {formatMb(book.jsonBytes)}
                </span>
              </div>

              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                {book.sourceChunks.map((chunk, idx) => (
                  <div
                    key={chunk.filename}
                    className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800">
                        Chunk {idx + 1}: {chunk.label}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 truncate">
                        {chunk.filename}
                      </div>
                    </div>
                    <div className="font-mono text-[11px] text-slate-600 whitespace-nowrap shrink-0 tabular-nums">
                      {chunk.pages} pp · {chunk.kind}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <span className="text-xs text-slate-500 font-mono">
                output/json/{book.id}.json
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onInspectJson(book.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  Inspect Schema
                </button>
                <a
                  href={`/api/books/${book.id}/json`}
                  download
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Download JSON
                </a>
              </div>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
