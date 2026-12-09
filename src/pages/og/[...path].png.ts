// /og/blog/<slug>.png and /og/<page>.png: every share image, drawn at build time from the page's own text.
import type { APIRoute, GetStaticPaths } from 'astro';
import { publishedPosts } from '../../lib/numbering';
import { renderOg, type OgCard } from '../../lib/og';
import { pageCards } from '../../data/og';

export const getStaticPaths = (async () => {
  const posts = await publishedPosts();
  return [
    ...posts.map((p) => ({
      params: { path: `blog/${p.id}` },
      props: {
        card: {
          kicker: p.data.tags.slice(0, 2).join(' · ') || 'Writing',
          title: p.data.title,
          description: p.data.description,
          where: 'arsalan.sh/blog',
        } satisfies OgCard,
      },
    })),
    ...Object.entries(pageCards).map(([page, card]) => ({ params: { path: page }, props: { card } })),
  ];
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) =>
  new Response(new Uint8Array(await renderOg(props.card as OgCard)), { headers: { 'Content-Type': 'image/png' } });
