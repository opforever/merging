import katex from 'katex';
import type {
  BookChapter,
  MergedBookSummary,
  MineruBlock,
  MineruDocument,
  MineruLine,
  MineruSpan,
} from './types';
import { extractChaptersFromDocument, extractPlainTextFromBlock } from './merger';

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderTexToHtml(tex: string, displayMode: boolean): string {
  const cleaned = tex.trim();
  if (!cleaned) return '';
  try {
    return katex.renderToString(cleaned, {
      displayMode,
      throwOnError: false,
      strict: false,
      output: 'htmlAndMathml',
    });
  } catch {
    return `<code class="font-mono text-sm">${escapeHtml(cleaned)}</code>`;
  }
}

/**
 * Renders MinerU spans (text + inline_equation + inline $...$ fallback) safely into HTML.
 */
export function renderSpansToHtml(spans: MineruSpan[]): string {
  const parts: string[] = [];
  for (const span of spans) {
    if (span.type === 'inline_equation' || span.type === 'interline_equation') {
      const html = renderTexToHtml(span.content ?? '', false);
      parts.push(`<span class="inline-math">${html}</span>`);
    } else if (span.type === 'text') {
      const txt = span.content ?? '';
      // Also catch stray $...$ inside plain text spans (from occasional MinerU text spans)
      parts.push(renderInlineDollarMath(txt));
    }
  }
  return parts.join(' ').replace(/\s+([,.;:!?])/g, '$1');
}

function renderInlineDollarMath(text: string): string {
  let out = '';
  let i = 0;
  while (i < text.length) {
    if (text[i] === '$' && text[i + 1] !== '$') {
      let j = i + 1;
      while (j < text.length) {
        if (text[j] === '\\') {
          j += 2;
          continue;
        }
        if (text[j] === '$') break;
        j++;
      }
      if (j < text.length && j > i + 1) {
        out += renderTexToHtml(text.slice(i + 1, j), false);
        i = j + 1;
        continue;
      }
    }
    const nextDollar = text.indexOf('$', i + 1);
    const slice = nextDollar === -1 ? text.slice(i) : text.slice(i, nextDollar);
    out += escapeHtml(slice);
    if (nextDollar === -1) break;
    i = nextDollar;
  }
  return out;
}

export function renderLinesTextToHtml(lines: MineruLine[]): string {
  const lineStrings: string[] = [];
  for (const line of lines) {
    const rendered = renderSpansToHtml(line.spans ?? []).trim();
    if (rendered) lineStrings.push(rendered);
  }
  // Join wrapped lines cleanly, removing trailing hyphens where appropriate
  let combined = '';
  for (let i = 0; i < lineStrings.length; i++) {
    const curr = lineStrings[i];
    if (i === 0) {
      combined = curr;
    } else if (combined.endsWith('-') && !combined.endsWith(' -')) {
      combined = combined.slice(0, -1) + curr;
    } else {
      combined += ' ' + curr;
    }
  }
  return combined;
}

/**
 * Replaces <eq>...</eq> tags inside MinerU HTML tables with rendered KaTeX math.
 */
export function renderMineruTableHtml(rawHtml: string): string {
  return rawHtml.replace(/<eq>([\s\S]*?)<\/eq>/gi, (_, tex: string) => {
    const decoded = tex
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
    return renderTexToHtml(decoded, false);
  });
}

export interface RenderOptions {
  resolveImageUrl: (remoteUrl: string) => string;
  chapterIdMap?: Map<string, string>;
}

export function renderBlockToHtml(
  block: MineruBlock,
  pageIdx: number,
  blockIdx: number,
  options: RenderOptions
): string {
  const { resolveImageUrl, chapterIdMap } = options;

  if (block.type === 'title') {
    const level = Math.min(Math.max(block.level ?? 2, 1), 3);
    const content = renderLinesTextToHtml(block.lines ?? []);
    if (!content) return '';
    const key = `${pageIdx}:${blockIdx}`;
    const anchorId = chapterIdMap?.get(key) ?? `b-${pageIdx}-${blockIdx}`;
    return `<h${level} id="${escapeHtml(anchorId)}" class="book-h${level}">${content}</h${level}>`;
  }

  if (block.type === 'image' || block.type === 'chart') {
    const subBlocks = block.blocks ?? [];
    const imgUrls: string[] = [];
    const captions: string[] = [];
    const footnotes: string[] = [];

    for (const sub of subBlocks) {
      if (sub.type === 'image_body' || sub.type === 'chart_body') {
        for (const l of sub.lines ?? []) {
          for (const s of l.spans ?? []) {
            if (s.image_path) imgUrls.push(s.image_path);
          }
        }
      } else if (sub.type === 'image_caption' || sub.type === 'chart_caption') {
        const cap = renderLinesTextToHtml(sub.lines ?? []);
        if (cap) captions.push(cap);
      } else if (sub.type === 'image_footnote' || sub.type === 'chart_footnote') {
        const fn = renderLinesTextToHtml(sub.lines ?? []);
        if (fn) footnotes.push(fn);
      }
    }

    // Also handle direct spans on block.lines if blocks[] was omitted
    for (const l of block.lines ?? []) {
      for (const s of l.spans ?? []) {
        if (s.image_path) imgUrls.push(s.image_path);
      }
    }

    if (imgUrls.length === 0) return '';

    const altText = captions.length > 0
      ? escapeHtml(captions.join(' ').replace(/<[^>]+>/g, ''))
      : `Textbook illustration on page ${pageIdx + 1}`;

    const imgsHtml = imgUrls
      .map(
        (u) =>
          `<img src="${escapeHtml(resolveImageUrl(u))}" alt="${altText}" referrerpolicy="no-referrer" />`
      )
      .join('\n');

    const captionHtml =
      captions.length > 0
        ? `<figcaption class="book-caption">${captions.join(' ')}</figcaption>`
        : '';
    const footHtml =
      footnotes.length > 0
        ? `<div class="book-footnote">${footnotes.join(' ')}</div>`
        : '';

    return `<figure class="book-figure">${imgsHtml}${captionHtml}${footHtml}</figure>`;
  }

  if (block.type === 'table') {
    const subBlocks = block.blocks ?? [];
    const captions: string[] = [];
    const tables: string[] = [];
    const footnotes: string[] = [];

    for (const sub of subBlocks) {
      if (sub.type === 'table_caption') {
        const cap = renderLinesTextToHtml(sub.lines ?? []);
        if (cap) captions.push(cap);
      } else if (sub.type === 'table_body') {
        for (const l of sub.lines ?? []) {
          for (const s of l.spans ?? []) {
            if (s.html) tables.push(renderMineruTableHtml(s.html));
            else if (s.image_path) {
              tables.push(
                `<img src="${escapeHtml(resolveImageUrl(s.image_path))}" alt="Table figure" referrerpolicy="no-referrer" />`
              );
            }
          }
        }
      } else if (sub.type === 'table_footnote') {
        const fn = renderLinesTextToHtml(sub.lines ?? []);
        if (fn) footnotes.push(fn);
      }
    }

    if (tables.length === 0) return '';
    const capHtml =
      captions.length > 0
        ? `<div class="book-table-caption">${captions.join(' ')}</div>`
        : '';
    const footHtml =
      footnotes.length > 0
        ? `<div class="book-footnote" style="padding: 0.45em 0.9em;">${footnotes.join(' ')}</div>`
        : '';

    return `<div class="book-table-wrap">${capHtml}${tables.join('\n')}${footHtml}</div>`;
  }

  if (block.type === 'interline_equation') {
    const spans = (block.lines ?? []).flatMap((l) => l.spans ?? []);
    const tex = spans.map((s) => s.content ?? '').join(' ').trim();
    if (tex) {
      return `<div class="book-equation">${renderTexToHtml(tex, true)}</div>`;
    }
    const imgFallback = spans.find((s) => s.image_path)?.image_path;
    if (imgFallback) {
      return `<figure class="book-figure"><img src="${escapeHtml(resolveImageUrl(imgFallback))}" alt="Equation" referrerpolicy="no-referrer" /></figure>`;
    }
    return '';
  }

  if (block.type === 'code') {
    const subBlocks = block.blocks ?? [];
    const lines =
      subBlocks.length > 0
        ? subBlocks.flatMap((sb) => sb.lines ?? [])
        : block.lines ?? [];
    const rawCode = lines
      .map((l) => (l.spans ?? []).map((s) => s.content ?? '').join(''))
      .join('\n')
      .trim();
    if (!rawCode) return '';
    return `<pre class="book-code"><code>${escapeHtml(rawCode)}</code></pre>`;
  }

  // Text / ref_text blocks
  const textHtml = renderLinesTextToHtml(block.lines ?? []);
  if (!textHtml) return '';

  // Detect bullet / list item formatting cleanly
  const plain = extractPlainTextFromBlock(block);
  if (/^[•●▪▫]\s+/.test(plain) || /^-\s+[A-Za-z0-9(]/.test(plain)) {
    const stripped = textHtml.replace(/^([•●▪▫]|-)\s+/, '');
    return `<p class="book-bullet"><span class="book-bullet-dot" aria-hidden="true">•</span><span>${stripped}</span></p>`;
  }

  return `<p>${textHtml}</p>`;
}

export function renderDocumentPagesHtml(
  doc: MineruDocument,
  options: RenderOptions,
  pageRange?: { start: number; end: number }
): { html: string; chapters: BookChapter[] } {
  const chapters = extractChaptersFromDocument(doc);
  const chapterIdMap = new Map<string, string>();
  for (const ch of chapters) {
    chapterIdMap.set(`${ch.pageIdx}:${ch.blockIndex}`, ch.id);
  }

  const start = pageRange ? Math.max(0, pageRange.start) : 0;
  const end = pageRange ? Math.min(doc.pdf_info.length, pageRange.end) : doc.pdf_info.length;

  const chunks: string[] = [];
  for (let pi = start; pi < end; pi++) {
    const page = doc.pdf_info[pi];
    const blocks = page.para_blocks ?? [];
    const pageHtmlParts: string[] = [];

    for (let bi = 0; bi < blocks.length; bi++) {
      const rendered = renderBlockToHtml(blocks[bi], page.page_idx, bi, {
        ...options,
        chapterIdMap,
      });
      if (rendered) pageHtmlParts.push(rendered);
    }

    if (pageHtmlParts.length > 0) {
      chunks.push(
        `<section class="book-source-page" data-page-idx="${page.page_idx}">\n${pageHtmlParts.join('\n')}\n</section>`
      );
    }
  }

  return { html: chunks.join('\n'), chapters };
}

export function buildWholeBookPrintHtml(
  doc: MineruDocument,
  summary: MergedBookSummary,
  options: {
    resolveImageUrl: (remoteUrl: string) => string;
    katexCssHref: string;
  }
): string {
  const { html: bodyHtml, chapters } = renderDocumentPagesHtml(doc, {
    resolveImageUrl: options.resolveImageUrl,
  });

  const tocItems = chapters
    .filter((c) => c.level === 1 || chapters.length <= 60)
    .slice(0, 80)
    .map(
      (c) =>
        `<li class="toc-item toc-level-${c.level}"><a href="#${escapeHtml(c.id)}"><span>${escapeHtml(
          c.title
        )}</span><span class="toc-page">p. ${c.pageIdx + 1}</span></a></li>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(summary.title)} — ${escapeHtml(summary.grade)} (${escapeHtml(summary.board)})</title>
  <link rel="stylesheet" href="${escapeHtml(options.katexCssHref)}" />
  <style>
    @page {
      size: A4;
      margin: 18mm 16mm 20mm 16mm;
      @top-left {
        content: "${escapeHtml(summary.title)} · ${escapeHtml(summary.grade)}";
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 8.5pt;
        color: #64748b;
      }
      @top-right {
        content: "FBISE · National Book Foundation";
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 8.5pt;
        color: #64748b;
      }
      @bottom-center {
        content: "Page " counter(page) " of " counter(pages);
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 8.5pt;
        color: #475569;
      }
    }

    @page :first {
      margin: 20mm 18mm;
      @top-left { content: none; }
      @top-right { content: none; }
      @bottom-center { content: none; }
    }

    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      padding: 0;
      font-family: "Plus Jakarta Sans", "Segoe UI", system-ui, -apple-system, sans-serif;
      font-size: 11.5pt;
      line-height: 1.62;
      color: #0f172a;
      background: #ffffff;
    }

    .cover-page {
      page-break-after: always;
      min-height: 245mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 18mm 14mm;
      border: 1.5pt solid #e2e8f0;
      border-top: 8pt solid ${escapeHtml(summary.accentColor)};
      border-radius: 6pt;
      background: #ffffff;
    }

    .cover-kicker {
      font-size: 10pt;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: ${escapeHtml(summary.accentColor)};
      margin-bottom: 10pt;
    }

    .cover-title {
      font-size: 32pt;
      font-weight: 700;
      line-height: 1.15;
      color: #0f172a;
      margin: 0 0 12pt 0;
    }

    .cover-subtitle {
      font-size: 14pt;
      color: #475569;
      margin: 0 0 22pt 0;
      line-height: 1.45;
    }

    .cover-meta-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10pt;
      margin-top: 24pt;
      padding-top: 16pt;
      border-top: 1pt solid #e2e8f0;
    }

    .cover-meta-item {
      padding: 10pt 12pt;
      background: #f8fafc;
      border: 1pt solid #e2e8f0;
      border-radius: 4pt;
    }

    .cover-meta-label {
      font-size: 8.5pt;
      color: #64748b;
      margin-bottom: 3pt;
    }

    .cover-meta-val {
      font-size: 12pt;
      font-weight: 600;
      color: #0f172a;
    }

    .cover-footer {
      border-top: 1pt solid #e2e8f0;
      padding-top: 12pt;
      font-size: 9.5pt;
      color: #475569;
    }

    .toc-page {
      page-break-after: always;
    }

    .toc-heading {
      font-size: 20pt;
      font-weight: 700;
      color: #0f172a;
      margin: 0 0 14pt 0;
      padding-bottom: 6pt;
      border-bottom: 2pt solid ${escapeHtml(summary.accentColor)};
    }

    .toc-list {
      list-style: none;
      margin: 0;
      padding: 0;
      column-count: 1;
    }

    .toc-item a {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 10pt;
      padding: 4pt 0;
      border-bottom: 0.5pt dotted #cbd5e1;
      text-decoration: none;
      color: #1e293b;
      font-size: 10pt;
    }

    .toc-level-1 a {
      font-weight: 700;
      color: #0f172a;
      padding-top: 7pt;
      font-size: 10.5pt;
    }

    .toc-level-2 a {
      padding-left: 12pt;
      color: #334155;
    }

    .toc-page {
      color: #64748b;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .book-body {
      width: 100%;
    }

    .book-source-page {
      margin-bottom: 10pt;
    }

    h1.book-h1 {
      font-size: 18pt;
      font-weight: 700;
      line-height: 1.25;
      color: #0f172a;
      margin: 18pt 0 8pt 0;
      padding-bottom: 5pt;
      border-bottom: 1.5pt solid ${escapeHtml(summary.accentColor)};
      break-after: avoid;
      page-break-after: avoid;
    }

    h2.book-h2 {
      font-size: 14pt;
      font-weight: 700;
      line-height: 1.3;
      color: #0f172a;
      margin: 14pt 0 6pt 0;
      break-after: avoid;
      page-break-after: avoid;
    }

    h3.book-h3 {
      font-size: 12pt;
      font-weight: 600;
      line-height: 1.35;
      color: #1e293b;
      margin: 11pt 0 4pt 0;
      break-after: avoid;
      page-break-after: avoid;
    }

    p {
      margin: 0 0 8pt 0;
      orphans: 3;
      widows: 3;
      overflow-wrap: break-word;
    }

    p.book-bullet {
      display: flex;
      gap: 6pt;
      padding-left: 8pt;
    }

    .book-bullet-dot {
      color: ${escapeHtml(summary.accentColor)};
      font-weight: 700;
    }

    figure.book-figure {
      margin: 12pt auto;
      padding: 8pt 12pt;
      background: #ffffff;
      border: 0.75pt solid #cbd5e1;
      border-radius: 5pt;
      text-align: center;
      break-inside: avoid;
      page-break-inside: avoid;
      width: fit-content;
      max-width: 100%;
    }

    figure.book-figure img {
      display: block;
      margin: 0 auto;
      max-width: 100%;
      max-height: 155mm;
      width: auto;
      height: auto;
      object-fit: contain;
    }

    figcaption.book-caption {
      margin-top: 6pt;
      font-size: 9.5pt;
      line-height: 1.4;
      color: #334155;
      font-weight: 600;
    }

    .book-footnote {
      margin-top: 4pt;
      font-size: 8.5pt;
      color: #64748b;
    }

    .book-table-wrap {
      margin: 12pt 0;
      border: 0.75pt solid #94a3b8;
      border-radius: 4pt;
      background: #ffffff;
    }

    .book-table-caption {
      padding: 6pt 9pt;
      background: #f1f5f9;
      border-bottom: 0.75pt solid #94a3b8;
      font-size: 9.5pt;
      font-weight: 700;
      color: #0f172a;
      break-after: avoid;
      page-break-after: avoid;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9.5pt;
      line-height: 1.4;
      table-layout: auto;
    }

    tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }

    th, td {
      border: 0.5pt solid #cbd5e1;
      padding: 5pt 7pt;
      text-align: left;
      vertical-align: top;
      overflow-wrap: break-word;
    }

    tr:first-child td, th {
      background: #f8fafc;
      font-weight: 700;
      color: #0f172a;
    }

    .book-equation {
      margin: 10pt 0;
      padding: 8pt 10pt;
      background: #f8fafc;
      border: 0.75pt solid #e2e8f0;
      border-radius: 4pt;
      text-align: center;
      break-inside: avoid;
      page-break-inside: avoid;
      overflow-x: hidden;
    }

    .book-code {
      margin: 10pt 0;
      padding: 8pt 10pt;
      background: #0f172a;
      color: #f8fafc;
      border-radius: 4pt;
      font-family: "IBM Plex Mono", "Courier New", monospace;
      font-size: 9pt;
      line-height: 1.45;
      white-space: pre-wrap;
      word-break: break-word;
      break-inside: avoid;
    }

    .katex {
      font-size: 1.02em;
    }
  </style>
</head>
<body>
  <section class="cover-page">
    <div>
      <div class="cover-kicker">${escapeHtml(summary.board)}</div>
      <h1 class="cover-title">${escapeHtml(summary.title)}</h1>
      <p class="cover-subtitle">${escapeHtml(summary.grade)} Model Textbook — Complete Merged &amp; Typeset Edition</p>
      <p style="font-size: 11pt; color: #334155; max-width: 135mm;">${escapeHtml(summary.description)}</p>
      <div class="cover-meta-grid">
        <div class="cover-meta-item">
          <div class="cover-meta-label">Source Pages Merged</div>
          <div class="cover-meta-val">${summary.totalPages} Pages</div>
        </div>
        <div class="cover-meta-item">
          <div class="cover-meta-label">Figures &amp; Diagrams</div>
          <div class="cover-meta-val">${summary.imageCount} In-Place Images</div>
        </div>
        <div class="cover-meta-item">
          <div class="cover-meta-label">Structured Tables</div>
          <div class="cover-meta-val">${summary.tableCount} Tables</div>
        </div>
        <div class="cover-meta-item">
          <div class="cover-meta-label">Mathematical Formulas</div>
          <div class="cover-meta-val">${summary.equationCount} Equations</div>
        </div>
      </div>
    </div>
    <div class="cover-footer">
      <strong>${escapeHtml(summary.publisher)}</strong> · Formatted for student readability (11.5pt body, 1.62 line-height, KaTeX math &amp; local verified figures).
    </div>
  </section>

  ${
    tocItems
      ? `<section class="toc-page">
    <h2 class="toc-heading">Contents Overview</h2>
    <ul class="toc-list">
      ${tocItems}
    </ul>
  </section>`
      : ''
  }

  <main class="book-body">
    ${bodyHtml}
  </main>
</body>
</html>`;
}
