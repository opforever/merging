import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileDown,
  FileJson,
  Search,
} from 'lucide-react';
import type { MergedBookSummary, PagesResponse, SubjectId } from '../types/api';

interface ReaderViewProps {
  books: MergedBookSummary[];
  activeBookId: SubjectId;
  onSelectBook: (id: SubjectId) => void;
  onInspectJson: (id: SubjectId) => void;
}

const FONT_SIZES = [
  { label: '15px', value: 15 },
  { label: '17px', value: 17 },
  { label: '19px', value: 19 },
  { label: '21px', value: 21 },
];

const PAGE_BATCH = 8;

export function ReaderView({
  books,
  activeBookId,
  onSelectBook,
  onInspectJson,
}: ReaderViewProps) {
  const activeBook = books.find((b) => b.id === activeBookId) ?? books[0];
  const [startPage, setStartPage] = useState(0);
  const [fontSize, setFontSize] = useState(17);
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [pageData, setPageData] = useState<PagesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Reset page index when switching books
  useEffect(() => {
    setStartPage(0);
    setSearchInput('');
    setActiveQuery('');
  }, [activeBookId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const params = new URLSearchParams({
      start: String(startPage),
      limit: String(PAGE_BATCH),
    });
    if (activeQuery) {
      params.set('q', activeQuery);
    }

    fetch(`/api/books/${activeBookId}/pages?${params.toString()}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`Failed to load pages (${res.status})`);
        return (await res.json()) as PagesResponse;
      })
      .then((data) => {
        if (!cancelled) {
          setPageData(data);
          setLoading(false);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setError(err.message);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeBookId, startPage, activeQuery]);

  const totalPages = pageData?.totalPages ?? activeBook?.totalPages ?? 0;
  const currentStart = pageData?.start ?? startPage;
  const currentEnd = pageData?.end ?? Math.min(totalPages, startPage + PAGE_BATCH);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setStartPage(0);
    setActiveQuery(searchInput.trim());
  };

  const handleJumpToChapter = (pageIdx: number) => {
    setActiveQuery('');
    setSearchInput('');
    setStartPage(pageIdx);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-6 items-start">
      {/* Left Sidebar: Subject selector, Search, Chapters */}
      <aside className="bg-white border border-slate-200 rounded-xl p-4 space-y-5 lg:sticky lg:top-20">
        <div className="space-y-1.5">
          <label
            htmlFor="reader-subject-select"
            className="block text-xs font-semibold text-slate-700"
          >
            Subject Textbook
          </label>
          <select
            id="reader-subject-select"
            value={activeBookId}
            onChange={(e) => onSelectBook(e.target.value as SubjectId)}
            className="w-full px-3 py-2 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
          >
            {books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title} ({b.totalPages} pp)
              </option>
            ))}
          </select>
        </div>

        <form onSubmit={handleSearchSubmit} className="space-y-1.5">
          <label
            htmlFor="reader-search-input"
            className="block text-xs font-semibold text-slate-700"
          >
            Search Textbook
          </label>
          <div className="flex gap-1.5">
            <div className="relative flex-1">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="reader-search-input"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search keyword..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
            <button
              type="submit"
              className="px-2.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
            >
              Find
            </button>
          </div>
          {activeQuery && pageData?.matchedPages && (
            <div className="pt-1 text-xs text-slate-600 space-y-1">
              <div>
                {pageData.totalMatches} matching page(s) for "{activeQuery}"
              </div>
              {pageData.matchedPages.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {pageData.matchedPages.slice(0, 12).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setStartPage(p)}
                      className={`px-2 py-0.5 text-xs font-mono rounded border ${
                        p >= currentStart && p < currentEnd
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      p.{p + 1}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </form>

        <div className="space-y-2 border-t border-slate-100 pt-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <span>Chapters &amp; Sections</span>
            <span className="font-mono text-slate-500 tabular-nums">
              {activeBook?.chapters.length ?? 0}
            </span>
          </div>
          <div className="max-h-[420px] overflow-y-auto space-y-0.5 pr-1">
            {activeBook?.chapters.map((ch) => {
              const isCurrent = ch.pageIdx >= currentStart && ch.pageIdx < currentEnd;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => handleJumpToChapter(ch.pageIdx)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors flex items-baseline justify-between gap-2 ${
                    isCurrent
                      ? 'bg-sky-50 text-sky-900 font-semibold'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  } ${ch.level === 2 ? 'pl-5' : ''}`}
                >
                  <span className="truncate">{ch.title}</span>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                    {ch.pageIdx + 1}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Main Reading Canvas */}
      <div className="space-y-4 min-w-0">
        {/* Reading Controls Toolbar */}
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStartPage((p) => Math.max(0, p - PAGE_BATCH))}
              disabled={currentStart === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Prev
            </button>
            <span className="text-xs font-mono text-slate-700 tabular-nums px-1">
              Pages {currentStart + 1}–{currentEnd} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() =>
                setStartPage((p) => Math.min(Math.max(0, totalPages - PAGE_BATCH), p + PAGE_BATCH))
              }
              disabled={currentEnd >= totalPages}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg" role="group" aria-label="Student reading text size">
              {FONT_SIZES.map((fs) => (
                <button
                  key={fs.value}
                  type="button"
                  onClick={() => setFontSize(fs.value)}
                  className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    fontSize === fs.value
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {fs.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onInspectJson(activeBookId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <FileJson className="w-3.5 h-3.5" aria-hidden="true" />
              Merged JSON
            </button>

            <a
              href={`/api/books/${activeBookId}/pdf?download=1`}
              download
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 rounded-lg hover:bg-sky-700 whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
              Whole-Book PDF
            </a>
          </div>
        </div>

        {/* Textbook Content Sheet */}
        <article className="bg-white border border-slate-200 rounded-xl px-6 sm:px-10 py-8 min-h-[600px]">
          {loading ? (
            <div className="py-20 text-center text-sm text-slate-500">
              Loading formatted pages and verifying in-place images...
            </div>
          ) : error ? (
            <div className="py-16 text-center space-y-2">
              <div className="text-sm font-semibold text-red-700">{error}</div>
              <button
                type="button"
                onClick={() => setStartPage(0)}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                Reset to Page 1
              </button>
            </div>
          ) : (
            <div
              className="book-prose max-w-[74ch] mx-auto"
              style={{ fontSize: `${fontSize}px` }}
              dangerouslySetInnerHTML={{ __html: pageData?.html ?? '' }}
            />
          )}
        </article>
      </div>
    </div>
  );
}
