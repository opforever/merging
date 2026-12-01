import fs from 'node:fs';
import path from 'node:path';
import { SUBJECT_SPECS } from '../src/lib/books';
import { buildSubjectSummary, mergeSubjectChunks } from '../src/lib/merger';
import { generateBookPdfFromDocument } from '../src/lib/pdfGenerator';

const ROOT_DIR = process.cwd();
const OUTPUT_JSON_DIR = path.join(ROOT_DIR, 'output', 'json');
const OUTPUT_HTML_DIR = path.join(ROOT_DIR, 'output', 'html');
const OUTPUT_PDF_DIR = path.join(ROOT_DIR, 'output', 'pdf');
const IMAGES_DIR = path.join(ROOT_DIR, 'data', 'images');

async function main() {
  const onlyId = process.argv[2];
  fs.mkdirSync(OUTPUT_JSON_DIR, { recursive: true });
  fs.mkdirSync(OUTPUT_HTML_DIR, { recursive: true });
  fs.mkdirSync(OUTPUT_PDF_DIR, { recursive: true });
  fs.mkdirSync(IMAGES_DIR, { recursive: true });

  const specs = onlyId
    ? SUBJECT_SPECS.filter((s) => s.id === onlyId)
    : SUBJECT_SPECS;

  if (specs.length === 0) {
    console.error(`Unknown subject id: ${onlyId}`);
    process.exit(1);
  }

  const allSummaries = [];
  for (const spec of specs) {
    const t0 = Date.now();
    console.log(`\n=== [${spec.title}] Merging ${spec.chunks.length} chunks ===`);
    const mergedDoc = mergeSubjectChunks(spec, ROOT_DIR);
    const jsonPath = path.join(OUTPUT_JSON_DIR, `${spec.id}.json`);
    fs.writeFileSync(jsonPath, JSON.stringify(mergedDoc), 'utf8');
    const jsonBytes = fs.statSync(jsonPath).size;
    console.log(
      `Saved merged JSON: ${jsonPath} (${mergedDoc.pdf_info.length} pages, ${(jsonBytes / 1024 / 1024).toFixed(2)} MB)`
    );

    const summary = buildSubjectSummary(spec, mergedDoc, jsonBytes, 0);
    const htmlPath = path.join(OUTPUT_HTML_DIR, `${spec.id}.html`);
    const pdfPath = path.join(OUTPUT_PDF_DIR, `${spec.id}.pdf`);

    console.log(
      `Generating whole-book PDF (${summary.imageCount} images, ${summary.tableCount} tables, ${summary.equationCount} equations)...`
    );
    const res = await generateBookPdfFromDocument({
      doc: mergedDoc,
      summary,
      rootDir: ROOT_DIR,
      imagesDir: IMAGES_DIR,
      htmlOutputPath: htmlPath,
      pdfOutputPath: pdfPath,
    });
    allSummaries.push({
      ...summary,
      pdfReady: res.pdfBytes > 0,
      pdfBytes: res.pdfBytes,
    });
    console.log(
      `Done [${spec.title}] in ${((Date.now() - t0) / 1000).toFixed(1)}s -> PDF ${(res.pdfBytes / 1024 / 1024).toFixed(2)} MB (images: ${res.imageStats.total}, failed: ${res.imageStats.failedCount})`
    );
  }

  if (!onlyId && allSummaries.length === SUBJECT_SPECS.length) {
    fs.writeFileSync(
      path.join(ROOT_DIR, 'output', 'summaries.json'),
      JSON.stringify(allSummaries),
      'utf8'
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
