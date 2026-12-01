import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { MergedBookSummary, MineruDocument } from './types';
import { ensureImagesDownloaded, urlToLocalFilename } from './imageCache';
import { collectImageUrlsFromDocument } from './merger';
import { buildWholeBookPrintHtml } from './renderer';

const execFileAsync = promisify(execFile);

export const CHROME_HEADLESS_BIN =
  process.env.CHROME_BIN ||
  '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell';

export async function generateBookPdfFromDocument(opts: {
  doc: MineruDocument;
  summary: MergedBookSummary;
  rootDir: string;
  imagesDir: string;
  htmlOutputPath: string;
  pdfOutputPath: string;
}): Promise<{ pdfBytes: number; imageStats: { total: number; failedCount: number } }> {
  const { doc, summary, rootDir, imagesDir, htmlOutputPath, pdfOutputPath } = opts;

  const imageUrls = collectImageUrlsFromDocument(doc);
  const imgReport = await ensureImagesDownloaded(imageUrls, imagesDir, 28);

  const katexCssPath = path.join(rootDir, 'node_modules', 'katex', 'dist', 'katex.min.css');
  const katexCssHref = `file://${katexCssPath}`;

  const html = buildWholeBookPrintHtml(doc, summary, {
    katexCssHref,
    resolveImageUrl: (remoteUrl) => {
      const localFile = path.join(imagesDir, urlToLocalFilename(remoteUrl));
      if (fs.existsSync(localFile) && fs.statSync(localFile).size > 0) {
        return `file://${localFile}`;
      }
      return remoteUrl;
    },
  });

  fs.mkdirSync(path.dirname(htmlOutputPath), { recursive: true });
  fs.mkdirSync(path.dirname(pdfOutputPath), { recursive: true });
  fs.writeFileSync(htmlOutputPath, html, 'utf8');

  const tmpPdfPath = `${pdfOutputPath}.tmp-${process.pid}`;
  await execFileAsync(
    CHROME_HEADLESS_BIN,
    [
      '--headless',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--allow-file-access-from-files',
      '--no-pdf-header-footer',
      `--print-to-pdf=${tmpPdfPath}`,
      `file://${htmlOutputPath}`,
    ],
    { timeout: 180000, maxBuffer: 10 * 1024 * 1024 }
  );

  if (!fs.existsSync(tmpPdfPath) || fs.statSync(tmpPdfPath).size === 0) {
    throw new Error(`Failed to generate PDF for ${summary.title}`);
  }

  fs.renameSync(tmpPdfPath, pdfOutputPath);
  const pdfBytes = fs.statSync(pdfOutputPath).size;

  return {
    pdfBytes,
    imageStats: {
      total: imgReport.total,
      failedCount: imgReport.failed.length,
    },
  };
}
