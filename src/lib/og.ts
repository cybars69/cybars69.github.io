// Share images (og:image), drawn at build time: satori lays the card out as SVG, sharp turns it into a PNG.
// Same paper, ink, marker and fonts as scripts/og/og-image.html, which still draws the home page's image.
import fs from 'node:fs';
import path from 'node:path';
import satori from 'satori';
import sharp from 'sharp';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

const C = { paper: '#F6F3EA', ink: '#1B1A17', ink2: '#55524A', marker: '#F5D547' };

// Static TTFs from the `geist` package: satori can't read woff2 or variable fonts.
const fontDir = path.join(process.cwd(), 'node_modules/geist/dist/fonts');
const font = (file: string) => fs.readFileSync(path.join(fontDir, file));
let fonts: Parameters<typeof satori>[1]['fonts'] | undefined;
const loadFonts = () =>
  (fonts ??= [
    { name: 'Geist', data: font('geist-sans/Geist-Regular.ttf'), weight: 400, style: 'normal' },
    { name: 'Geist', data: font('geist-sans/Geist-Bold.ttf'), weight: 700, style: 'normal' },
    { name: 'Geist Mono', data: font('geist-mono/GeistMono-Medium.ttf'), weight: 500, style: 'normal' },
  ]);

const svgData = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

// The site's logo mark, as in scripts/og/og-image.html.
const LOGO = svgData(
  `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><g fill="none" stroke="${C.ink}" stroke-linecap="round" stroke-linejoin="round"><path d="M90.5 28.5 C77 12 46 10 28 26 C10 44 14 80 36 96 C58 110 92 102 104 78 C110 66 108 52 100 42" stroke-width="5"/><path d="M87 26 C76 14 50 13 31 29 C15 47 19 82 41 97 C62 107 93 98 103 73" stroke-width="3"/><path d="M87 25 C70 13 42 16 26 33 C13 52 21 86 45 100" stroke-width="1.8"/><path d="M78 27 L92 30.5 L90 16" stroke-width="5"/><path d="M82 29 L91 30.5" stroke-width="2.5"/><path d="M71 51 C63 40 45 42 43 58 C41 75 59 81 71 66" stroke-width="7"/><path d="M71 45 C71 57 70 70 76 81" stroke-width="7"/></g></svg>`,
);

// The hand-drawn marker swipe behind highlighted words on the site.
const MARKER = svgData(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><path fill="${C.marker}" d="M1.2 17 C20 12 60 15 98.6 12 C100.4 35 99 70 99.6 91 C70 95 30 92 .6 95 C-.4 70 .9 40 1.2 17Z"/></svg>`,
);

type Node = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, ...children: (Node | string)[]): Node => ({
  type,
  props: { style, children: children.length === 1 ? children[0] : children },
});

/** Cut at a word boundary so the card never shows half a word. */
export function clip(text: string, max: number) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:.–-]+$/, '')}…`;
}

/** Bigger type for shorter titles, so every card fills the space the same way. */
export const titleSize = (title: string) => (title.length <= 32 ? 84 : title.length <= 56 ? 70 : title.length <= 84 ? 58 : 50);

export type OgCard = {
  /** small label above the title, drawn on the marker */
  kicker: string;
  title: string;
  description?: string;
  /** shown bottom right, e.g. arsalan.sh/blog */
  where: string;
};

export async function renderOg({ kicker, title, description, where }: OgCard): Promise<Buffer> {
  const t = clip(title, 110);
  const size = titleSize(t);
  const tree = h(
    'div',
    {
      // satori adds padding outside the box, so the box is the canvas minus the padding
      width: OG_WIDTH - 128, height: OG_HEIGHT - 112, display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
      padding: '56px 64px', background: C.paper, color: C.ink, fontFamily: 'Geist',
    },
    h(
      'div',
      { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
      h(
        'div',
        { display: 'flex', alignItems: 'center', gap: 18, fontFamily: 'Geist Mono', fontSize: 38, color: C.ink },
        { type: 'img', props: { src: LOGO, width: 64, height: 64 } },
        'arsalan',
      ),
      h(
        'div',
        {
          display: 'flex', fontFamily: 'Geist Mono', fontSize: 24, color: C.ink, padding: '6px 16px',
          backgroundImage: `url(${MARKER})`, backgroundSize: '100% 100%', backgroundRepeat: 'no-repeat',
        },
        clip(kicker, 40),
      ),
    ),
    h(
      'div',
      { display: 'flex', flexDirection: 'column', gap: 22 },
      h('div', { fontSize: size, fontWeight: 700, letterSpacing: -0.035 * size, lineHeight: 1.06 }, t),
      ...(description ? [h('div', { fontSize: 28, lineHeight: 1.35, color: C.ink2 }, clip(description, 150))] : []),
    ),
    h(
      'div',
      { display: 'flex', justifyContent: 'space-between', fontFamily: 'Geist Mono', fontSize: 24, color: C.ink2 },
      h('div', {}, 'Arsalan Sheikh, software engineer'),
      h('div', {}, where),
    ),
  );
  const svg = await satori(tree as never, { width: OG_WIDTH, height: OG_HEIGHT, fonts: loadFonts() });
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}
