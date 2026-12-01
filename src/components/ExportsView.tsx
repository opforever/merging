import { BookOpen, FileDown, FileJson, RefreshCw } from 'lucide-react';
import type { MergedBookSummary, SubjectId } from '../types/api';

interface ExportsViewProps {
  books: MergedBookSummary[];
  rebuildingId: SubjectId | null;
  onOpenReader: (id: SubjectId) => void;
  onInspectJson: (id: SubjectId) => void;
  onRebuildBook: (id: SubjectId) => void;
}

function formatSize(bytes: number): string {
  if (!bytes) return 'Not built';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ExportsView({
  books,
  rebuildingId,
  onOpenReader,
  onInspectJson,
  onRebuildBook,
}: ExportsViewProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Subject-Wise Merged JSONs &amp; Whole-Book PDF Exports
        </h1>
        <p className="text-sm text-slate-600">
          Each PDF is formatted at 11.5pt body scale with 1.62 line-height, KaTeX math rendering,
          and locally verified images pinned with their captions.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="py-3 px-4">Subject</th>
              <th className="py-3 px-4">Pages</th>
              <th className="py-3 px-4">Images</th>
              <th className="py-3 px-4">Tables</th>
              <th className="py-3 px-4">Merged JSON</th>
              <th className="py-3 px-4">Whole-Book PDF</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {books.map((book) => {
              const isRebuilding = rebuildingId === book.id;
              return (
                <tr key={book.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-slate-900">{book.title}</div>
                    <div className="text-xs text-slate-500">
                      {book.grade} · {book.sourceChunks.length} source chunks
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-700 tabular-nums">
                    {book.totalPages}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-700 tabular-nums">
                    {book.imageCount}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-700 tabular-nums">
                    {book.tableCount}
                  </td>
                  <td className="py-3.5 px-4">
                    <a
                      href={`/api/books/${book.id}/json`}
                      download
                      className="inline-flex items-center gap-1 text-xs font-mono font-medium text-sky-700 hover:underline tabular-nums"
                    >
                      <FileJson className="w-3.5 h-3.5" aria-hidden="true" />
                      {formatSize(book.jsonBytes)}
                    </a>
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`text-xs font-mono font-medium tabular-nums ${
                        book.pdfReady ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {book.pdfReady ? `Ready · ${formatSize(book.pdfBytes)}` : 'Pending'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenReader(book.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                      >
                        <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => onInspectJson(book.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                      >
                        JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => onRebuildBook(book.id)}
                        disabled={isRebuilding}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${isRebuilding ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        {isRebuilding ? 'Building' : 'Rebuild'}
                      </button>
                      <a
                        href={`/api/books/${book.id}/pdf?download=1`}
                        download
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                      >
                        <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                        Download PDF
                      </a>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
