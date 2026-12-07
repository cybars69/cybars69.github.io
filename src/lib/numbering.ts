// Order of posts and projects. Posts run oldest first (same-day posts by title); projects run in the order the Work
// page lists them: recent, side, written by hand, then each project's `order`. `tn` isn't shown anywhere: it stays the
// `identifier` in each post's JSON-LD.
import { getCollection, type CollectionEntry } from 'astro:content';

const pad = (n: number) => String(n).padStart(3, '0');

/** Blog posts that ship: everything in dev, drafts excluded from production builds. */
export const publishedPosts = () => getCollection('blog', ({ data }) => import.meta.env.DEV || !data.draft);
const ERA_RANK = { recent: 0, side: 1, 'pre-ai': 2 } as const;

export async function techNotes() {
  const posts = (await publishedPosts()).sort(
    (a, b) => a.data.date.valueOf() - b.data.date.valueOf() || a.data.title.localeCompare(b.data.title),
  );
  return posts.map((post, i) => ({ post, tn: `TN-${pad(i + 1)}` }));
}

export async function caseStudies() {
  const projects = (await getCollection('projects')).sort(
    (a, b) => ERA_RANK[a.data.era] - ERA_RANK[b.data.era] || a.data.order - b.data.order,
  );
  return projects.map((project, i) => ({ project, cs: `CS-${pad(i + 1)}` }));
}

export const isoDate = (d: Date) => d.toISOString().slice(0, 10);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "12 Nov 2026" */
export const shortDate = (d: Date) => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;

export type Category = 'Employment' | 'Open source' | 'Client' | 'Side project' | 'Written by hand';

/** Category on the Work page, derived from the existing `era` and `kind` fields. */
export function category(p: CollectionEntry<'projects'>['data']): Category {
  const kind = (p.kind ?? '').toLowerCase();
  if (kind.includes('full-time')) return 'Employment';
  if (kind.includes('open source')) return 'Open source';
  if (kind.includes('client') || kind.includes('studio') || kind.includes('internal')) return 'Client';
  if (p.era === 'pre-ai') return 'Written by hand';
  return 'Side project';
}

/** "killed" projects are retired: no outbound link, and a stamp on the card. */
export const retired = (p: CollectionEntry<'projects'>['data']) => p.status === 'killed';
