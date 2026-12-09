import test from 'node:test';
import assert from 'node:assert/strict';
import { ogImagePath, pageCards } from '../src/data/og.ts';

test('every blog post and listed page gets its own share image; the rest fall back', () => {
  assert.equal(ogImagePath('/blog/dropping-the-agent-framework/'), '/og/blog/dropping-the-agent-framework.png');
  for (const page of Object.keys(pageCards)) assert.equal(ogImagePath(`/${page}/`), `/og/${page}.png`);
  assert.equal(ogImagePath('/'), undefined);
  assert.equal(ogImagePath('/projects/booking-agent/'), undefined, 'projects bring their own image');
  assert.equal(ogImagePath('/blog/a/b/'), undefined);
});
