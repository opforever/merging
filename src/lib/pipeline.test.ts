import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { SUBJECT_SPECS } from './books';
import {
  markdownToMineruPages,
  parseInlineSpans,
  tokenizeMarkdownBlocks,
} from './markdownToBlocks';
import {
  collectImageUrlsFromDocument,
  computeDocumentStats,
  mergeSubjectChunks,
} from './merger';
import {
  buildWholeBookPrintHtml,
  renderBlockToHtml,
  renderMineruTableHtml,
} from './renderer';
import { urlToLocalFilename } from './imageCache';

test('parseInlineSpans splits inline LaTeX and text cleanly', () => {
  const spans = parseInlineSpans('The formula is $E = mc^2$ and $pK_b = -\\log K_b$.');
  assert.equal(spans.length, 5);
  assert.equal(spans[0].type, 'text');
  assert.equal(spans[1].type, 'inline_equation');
  assert.equal(spans[1].content, 'E = mc^2');
  assert.equal(spans[3].type, 'inline_equation');
  assert.equal(spans[4].content, '.');
});

test('tokenizeMarkdownBlocks isolates inline images and tables from surrounding text', () => {
  const md = `![image](https://cdn-mineru.openxlab.org.cn/a.jpg)Model Textbook\n\n## Chapter 1\n\n<table><tr><td>A</td></tr></table>`;
  const tokens = tokenizeMarkdownBlocks(md);
  assert.equal(tokens[0], '![image](https://cdn-mineru.openxlab.org.cn/a.jpg)');
  assert.equal(tokens[1], 'Model Textbook');
  assert.equal(tokens[2], '## Chapter 1');
  assert.equal(tokens[3], '<table><tr><td>A</td></tr></table>');
});

test('markdownToMineruPages converts headings, images, captions, tables, and equations into valid pdf_info blocks', () => {
  const md = [
    '# Chapter 1: Foundations',
    '',
    '![image](https://cdn-mineru.openxlab.org.cn/fig1.jpg)',
    '',
    'Figure 1.1: Logic circuit diagram',
    '',
    'Table 1.1: Truth table',
    '',
    '<table><tr><td>A</td><td><eq>A^2</eq></td></tr></table>',
    '',
    '$$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$',
  ].join('\n');

  const pages = markdownToMineruPages(md, 'test.md');
  assert.equal(pages.length, 1);
  const types = pages[0].para_blocks.map((b) => b.type);
  assert.deepEqual(types, ['title', 'image', 'table', 'interline_equation']);
  assert.equal(pages[0].para_blocks[1].blocks?.[1]?.type, 'image_caption');
  assert.equal(pages[0].para_blocks[2].blocks?.[0]?.type, 'table_caption');
});

test('renderMineruTableHtml renders <eq> tags via KaTeX', () => {
  const rendered = renderMineruTableHtml('<table><tr><td><eq>K_b</eq></td></tr></table>');
  assert.ok(rendered.includes('katex'));
  assert.ok(!rendered.includes('<eq>'));
});

test('mergeSubjectChunks merges Computer Science JSON chunks with continuous page_idx', () => {
  const cs = SUBJECT_SPECS.find((s) => s.id === 'computer-science')!;
  const rootDir = path.resolve(process.cwd());
  const doc = mergeSubjectChunks(cs, rootDir);
  assert.equal(doc.pdf_info.length, 226);
  assert.equal(doc.pdf_info[0].page_idx, 0);
  assert.equal(doc.pdf_info[225].page_idx, 225);
  const stats = computeDocumentStats(doc);
  assert.ok(stats.imageCount > 200);
  assert.ok(stats.tableCount > 50);
  const urls = collectImageUrlsFromDocument(doc);
  assert.ok(urls.length > 200);
});

test('renderBlockToHtml and buildWholeBookPrintHtml embed local image URLs and print rules', () => {
  const html = renderBlockToHtml(
    {
      type: 'image',
      blocks: [
        {
          type: 'image_body',
          lines: [
            {
              spans: [
                {
                  type: 'image',
                  image_path: 'https://cdn-mineru.openxlab.org.cn/sample.png',
                },
              ],
            },
          ],
        },
        {
          type: 'image_caption',
          lines: [{ spans: [{ type: 'text', content: 'Figure 2.1: Test' }] }],
        },
      ],
    },
    0,
    0,
    {
      resolveImageUrl: (u) => `/book-images/${urlToLocalFilename(u)}`,
    }
  );
  assert.ok(html.includes('<figure class="book-figure">'));
  assert.ok(html.includes('/book-images/'));
  assert.ok(html.includes('Figure 2.1: Test'));

  const printHtml = buildWholeBookPrintHtml(
    {
      subject_id: 'english',
      subject_title: 'English',
      pdf_info: [
        {
          page_idx: 0,
          para_blocks: [
            {
              type: 'title',
              level: 1,
              lines: [{ spans: [{ type: 'text', content: 'Unit 1: Reading' }] }],
            },
          ],
        },
      ],
    },
    {
      id: 'english',
      title: 'English',
      shortTitle: 'English',
      grade: 'Grade 11',
      board: 'FBISE',
      publisher: 'NBF',
      accentColor: '#0D9488',
      description: 'Desc',
      totalPages: 1,
      totalBlocks: 1,
      imageCount: 0,
      tableCount: 0,
      equationCount: 0,
      chaptersCount: 1,
      chapters: [{ id: 'ch-0-0', title: 'Unit 1: Reading', level: 1, pageIdx: 0, blockIndex: 0 }],
      sourceChunks: [],
      jsonReady: true,
      jsonBytes: 100,
      pdfReady: true,
      pdfBytes: 100,
    },
    {
      resolveImageUrl: (u) => u,
      katexCssHref: '/katex.min.css',
    }
  );
  assert.ok(printHtml.includes('@page'));
  assert.ok(printHtml.includes('font-size: 11.5pt'));
  assert.ok(printHtml.includes('Unit 1: Reading'));
});
