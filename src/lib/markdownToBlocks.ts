import type { MineruBlock, MineruPage, MineruSpan } from './types';

/**
 * Splits a text line containing inline $...$ LaTeX expressions into text + inline_equation spans.
 */
export function parseInlineSpans(text: string): MineruSpan[] {
  const spans: MineruSpan[] = [];
  let i = 0;
  let buf = '';

  while (i < text.length) {
    if (text[i] === '$' && text[i + 1] !== '$') {
      // Find matching closing single $ (ignoring escaped \$)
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
        if (buf) {
          spans.push({ type: 'text', content: buf });
          buf = '';
        }
        const tex = text.slice(i + 1, j).trim();
        if (tex) {
          spans.push({ type: 'inline_equation', content: tex });
        }
        i = j + 1;
        continue;
      }
    }
    buf += text[i];
    i++;
  }

  if (buf) {
    spans.push({ type: 'text', content: buf });
  }
  return spans.length > 0 ? spans : [{ type: 'text', content: text }];
}

/**
 * Normalizes MinerU markdown into discrete logical segments (headings, images, tables, $$ equations, paragraphs)
 * even when an image tag sits directly adjacent to text or headings without blank lines.
 */
export function tokenizeMarkdownBlocks(markdown: string): string[] {
  // Put explicit blank lines around markdown images and HTML tables so they never stick to adjacent text
  const normalized = markdown
    .replace(/\r\n/g, '\n')
    .replace(/(!\[[^\]]*\]\([^)]+\))/g, '\n\n$1\n\n')
    .replace(/(<table[\s\S]*?<\/table>)/gi, '\n\n$1\n\n')
    .replace(/(\$\$[\s\S]*?\$\$)/g, '\n\n$1\n\n')
    .replace(/([^\n])\s+(#{1,6}\s+)/g, '$1\n\n$2');

  const rawChunks = normalized.split(/\n{2,}/);
  return rawChunks.map((c) => c.trim()).filter(Boolean);
}

function isCaptionText(text: string): boolean {
  return /^(Figure|Fig\.?|Diagram|Table|Chart)\s*\d/i.test(text.trim());
}

/**
 * Converts a MinerU Markdown chunk into MinerU `pdf_info` pages so that subjects missing a Part 1 JSON
 * merge cleanly into the identical `pdf_info` JSON schema.
 */
export function markdownToMineruPages(
  markdown: string,
  sourceChunkName: string,
  blocksPerPage = 18
): MineruPage[] {
  const segments = tokenizeMarkdownBlocks(markdown);
  const blocks: MineruBlock[] = [];

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];

    // 1. Standalone image: ![alt](url)
    const imgMatch = seg.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      const url = imgMatch[2].trim();
      const subBlocks: NonNullable<MineruBlock['blocks']> = [
        {
          type: 'image_body',
          lines: [{ spans: [{ type: 'image', image_path: url }] }],
          index: 0,
        },
      ];
      // Attach immediately following Figure/Fig caption if present
      const nextSeg = segments[i + 1];
      if (nextSeg && /^(Figure|Fig\.?|Diagram)\s*\d/i.test(nextSeg) && nextSeg.length < 320) {
        subBlocks.push({
          type: 'image_caption',
          lines: [{ spans: parseInlineSpans(nextSeg) }],
          index: 1,
        });
        i++;
      }
      blocks.push({
        type: 'image',
        blocks: subBlocks,
        index: blocks.length,
      });
      continue;
    }

    // 2. HTML table: <table>...</table>
    if (/^<table[\s>]/i.test(seg) && /<\/table>$/i.test(seg)) {
      const subBlocks: NonNullable<MineruBlock['blocks']> = [];
      // If the previous block was a short "Table X.Y: ..." paragraph, promote it into table_caption
      const prev = blocks[blocks.length - 1];
      if (prev && prev.type === 'text' && prev.lines?.length === 1) {
        const prevText = prev.lines[0].spans.map((s) => s.content ?? '').join('');
        if (/^Table\s*\d/i.test(prevText.trim()) && prevText.length < 320) {
          blocks.pop();
          subBlocks.push({
            type: 'table_caption',
            lines: [{ spans: prev.lines[0].spans }],
            index: 0,
          });
        }
      }
      subBlocks.push({
        type: 'table_body',
        lines: [{ spans: [{ type: 'table', html: seg }] }],
        index: subBlocks.length,
      });
      blocks.push({
        type: 'table',
        blocks: subBlocks,
        index: blocks.length,
      });
      continue;
    }

    // 3. Interline equation: $$...$$
    if (seg.startsWith('$$') && seg.endsWith('$$') && seg.length > 4) {
      const tex = seg.slice(2, -2).trim();
      blocks.push({
        type: 'interline_equation',
        lines: [{ spans: [{ type: 'interline_equation', content: tex }] }],
        index: blocks.length,
      });
      continue;
    }

    // 4. Headings (#, ##, ###)
    const headingMatch = seg.match(/^(#{1,6})\s+([\s\S]+)$/);
    if (headingMatch) {
      const hashes = headingMatch[1].length;
      const content = headingMatch[2].replace(/\n+/g, ' ').trim();
      const level = hashes === 1 ? 1 : hashes === 2 ? 2 : 3;
      blocks.push({
        type: 'title',
        level,
        lines: [{ spans: parseInlineSpans(content) }],
        index: blocks.length,
      });
      continue;
    }

    // 5. Regular text (split multi-line segments into lines)
    const lines = seg
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => ({ spans: parseInlineSpans(l) }));

    if (lines.length > 0) {
      // Check if previous block was an image without caption and this short line is a caption
      const prev = blocks[blocks.length - 1];
      if (
        prev &&
        prev.type === 'image' &&
        prev.blocks &&
        !prev.blocks.some((sb) => sb.type === 'image_caption') &&
        lines.length === 1 &&
        isCaptionText(seg) &&
        seg.length < 320
      ) {
        prev.blocks.push({
          type: 'image_caption',
          lines,
          index: prev.blocks.length,
        });
      } else {
        blocks.push({
          type: 'text',
          lines,
          index: blocks.length,
        });
      }
    }
  }

  // Group blocks into logical pages (breaking before level-1 headings when page is already >= 8 blocks)
  const pages: MineruPage[] = [];
  let current: MineruBlock[] = [];

  for (const blk of blocks) {
    const isMajorHeading = blk.type === 'title' && blk.level === 1;
    if (
      (current.length >= blocksPerPage) ||
      (isMajorHeading && current.length >= 8)
    ) {
      pages.push({
        page_idx: pages.length,
        page_size: [595, 842],
        para_blocks: current.map((b, idx) => ({ ...b, index: idx })),
        discarded_blocks: [],
        source_chunk: sourceChunkName,
        source_page_idx: pages.length,
        source_kind: 'markdown_converted',
      });
      current = [];
    }
    current.push(blk);
  }

  if (current.length > 0) {
    pages.push({
      page_idx: pages.length,
      page_size: [595, 842],
      para_blocks: current.map((b, idx) => ({ ...b, index: idx })),
      discarded_blocks: [],
      source_chunk: sourceChunkName,
      source_page_idx: pages.length,
      source_kind: 'markdown_converted',
    });
  }

  return pages;
}
