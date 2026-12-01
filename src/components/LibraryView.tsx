import { BookOpen, FileDown, FileJson, RefreshCw } from 'lucide-react';
import type { MergedBookSummary, SubjectId } from '../types/api';

interface LibraryViewProps {
  books: MergedBookSummary[];
  rebuildingId: SubjectId | null;
  onOpenReader: (id: SubjectId) => void;
  onInspectJson: (id: SubjectId) => void;
  onRebuildBook: (id: SubjectId) => void;
}

function formatMb(bytes: number): string {
  if (!bytes) return 'Pending';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function LibraryView({
  books,
  rebuildingId,
  onOpenReader,
  onInspectJson,
  onRebuildBook,
}: LibraryViewProps) {
  const totalPages = books.reduce((sum, b) => sum + b.totalPages, 0);
  const totalImages = books.reduce((sum, b) => sum + b.imageCount, 0);
  const totalPdfsReady = books.filter((b) => b.pdfReady).length;

  return (
    <div className="space-y-10">
      <section className="space-y-4">
        <div className="max-w-3xl space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Grade 11 FBISE · National Book Foundation · Complete Subject Editions
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
            Merged Subject Textbooks &amp; Student-Ready PDFs
          </h1>
          <p className="text-base text-slate-600 leading-relaxed">
            Every fragmented MinerU export chunk is merged sequentially per subject, verified with
            cached in-place diagrams and KaTeX mathematics, and typeset into comfortable whole-book PDFs.
          </p>
        </div>

        {/* 4-column quantitative proof strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">Merged Subjects</div>
            <div className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
              {books.length} Books
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">Combined Book Pages</div>
            <div className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
              {totalPages.toLocaleString()} Pages
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">Verified In-Place Figures</div>
            <div className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
              {totalImages.toLocaleString()} Images
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">Whole-Book PDFs Ready</div>
            <div className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
              {totalPdfsReady} / {books.length} Ready
            </div>
          </div>
        </div>
      </section>

      {/* Subject Grid */}
      <section aria-label="Grade 11 Textbook Library" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {books.map((book) => {
          const isRebuilding = rebuildingId === book.id;
          return (
            <article
              key={book.id}
              className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5 transition-colors hover:border-slate-300"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>{book.grade} · {book.publisher}</span>
                  <span className="font-mono tabular-nums text-slate-700 font-medium">
                    {book.totalPages} pp
                  </span>
                </div>

                <h2 className="font-display text-xl font-bold text-slate-900 leading-snug">
                  {book.title}
                </h2>

                <p className="text-sm text-slate-600 leading-relaxed">
                  {book.description}
                </p>

                <div className="pt-2 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <div className="text-slate-500">Images</div>
                    <div className="font-mono font-medium text-slate-900 tabular-nums">
                      {book.imageCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Tables</div>
                    <div className="font-mono font-medium text-slate-900 tabular-nums">
                      {book.tableCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Equations</div>
                    <div className="font-mono font-medium text-slate-900 tabular-nums">
                      {book.equationCount}
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-500 space-y-1 pt-1">
                  <div className="font-medium text-slate-700">
                    Merged from {book.sourceChunks.length} source parts:
                  </div>
                  <ul className="space-y-0.5 text-slate-500">
                    {book.sourceChunks.map((chunk) => (
                      <li key={chunk.filename} className="truncate">
                        {chunk.label}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>JSON: {formatMb(book.jsonBytes)}</span>
                  <span>PDF: {book.pdfReady ? formatMb(book.pdfBytes) : 'Build on demand'}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenReader(book.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                    Read Book
                  </button>

                  <a
                    href={`/api/books/${book.id}/pdf?download=1`}
                    download
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap"
                    aria-label={`Download ${book.title} whole-book PDF`}
                  >
                    <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                    PDF
                  </a>

                  <button
                    type="button"
                    onClick={() => onInspectJson(book.id)}
                    className="inline-flex items-center justify-center p-2 text-slate-600 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 hover:text-slate-900 transition-colors"
                    aria-label={`Inspect ${book.title} merged JSON`}
                    title="Inspect Merged JSON"
                  >
                    <FileJson className="w-4 h-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onRebuildBook(book.id)}
                    disabled={isRebuilding}
                    className="inline-flex items-center justify-center p-2 text-slate-600 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 transition-colors"
                    aria-label={`Rebuild ${book.title} JSON and PDF`}
                    title="Rebuild JSON & PDF"
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${isRebuilding ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
