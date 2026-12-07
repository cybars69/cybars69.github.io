import { videos } from './videos';

export type PageKey = 'home' | 'projects' | 'blog' | 'videos' | 'about' | 'tools' | 'links' | 'contact';
export type NavItem = { key: PageKey; label: string; href: string };

const videosItem: NavItem[] = videos.length ? [{ key: 'videos', label: 'Videos', href: '/videos/' }] : [];

export const menu: NavItem[] = [
  { key: 'projects', label: 'Work', href: '/projects/' },
  { key: 'blog', label: 'Writing', href: '/blog/' },
  ...videosItem,
  { key: 'about', label: 'About & résumé', href: '/about/' },
  { key: 'contact', label: 'Contact', href: '/contact/' },
];

export const footerLinks: NavItem[] = [
  ...menu.slice(0, -1),
  { key: 'tools', label: 'Tools I use', href: '/tools/' },
  { key: 'links', label: 'Links', href: '/links/' },
  menu[menu.length - 1],
];
