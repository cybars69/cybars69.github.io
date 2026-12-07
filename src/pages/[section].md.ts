import { videos } from '../data/videos';
import { videosMd, markdownResponse } from '../lib/markdown';

export const getStaticPaths = () => (videos.length ? [{ params: { section: 'videos' } }] : []);
export const GET = () => markdownResponse(videosMd());
