import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { getSubjectSpec, SUBJECT_SPECS } from './src/lib/books';
import { ensureImagesDownloaded, urlToLocalFilename } from './src/lib/imageCache';
import {
  buildSubjectSummary,
  collectImageUrlsFromDocument,
  extractPlainTextFromBlock,
  mergeSubjectChunks,
} from './src/lib/merger';
import { generateBookPdfFromDocument } from './src/lib/pdfGenerator';
import { renderDocumentPagesHtml } from './src/lib/renderer';
import type { MergedBookSummary, MineruDocument, SubjectId } from './src/lib/types';

const ROOT_DIR = process.cwd();
const OUTPUT_JSON_DIR = path.join(ROOT_DIR, 'output', 'json');
const OUTPUT_HTML_DIR = path.join(ROOT_DIR, 'output', 'html');
const OUTPUT_PDF_DIR = path.join(ROOT_DIR, 'output', 'pdf');
const IMAGES_DIR = path.join(ROOT_DIR, 'data', 'images');
const SUMMARIES_CACHE_PATH = path.join(ROOT_DIR, 'output', 'summaries.json');

fs.mkdirSync(OUTPUT_JSON_DIR, { recursive: true });
fs.mkdirSync(OUTPUT_HTML_DIR, { recursive: true });
fs.mkdirSync(OUTPUT_PDF_DIR, { recursive: true });
fs.mkdirSync(IMAGES_DIR, { recursive: true });

// In-memory cache of loaded/merged documents, summaries & url-to-filename map
const docCache = new Map<SubjectId, MineruDocument>();
const summaryCache = new Map<SubjectId, MergedBookSummary>();
const filenameToUrl = new Map<string, string>();
const rebuildInFlight = new Map<SubjectId, Promise<MergedBookSummary>>();

function loadSummariesCacheFromDisk() {
  if (fs.existsSync(SUMMARIES_CACHE_PATH)) {
    try {
      const list = JSON.parse(fs.readFileSync(SUMMARIES_CACHE_PATH, 'utf8')) as MergedBookSummary[];
      for (const s of list) summaryCache.set(s.id, s);
    } catch {
      // Ignore corrupt cache
    }
  }
}

function writeSummariesCacheToDisk() {
  const list = SUBJECT_SPECS.map((s) => summaryCache.get(s.id)).filter(Boolean);
  if (list.length === SUBJECT_SPECS.length) {
    fs.writeFileSync(SUMMARIES_CACHE_PATH, JSON.stringify(list), 'utf8');
  }
}

loadSummariesCacheFromDisk();

function registerDocumentImages(doc: MineruDocument) {
  for (const url of collectImageUrlsFromDocument(doc)) {
    filenameToUrl.set(urlToLocalFilename(url), url);
  }
}

function getOrLoadMergedDocument(subjectId: SubjectId): MineruDocument {
  const cached = docCache.get(subjectId);
  if (cached) return cached;

  const spec = getSubjectSpec(subjectId);
  if (!spec) {
    throw new Error(`Unknown subject: ${subjectId}`);
  }

  const jsonPath = path.join(OUTPUT_JSON_DIR, `${subjectId}.json`);
  let doc: MineruDocument;
  if (fs.existsSync(jsonPath) && fs.statSync(jsonPath).size > 0) {
    doc = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as MineruDocument;
  } else {
    doc = mergeSubjectChunks(spec, ROOT_DIR);
    fs.writeFileSync(jsonPath, JSON.stringify(doc), 'utf8');
  }

  registerDocumentImages(doc);
  docCache.set(subjectId, doc);
  return doc;
}

function getSummaryForSubject(subjectId: SubjectId): MergedBookSummary {
  const cached = summaryCache.get(subjectId);
  if (cached) {
    const pdfPath = path.join(OUTPUT_PDF_DIR, `${subjectId}.pdf`);
    const pdfBytes = fs.existsSync(pdfPath) ? fs.statSync(pdfPath).size : 0;
    if (pdfBytes === cached.pdfBytes) return cached;
    const updated = { ...cached, pdfReady: pdfBytes > 0, pdfBytes };
    summaryCache.set(subjectId, updated);
    return updated;
  }

  const spec = getSubjectSpec(subjectId);
  if (!spec) throw new Error(`Unknown subject: ${subjectId}`);

  const doc = getOrLoadMergedDocument(subjectId);
  const jsonPath = path.join(OUTPUT_JSON_DIR, `${subjectId}.json`);
  const pdfPath = path.join(OUTPUT_PDF_DIR, `${subjectId}.pdf`);
  const jsonBytes = fs.existsSync(jsonPath) ? fs.statSync(jsonPath).size : 0;
  const pdfBytes = fs.existsSync(pdfPath) ? fs.statSync(pdfPath).size : 0;

  const summary = buildSubjectSummary(spec, doc, jsonBytes, pdfBytes);
  summaryCache.set(subjectId, summary);
  writeSummariesCacheToDisk();
  return summary;
}

async function rebuildSubjectArtifacts(subjectId: SubjectId): Promise<MergedBookSummary> {
  const existing = rebuildInFlight.get(subjectId);
  if (existing) return existing;

  const task = (async () => {
    const spec = getSubjectSpec(subjectId);
    if (!spec) throw new Error(`Unknown subject: ${subjectId}`);

    const mergedDoc = mergeSubjectChunks(spec, ROOT_DIR);
    const jsonPath = path.join(OUTPUT_JSON_DIR, `${subjectId}.json`);
    fs.writeFileSync(jsonPath, JSON.stringify(mergedDoc), 'utf8');
    const jsonBytes = fs.statSync(jsonPath).size;

    registerDocumentImages(mergedDoc);
    docCache.set(subjectId, mergedDoc);

    const summary = buildSubjectSummary(spec, mergedDoc, jsonBytes, 0);
    const htmlPath = path.join(OUTPUT_HTML_DIR, `${subjectId}.html`);
    const pdfPath = path.join(OUTPUT_PDF_DIR, `${subjectId}.pdf`);

    const pdfRes = await generateBookPdfFromDocument({
      doc: mergedDoc,
      summary,
      rootDir: ROOT_DIR,
      imagesDir: IMAGES_DIR,
      htmlOutputPath: htmlPath,
      pdfOutputPath: pdfPath,
    });

    const finalSummary: MergedBookSummary = {
      ...summary,
      pdfReady: pdfRes.pdfBytes > 0,
      pdfBytes: pdfRes.pdfBytes,
    };
    summaryCache.set(subjectId, finalSummary);
    writeSummariesCacheToDisk();
    return finalSummary;
  })();

  rebuildInFlight.set(subjectId, task);
  try {
    return await task;
  } finally {
    rebuildInFlight.delete(subjectId);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // Serve locally cached book images, downloading on-demand if a specific hash isn't on disk yet
  app.get('/book-images/:filename', async (req, res) => {
    const filename = path.basename(req.params.filename);
    const localPath = path.join(IMAGES_DIR, filename);

    if (!fs.existsSync(localPath) || fs.statSync(localPath).size === 0) {
      let remoteUrl = filenameToUrl.get(filename);
      if (!remoteUrl) {
        for (const s of SUBJECT_SPECS) {
          getOrLoadMergedDocument(s.id);
        }
        remoteUrl = filenameToUrl.get(filename);
      }
      if (remoteUrl) {
        await ensureImagesDownloaded([remoteUrl], IMAGES_DIR, 1);
      }
    }

    if (fs.existsSync(localPath) && fs.statSync(localPath).size > 0) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.sendFile(localPath);
      return;
    }

    res.status(404).json({ error: 'Image not found' });
  });

  // List all 6 Grade 11 books + summaries
  app.get('/api/books', (_req, res) => {
    try {
      const books = SUBJECT_SPECS.map((s) => getSummaryForSubject(s.id));
      res.json({ books });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Get paginated rendered HTML pages for the Student Book Reader
  app.get('/api/books/:id/pages', async (req, res) => {
    try {
      const spec = getSubjectSpec(req.params.id);
      if (!spec) {
        res.status(404).json({ error: 'Subject not found' });
        return;
      }

      const doc = getOrLoadMergedDocument(spec.id);
      const start = Math.max(0, Number.parseInt(String(req.query.start ?? '0'), 10) || 0);
      const limit = Math.min(25, Math.max(1, Number.parseInt(String(req.query.limit ?? '10'), 10) || 10));
      const query = String(req.query.q ?? '').trim().toLowerCase();

      if (query) {
        const matchedPageIndices: number[] = [];
        for (const page of doc.pdf_info) {
          const text = (page.para_blocks ?? [])
            .map((b) => extractPlainTextFromBlock(b))
            .join(' ')
            .toLowerCase();
          if (text.includes(query)) {
            matchedPageIndices.push(page.page_idx);
          }
        }
        const firstMatch = matchedPageIndices[0] ?? start;
        const sliceStart = req.query.start !== undefined ? start : firstMatch;
        const sliceEnd = Math.min(doc.pdf_info.length, sliceStart + limit);

        // Ensure images on visible pages are downloaded right now
        const visibleUrls: string[] = [];
        for (let i = sliceStart; i < sliceEnd; i++) {
          for (const b of doc.pdf_info[i]?.para_blocks ?? []) {
            for (const sb of b.blocks ?? []) {
              for (const l of sb.lines ?? []) {
                for (const sp of l.spans ?? []) {
                  if (sp.image_path) visibleUrls.push(sp.image_path);
                }
              }
            }
          }
        }
        if (visibleUrls.length > 0) {
          await ensureImagesDownloaded(visibleUrls, IMAGES_DIR, 12);
        }

        const { html } = renderDocumentPagesHtml(
          doc,
          { resolveImageUrl: (u) => `/book-images/${urlToLocalFilename(u)}` },
          { start: sliceStart, end: sliceEnd }
        );

        res.json({
          totalPages: doc.pdf_info.length,
          start: sliceStart,
          end: sliceEnd,
          html,
          matchedPages: matchedPageIndices.slice(0, 60),
          totalMatches: matchedPageIndices.length,
        });
        return;
      }

      const end = Math.min(doc.pdf_info.length, start + limit);
      const visibleUrls: string[] = [];
      for (let i = start; i < end; i++) {
        for (const b of doc.pdf_info[i]?.para_blocks ?? []) {
          for (const sb of b.blocks ?? []) {
            for (const l of sb.lines ?? []) {
              for (const sp of l.spans ?? []) {
                if (sp.image_path) visibleUrls.push(sp.image_path);
              }
            }
          }
        }
      }
      if (visibleUrls.length > 0) {
        await ensureImagesDownloaded(visibleUrls, IMAGES_DIR, 12);
      }

      const { html } = renderDocumentPagesHtml(
        doc,
        { resolveImageUrl: (u) => `/book-images/${urlToLocalFilename(u)}` },
        { start, end }
      );

      res.json({
        totalPages: doc.pdf_info.length,
        start,
        end,
        html,
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Inspect or download merged subject-wise JSON
  app.get('/api/books/:id/json', (req, res) => {
    try {
      const spec = getSubjectSpec(req.params.id);
      if (!spec) {
        res.status(404).json({ error: 'Subject not found' });
        return;
      }

      const doc = getOrLoadMergedDocument(spec.id);
      const jsonPath = path.join(OUTPUT_JSON_DIR, `${spec.id}.json`);

      if (req.query.preview === '1') {
        const samplePages = doc.pdf_info.slice(0, 2).map((p) => ({
          page_idx: p.page_idx,
          source_chunk: p.source_chunk,
          source_kind: p.source_kind,
          block_count: p.para_blocks.length,
          sample_blocks: p.para_blocks.slice(0, 3),
        }));
        res.json({
          metadata: {
            subject_id: doc.subject_id,
            subject_title: doc.subject_title,
            grade: doc.grade,
            board: doc.board,
            merged_at: doc.merged_at,
            total_pages: doc.pdf_info.length,
            source_chunks: doc.source_chunks,
          },
          samplePages,
        });
        return;
      }

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="FBISE-Grade11-${spec.id}-merged.json"`
      );
      res.sendFile(jsonPath);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // View or download whole-book formatted PDF
  app.get('/api/books/:id/pdf', async (req, res) => {
    try {
      const spec = getSubjectSpec(req.params.id);
      if (!spec) {
        res.status(404).json({ error: 'Subject not found' });
        return;
      }

      const pdfPath = path.join(OUTPUT_PDF_DIR, `${spec.id}.pdf`);
      if (!fs.existsSync(pdfPath) || fs.statSync(pdfPath).size === 0) {
        await rebuildSubjectArtifacts(spec.id);
      }

      const disposition = req.query.download === '1' ? 'attachment' : 'inline';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `${disposition}; filename="FBISE-Grade11-${spec.id}-Whole-Book.pdf"`
      );
      res.sendFile(pdfPath);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Rebuild merged JSON + whole-book PDF for a subject
  app.post('/api/books/:id/rebuild', async (req, res) => {
    try {
      const spec = getSubjectSpec(req.params.id);
      if (!spec) {
        res.status(404).json({ error: 'Subject not found' });
        return;
      }
      const summary = await rebuildSubjectArtifacts(spec.id);
      res.json({ book: summary });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Study++ Textbook Studio listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
