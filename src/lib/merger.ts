import fs from 'node:fs';
import path from 'node:path';
import type {
  BookChapter,
  MergedBookSummary,
  MineruBlock,
  MineruDocument,
  MineruPage,
  SubjectSpec,
} from './types';
import { markdownToMineruPages } from './markdownToBlocks';

export function extractPlainTextFromBlock(block: MineruBlock): string {
  const parts: string[] = [];
  for (const line of block.lines ?? []) {
    for (const span of line.spans ?? []) {
      if (span.content) parts.push(span.content);
    }
  }
  for (const sub of block.blocks ?? []) {
    for (const line of sub.lines ?? []) {
      for (const span of line.spans ?? []) {
        if (span.content) parts.push(span.content);
      }
    }
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

export function collectImageUrlsFromDocument(doc: MineruDocument): string[] {
  const urls = new Set<string>();
  for (const page of doc.pdf_info) {
    for (const block of page.para_blocks ?? []) {
      for (const line of block.lines ?? []) {
        for (const span of line.spans ?? []) {
          if (span.image_path) {
            urls.add(span.image_path);
          }
        }
      }
      for (const sub of block.blocks ?? []) {
        for (const line of sub.lines ?? []) {
          for (const span of line.spans ?? []) {
            if (span.image_path) {
              urls.add(span.image_path);
            }
          }
        }
      }
    }
  }
  return [...urls];
}

export function extractChaptersFromDocument(doc: MineruDocument): BookChapter[] {
  const chapters: BookChapter[] = [];
  const seen = new Set<string>();

  for (const page of doc.pdf_info) {
    const blocks = page.para_blocks ?? [];
    for (let bi = 0; bi < blocks.length; bi++) {
      const b = blocks[bi];
      if (b.type === 'title' && (b.level ?? 2) <= 2) {
        const text = extractPlainTextFromBlock(b);
        if (!text || text.length < 3 || text.length > 140) continue;
        // Skip boilerplate copyright / supervision headings in TOC unless few headings exist
        if (
          /^(©|Supervision|IRC Members|IPCW-1|Internal Review|National Review|Management:|Contributors|Desk Officer|NBF Textbooks)/i.test(
            text
          )
        ) {
          continue;
        }
        const slug = `ch-${page.page_idx}-${bi}`;
        const key = `${text.toLowerCase()}@${Math.floor(page.page_idx / 2)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        chapters.push({
          id: slug,
          title: text,
          level: b.level ?? 2,
          pageIdx: page.page_idx,
          blockIndex: bi,
        });
      }
    }
  }
  return chapters;
}

export function computeDocumentStats(doc: MineruDocument): {
  totalPages: number;
  totalBlocks: number;
  imageCount: number;
  tableCount: number;
  equationCount: number;
} {
  let totalBlocks = 0;
  let imageCount = 0;
  let tableCount = 0;
  let equationCount = 0;

  for (const page of doc.pdf_info) {
    const blocks = page.para_blocks ?? [];
    totalBlocks += blocks.length;
    for (const b of blocks) {
      if (b.type === 'image' || b.type === 'chart') imageCount++;
      else if (b.type === 'table') tableCount++;
      else if (b.type === 'interline_equation') equationCount++;

      for (const l of b.lines ?? []) {
        for (const s of l.spans ?? []) {
          if (s.type === 'inline_equation') equationCount++;
        }
      }
    }
  }

  return {
    totalPages: doc.pdf_info.length,
    totalBlocks,
    imageCount,
    tableCount,
    equationCount,
  };
}

/**
 * Pure merge routine: combines ordered MinerU JSON & Markdown chunks into a single subject-wise MineruDocument.
 */
export function mergeSubjectChunks(
  spec: SubjectSpec,
  rootDir: string
): MineruDocument {
  const mergedPages: MineruPage[] = [];
  const sourceChunks: { filename: string; kind: 'json' | 'markdown'; pages: number }[] = [];
  let backendMeta: Partial<MineruDocument> = {};

  for (const chunk of spec.chunks) {
    const filePath = path.join(rootDir, chunk.filename);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Missing source file for ${spec.title}: ${chunk.filename}`);
    }

    if (chunk.kind === 'json') {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as MineruDocument;
      if (!backendMeta._version_name && raw._version_name) {
        backendMeta = {
          _backend: raw._backend,
          _effort: raw._effort,
          _ocr_enable: raw._ocr_enable,
          _version_name: raw._version_name,
        };
      }
      const chunkPages = raw.pdf_info ?? [];
      sourceChunks.push({
        filename: chunk.filename,
        kind: 'json',
        pages: chunkPages.length,
      });
      for (const page of chunkPages) {
        mergedPages.push({
          ...page,
          source_chunk: chunk.filename,
          source_page_idx: page.page_idx,
          source_kind: 'json',
          page_idx: mergedPages.length,
        });
      }
    } else {
      const mdText = fs.readFileSync(filePath, 'utf8');
      const convertedPages = markdownToMineruPages(mdText, chunk.filename);
      sourceChunks.push({
        filename: chunk.filename,
        kind: 'markdown',
        pages: convertedPages.length,
      });
      for (const page of convertedPages) {
        mergedPages.push({
          ...page,
          source_chunk: chunk.filename,
          source_page_idx: page.page_idx,
          source_kind: 'markdown_converted',
          page_idx: mergedPages.length,
        });
      }
    }
  }

  return {
    subject_id: spec.id,
    subject_title: spec.title,
    grade: spec.grade,
    board: spec.board,
    merged_at: new Date().toISOString(),
    source_chunks: sourceChunks,
    ...backendMeta,
    pdf_info: mergedPages,
  };
}

export function buildSubjectSummary(
  spec: SubjectSpec,
  doc: MineruDocument,
  jsonBytes: number,
  pdfBytes: number
): MergedBookSummary {
  const stats = computeDocumentStats(doc);
  const chapters = extractChaptersFromDocument(doc);
  const chunkLookup = new Map(
    (doc.source_chunks ?? []).map((sc) => [sc.filename, sc.pages])
  );

  return {
    id: spec.id,
    title: spec.title,
    shortTitle: spec.shortTitle,
    grade: spec.grade,
    board: spec.board,
    publisher: spec.publisher,
    accentColor: spec.accentColor,
    description: spec.description,
    ...stats,
    chaptersCount: chapters.length,
    chapters,
    sourceChunks: spec.chunks.map((c) => ({
      filename: c.filename,
      kind: c.kind,
      label: c.label,
      pages: chunkLookup.get(c.filename) ?? 0,
    })),
    jsonReady: jsonBytes > 0,
    jsonBytes,
    pdfReady: pdfBytes > 0,
    pdfBytes,
  };
}
