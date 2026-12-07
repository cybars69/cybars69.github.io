// An empty list hides Videos from the menu, footer, home page, sitemap and llms.txt.
export type Video = { title: string; description: string; href: string; date: string; length: string; poster: string };
export const videos: Video[] = [];
