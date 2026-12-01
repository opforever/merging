import type { MergedBookSummary, SubjectId } from '../lib/types';

export type WorkspaceTab = 'library' | 'reader' | 'merger' | 'exports';

export interface PagesResponse {
  totalPages: number;
  start: number;
  end: number;
  html: string;
  matchedPages?: number[];
  totalMatches?: number;
}

export interface JsonPreviewResponse {
  metadata: {
    subject_id: SubjectId;
    subject_title: string;
    grade: string;
    board: string;
    merged_at: string;
    total_pages: number;
    source_chunks: { filename: string; kind: 'json' | 'markdown'; pages: number }[];
  };
  samplePages: unknown[];
}

export type { MergedBookSummary, SubjectId };
