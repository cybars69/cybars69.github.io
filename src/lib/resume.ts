// Reads resume/Arsalan_Sheikh-Resume.tex, so /resume/ and the PDF always say the same thing.
// It knows only the commands that file uses, and throws on any other so the build fails instead of printing LaTeX.
// The heading block (name, phone) is skipped: the page has its own, without the phone number.

export type Item = { title: string; text: string };
export type Role = { org: string; where: string; role: string; when: string; items: Item[] };
/** Text fields are LaTeX: pass them through toHtml or toMd. */
export type Section = { title: string; text: string; roles: Role[]; items: Item[] };

/** The {…} group at or after `from`, and where it ends. */
function group(s: string, from: number): [string, number] {
  const start = from + s.slice(from).search(/\S/);
  if (s[start] !== '{') throw new Error(`Résumé: expected { near "${s.slice(from, from + 40)}"`);
  let depth = 0;
  for (let i = start; i < s.length; i++) {
    if (s[i] === '\\') i++;
    else if (s[i] === '{') depth++;
    else if (s[i] === '}' && --depth === 0) return [s.slice(start + 1, i), i + 1];
  }
  throw new Error(`Résumé: unclosed { near "${s.slice(start, start + 40)}"`);
}

function groups(s: string, from: number, count: number): [string[], number] {
  const out: string[] = [];
  for (; out.length < count; ) {
    const [text, end] = group(s, from);
    out.push(text);
    from = end;
  }
  return [out, from];
}

export function parseResume(tex: string): Section[] {
  const body = tex.split('\\begin{document}')[1]?.split('\\end{document}')[0];
  if (!body) throw new Error('Résumé: no document body');
  const parts = body.replace(/(?<!\\)%.*$/gm, '').split(/\\section\*?(?=\{)/).slice(1);

  return parts.map((part) => {
    const [title, start] = group(part, 0);
    const section: Section = { title, text: '', roles: [], items: [] };
    let rest = '';
    let at = start;
    const command = /\\(resumeSubheading|resumeItem|resumeSubItem)(?![A-Za-z])/g;
    command.lastIndex = start;
    for (let m = command.exec(part); m; m = command.exec(part)) {
      rest += part.slice(at, m.index);
      const [args, end] = groups(part, command.lastIndex, m[1] === 'resumeSubheading' ? 4 : 2);
      if (m[1] === 'resumeSubheading') section.roles.push({ org: args[0], where: args[1], role: args[2], when: args[3], items: [] });
      else (section.roles.at(-1) ?? section).items.push({ title: args[0], text: args[1] });
      at = command.lastIndex = end;
    }
    rest += part.slice(at);
    section.text = rest.replace(/\\resume(SubHeading|Item)List(Start|End)/g, '').trim();
    return section;
  });
}

type Format = { text: (s: string) => string; bold: (s: string) => string; italic: (s: string) => string; link: (href: string, s: string) => string };

function render(tex: string, f: Format): string {
  let out = '';
  for (let i = 0; i < tex.length; ) {
    if (tex[i] !== '\\') {
      const next = tex.indexOf('\\', i);
      const end = next < 0 ? tex.length : next;
      const plain = tex.slice(i, end);
      if (/[{}$~]/.test(plain)) throw new Error(`Résumé: unexpected LaTeX in "${plain}"`);
      out += f.text(plain.replace(/\s+/g, ' ').replace(/--/g, '–').replace(/'/g, '’'));
      i = end;
      continue;
    }
    const name = /^\\([A-Za-z]+|.)/s.exec(tex.slice(i))![1];
    i += name.length + 1;
    if (name === '&' || name === '%') out += f.text(name);
    else if (name === ',') out += ' ';
    else if (name === 'color') [, i] = group(tex, i);
    else if (name === 'textbf' || name === 'textit') {
      const [inner, end] = group(tex, i);
      out += (name === 'textbf' ? f.bold : f.italic)(render(inner, f));
      i = end;
    } else if (name === 'href' || name === 'proj') {
      const [[target, label], end] = groups(tex, i, 2);
      out += f.link(name === 'proj' ? `/projects/${target}/` : target, render(label, f));
      i = end;
    } else throw new Error(`Résumé: unknown command \\${name}. Add it to src/lib/resume.ts.`);
  }
  return out.trim() === '' ? '' : out;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Links open in a new tab, which a PDF can't ask for. */
export const toHtml = (tex: string) =>
  render(tex, {
    text: esc,
    bold: (s) => `<strong>${s}</strong>`,
    italic: (s) => `<em>${s}</em>`,
    link: (href, s) => `<a href="${esc(href)}" target="_blank" rel="noopener">${s}</a>`,
  });

export const toMd = (tex: string, origin: string) =>
  render(tex, {
    text: (s) => s,
    bold: (s) => `**${s}**`,
    italic: (s) => `*${s}*`,
    link: (href, s) => `[${s}](${new URL(href, origin).href})`,
  });
