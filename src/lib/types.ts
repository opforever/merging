export type SubjectId =
  | 'computer-science'
  | 'mathematics'
  | 'biology'
  | 'chemistry'
  | 'english'
  | 'physics';

export interface MineruSpan {
  bbox?: number[];
  type: 'text' | 'inline_equation' | 'interline_equation' | 'image' | 'table' | 'chart' | string;
  content?: string;
  image_path?: string;
  html?: string;
}

export interface MineruLine {
  bbox?: number[];
  spans: MineruSpan[];
}

export interface MineruSubBlock {
  bbox?: number[];
  type:
    | 'image_body'
    | 'image_caption'
    | 'image_footnote'
    | 'table_body'
    | 'table_caption'
    | 'table_footnote'
    | 'chart_body'
    | 'chart_caption'
    | 'chart_footnote'
    | 'code_body'
    | 'code_footnote'
    | string;
  angle?: number;
  lines?: MineruLine[];
  index?: number;
}

export interface MineruBlock {
  type:
    | 'title'
    | 'text'
    | 'image'
    | 'table'
    | 'interline_equation'
    | 'code'
    | 'chart'
    | 'ref_text'
    | string;
  bbox?: number[];
  angle?: number;
  level?: number;
  index?: number;
  merge_prev?: boolean;
  lines?: MineruLine[];
  blocks?: MineruSubBlock[];
}

export interface MineruPage {
  page_idx: number;
  page_size?: [number, number];
  para_blocks: MineruBlock[];
  preproc_blocks?: MineruBlock[];
  discarded_blocks?: MineruBlock[];
  source_chunk?: string;
  source_page_idx?: number;
  source_kind?: 'json' | 'markdown_converted';
}

export interface MineruDocument {
  subject_id?: SubjectId;
  subject_title?: string;
  grade?: string;
  board?: string;
  merged_at?: string;
  source_chunks?: { filename: string; kind: 'json' | 'markdown'; pages: number }[];
  pdf_info: MineruPage[];
  _backend?: string;
  _effort?: string;
  _ocr_enable?: boolean;
  _version_name?: string;
}

export interface SourceChunkSpec {
  filename: string;
  kind: 'json' | 'markdown';
  label: string;
}

export interface SubjectSpec {
  id: SubjectId;
  title: string;
  shortTitle: string;
  grade: string;
  board: string;
  publisher: string;
  accentColor: string;
  description: string;
  chunks: SourceChunkSpec[];
}

export interface BookChapter {
  id: string;
  title: string;
  level: number;
  pageIdx: number;
  blockIndex: number;
}

export interface MergedBookSummary {
  id: SubjectId;
  title: string;
  shortTitle: string;
  grade: string;
  board: string;
  publisher: string;
  accentColor: string;
  description: string;
  totalPages: number;
  totalBlocks: number;
  imageCount: number;
  tableCount: number;
  equationCount: number;
  chaptersCount: number;
  chapters: BookChapter[];
  sourceChunks: { filename: string; kind: 'json' | 'markdown'; pages: number; label: string }[];
  jsonReady: boolean;
  jsonBytes: number;
  pdfReady: boolean;
  pdfBytes: number;
}
