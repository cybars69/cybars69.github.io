import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { test } from 'node:test';
import { parseResume, toHtml, toMd } from '../src/lib/resume.ts';

const tex = readFileSync(new URL('../resume/Arsalan_Sheikh-Resume.tex', import.meta.url), 'utf8');

test('every role and item in the .tex reaches the page', () => {
  const sections = parseResume(tex);
  const body = tex.split('\\begin{document}')[1];
  const count = (re: RegExp) => [...body.matchAll(re)].length;
  assert.equal(sections.flatMap((s) => s.roles).length, count(/\\resumeSubheading\b/g));
  assert.equal(sections.flatMap((s) => [...s.items, ...s.roles.flatMap((r) => r.items)]).length, count(/\\resume(Sub)?Item\{/g) + count(/\\resumeSubItem\n/g));
  const all = sections.flatMap((s) => [s.title, s.text, ...s.items.flatMap((i) => [i.title, i.text]), ...s.roles.flatMap((r) => [r.org, r.role, r.when, r.where, ...r.items.flatMap((i) => [i.title, i.text])])]);
  const html = all.map(toHtml).join('\n');
  assert.doesNotMatch(html, /\\|[{}]/);
  for (const [, slug] of html.matchAll(/href="\/projects\/([^/]+)\/"/g)) assert.ok(existsSync(new URL(`../src/content/projects/${slug}.md`, import.meta.url)), slug);
});

test('formatting, links and escaping', () => {
  assert.equal(toHtml(String.raw`R\&D \textbf{170\,s} <b> 8--10`), 'R&amp;D <strong>170 s</strong> &lt;b&gt; 8–10');
  assert.equal(toHtml(String.raw`\proj{x}{Y}`), '<a href="/projects/x/" target="_blank" rel="noopener">Y</a>');
  assert.equal(toMd(String.raw`\proj{x}{Y} 99\%`, 'https://a.b'), '[Y](https://a.b/projects/x/) 99%');
  assert.throws(() => toHtml(String.raw`\unknown{x}`), /unknown command/);
});
