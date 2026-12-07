// Prepares rendered Markdown HTML for the article layout: a contents list, scrollable tables, captioned images and
// labelled code blocks. Works on the HTML that Astro's Markdown pipeline already produced, so the content files stay
// plain Markdown. Heading ids are linked to from elsewhere: the counters below only exist to keep old ids the same.

export type TocEntry = { id: string; text: string; depth: 2 | 3 };

const stripTags = (s: string) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const decode = (s: string) =>
  s.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

const LANGS: Record<string, string> = { js: 'JavaScript', ts: 'TypeScript', py: 'Python', sh: 'Shell', bash: 'Shell', text: 'Text', txt: 'Text', yml: 'YAML', md: 'Markdown' };

// whole-line comments, by language (the code is already escaped)
const HASH = /^(\s*)(#(?!include|define|if|end|pragma).*)$/gm;
const SLASH = /^(\s*)(\/\/.*|\/\*.*|\*(?:\s.*|\/)?)$/gm;
const DASH = /^(\s*)(--.*)$/gm;
const COMMENTS: Record<string, RegExp> = {
  py: HASH, python: HASH, sh: HASH, bash: HASH, yaml: HASH, yml: HASH, toml: HASH, nginx: HASH, dockerfile: HASH,
  js: SLASH, ts: SLASH, tsx: SLASH, jsx: SLASH, jsonc: SLASH, css: SLASH, c: SLASH, cpp: SLASH, sql: DASH,
};

export function appNote(html: string, opts: { dropTitle?: boolean } = {}) {
  let out = html;

  // A synced README opens with its own <h1>; the page already has one.
  if (opts.dropTitle) {
    out = out.replace(/^\s*(?:<!--[\s\S]*?-->\s*)*<h1[^>]*>([\s\S]*?)<\/h1>/, '');
  }
  out = out.replace(/<h1(\s[^>]*)?>([\s\S]*?)<\/h1>/g, '<h2$1>$2</h2>');

  const toc: TocEntry[] = [];
  let h2 = 0;
  let h3 = 0;
  let section = '';
  // raw HTML tables (README layouts, with attributes) stay as they are; only Markdown tables get a wrapper
  const wrapped: boolean[] = [];
  const ids = new Set<string>();

  const TOKEN = /<h([23])(\s[^>]*)?>([\s\S]*?)<\/h\1>|<table(?:\s[^>]*)?>|<\/table>|<pre[^>]*>\s*<code(?:\s+class="language-([\w+-]+)")?[^>]*>|<\/code>\s*<\/pre>|<p>\s*(<img\s[^>]*?\/?>)\s*<\/p>/g;

  out = out.replace(TOKEN, (m, level, attrs = '', inner, lang, img) => {
    if (level) {
      const text = stripTags(inner);
      let no: string;
      if (level === '2') {
        h2 += 1;
        h3 = 0;
        no = String(h2);
        section = text;
      } else {
        h3 += 1;
        no = h2 ? `${h2}.${h3}` : String(h3);
      }
      let id = /id="([^"]+)"/.exec(attrs)?.[1] ?? `s-${no.replace('.', '-')}`;
      if (ids.has(id)) id = `${id}-${no.replace('.', '-')}`;
      ids.add(id);
      toc.push({ id, text: decode(text), depth: Number(level) as 2 | 3 });
      return `<h${level} id="${id}">${inner}</h${level}>`;
    }
    if (m.startsWith('<table')) {
      wrapped.push(m === '<table>');
      if (m !== '<table>') return m;
      const name = section ? `Table: ${esc(decode(section))}` : 'Table';
      return `<div class="tbl" role="region" aria-label="${name}" tabindex="0"><table>`;
    }
    if (m === '</table>') return wrapped.pop() ? '</table></div>' : m;
    if (m.startsWith('<pre')) {
      const label = lang ? LANGS[lang] ?? lang : 'Text';
      return `<figure class="code"><figcaption>${esc(label)}</figcaption><pre tabindex="0"><code data-lang="${lang ?? ''}">`;
    }
    if (m.startsWith('</code>')) return '</code></pre></figure>';
    if (img) {
      const alt = decode(/alt="([^"]*)"/.exec(img)?.[1] ?? '');
      const lazy = img.includes('loading=') ? img : img.replace('<img', '<img loading="lazy"');
      return `<figure class="fig">${lazy}${alt ? `<figcaption>${esc(alt)}</figcaption>` : ''}</figure>`;
    }
    return m;
  });

  out = out.replace(/<code data-lang="([^"]*)">([\s\S]*?)<\/code>/g, (_, lang, code) => {
    const re = COMMENTS[lang.toLowerCase()];
    return `<code>${re ? code.replace(re, '$1<span class="c">$2</span>') : code}</code>`;
  });

  // dates don't break across lines
  out = out.replace(/<td>(\d{4}-\d\d-\d\d)<\/td>/g, '<td class="nowrap">$1</td>');

  return { html: out, toc };
}

/** Whole minutes at 220 words a minute, code included. */
export const readingTime = (body = '') => Math.max(1, Math.round(body.split(/\s+/).filter(Boolean).length / 220));
