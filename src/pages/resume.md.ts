import { resumeMd, markdownResponse } from '../lib/markdown';
export const GET = () => markdownResponse(resumeMd());
