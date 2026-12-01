import { useEffect, useState } from 'react';
import { ExportsView } from './components/ExportsView';
import { JsonInspectorModal } from './components/JsonInspectorModal';
import { LibraryView } from './components/LibraryView';
import { MergerView } from './components/MergerView';
import { ReaderView } from './components/ReaderView';
import { TopBar } from './components/TopBar';
import type { MergedBookSummary, SubjectId, WorkspaceTab } from './types/api';

export function App() {
  const [books, setBooks] = useState<MergedBookSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('library');
  const [activeBookId, setActiveBookId] = useState<SubjectId>('computer-science');
  const [inspectingId, setInspectingId] = useState<SubjectId | null>(null);
  const [rebuildingId, setRebuildingId] = useState<SubjectId | null>(null);

  const loadBooks = async () => {
    try {
      setError(null);
      const res = await fetch('/api/books');
      if (!res.ok) throw new Error(`Failed to fetch books (${res.status})`);
      const data = (await res.json()) as { books: MergedBookSummary[] };
      setBooks(data.books);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBooks();
  }, []);

  const handleOpenReader = (id: SubjectId) => {
    setActiveBookId(id);
    setActiveTab('reader');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRebuildBook = async (id: SubjectId) => {
    setRebuildingId(id);
    try {
      const res = await fetch(`/api/books/${id}/rebuild`, { method: 'POST' });
      if (!res.ok) throw new Error(`Rebuild failed (${res.status})`);
      const data = (await res.json()) as { book: MergedBookSummary };
      setBooks((prev) => prev.map((b) => (b.id === id ? data.book : b)));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRebuildingId(null);
    }
  };

  const activeBook = books.find((b) => b.id === activeBookId) ?? books[0];
  const inspectingBook = books.find((b) => b.id === inspectingId) ?? null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      <TopBar
        activeTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab)}
        activeBookTitle={activeBook?.title ?? 'Textbook'}
        activeBookPdfUrl={`/api/books/${activeBook?.id ?? 'computer-science'}/pdf?download=1`}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8">
        {loading ? (
          <div className="py-24 text-center text-sm text-slate-500">
            Loading Grade 11 FBISE merged textbooks...
          </div>
        ) : error ? (
          <div className="bg-white border border-red-200 rounded-xl p-6 text-center space-y-3">
            <p className="text-sm font-medium text-red-700">{error}</p>
            <button
              type="button"
              onClick={() => void loadBooks()}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
            >
              Retry
            </button>
          </div>
        ) : activeTab === 'library' ? (
          <LibraryView
            books={books}
            rebuildingId={rebuildingId}
            onOpenReader={handleOpenReader}
            onInspectJson={(id) => setInspectingId(id)}
            onRebuildBook={(id) => void handleRebuildBook(id)}
          />
        ) : activeTab === 'reader' ? (
          <ReaderView
            books={books}
            activeBookId={activeBookId}
            onSelectBook={(id) => setActiveBookId(id)}
            onInspectJson={(id) => setInspectingId(id)}
          />
        ) : activeTab === 'merger' ? (
          <MergerView
            books={books}
            onInspectJson={(id) => setInspectingId(id)}
          />
        ) : (
          <ExportsView
            books={books}
            rebuildingId={rebuildingId}
            onOpenReader={handleOpenReader}
            onInspectJson={(id) => setInspectingId(id)}
            onRebuildBook={(id) => void handleRebuildBook(id)}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 px-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <span>Study++ Textbook Studio · Grade 11 FBISE Merged Editions</span>
          <span>National Curriculum of Pakistan (2022–23)</span>
        </div>
      </footer>

      <JsonInspectorModal book={inspectingBook} onClose={() => setInspectingId(null)} />
    </div>
  );
}

export default App;
