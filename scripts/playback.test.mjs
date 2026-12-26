import test from 'node:test';
import assert from 'node:assert/strict';
import { visibleVideo, nextMediaIndex } from '../components/playback.ts';

const frames = new Map([
  ['photo', { y: 0, height: 420 }],
  ['first', { y: 420, height: 400 }],
  ['second', { y: 820, height: 400 }],
]);
const videos = new Set(['first', 'second']);

test('a larger photo does not suppress autoplay or lose its view', () => {
  const seen = [];
  assert.equal(visibleVideo(frames, videos, 0, 610, id => seen.push(id)), 'first');
  assert.deepEqual(seen, ['photo', 'first']);
});
test('scrolling selects one video, ignores slivers and respects filtering', () => {
  assert.equal(visibleVideo(frames, videos, 0, 440), null);
  assert.equal(visibleVideo(frames, videos, 660, 540), 'second');
  assert.equal(visibleVideo(frames, new Set(['first']), 660, 540), 'first');
  assert.equal(visibleVideo(frames, videos, 1300, 540), null);
});
test('profile header growth changes the viewport relative to posts', () => {
  assert.equal(visibleVideo(frames, videos, 200 - 100, 500), 'first');
  assert.equal(visibleVideo(frames, videos, 200 - 300, 500), null);
});
test('reels wrap in both directions, photos stop and missing posts are ignored', () => {
  assert.equal(nextMediaIndex(1, 1, 2, true), 0);
  assert.equal(nextMediaIndex(0, -1, 2, true), 1);
  assert.equal(nextMediaIndex(1, 1, 2, false), -1);
  assert.equal(nextMediaIndex(-1, 1, 0, true), -1);
});
