// What each page's share image says. Blog posts and projects get theirs from their own title and description;
// the pages below are listed by hand. The home page and 404 keep public/images/og/arsalan.png.
import type { OgCard } from '../lib/og';

export const pageCards: Record<string, OgCard> = {
  about: {
    kicker: 'About',
    title: 'A software engineer from Kashmir',
    description: 'Backends, integrations, platforms and agents, from the first requirement to production.',
    where: 'arsalan.sh/about',
  },
  resume: {
    kicker: 'Résumé',
    title: 'Forward deployed engineer',
    description: 'Projects and results from every role, and a PDF to download.',
    where: 'arsalan.sh/resume',
  },
  blog: {
    kicker: 'Writing',
    title: 'What I built, what broke, and what fixed it',
    description: 'Backends, integrations, Workers, data pipelines and agents.',
    where: 'arsalan.sh/blog',
  },
  projects: {
    kicker: 'Work',
    title: 'Platforms, pipelines, agents and tools',
    description: 'Internal tools, commerce and booking platforms, data pipelines, agent skills and more.',
    where: 'arsalan.sh/projects',
  },
  tools: {
    kicker: 'Tools',
    title: 'Tools I use',
    description: 'The languages, frameworks, platforms and practices I work with, and what each was used for.',
    where: 'arsalan.sh/tools',
  },
  contact: {
    kicker: 'Contact',
    title: 'Get in touch',
    description: 'By email or with the contact form.',
    where: 'arsalan.sh/contact',
  },
  links: {
    kicker: 'Links',
    title: 'Where to find me',
    description: 'LinkedIn, GitHub, email, résumé, open source and things I made.',
    where: 'arsalan.sh/links',
  },
};

/** The share image for a page path, or undefined when the page uses its own or the site default. */
export function ogImagePath(pathname: string): string | undefined {
  const post = pathname.match(/^\/blog\/([^/]+)\/$/);
  if (post) return `/og/blog/${post[1]}.png`;
  const page = pathname.replace(/^\/|\/$/g, '');
  if (page in pageCards) return `/og/${page}.png`;
  return undefined;
}
