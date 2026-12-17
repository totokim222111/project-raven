import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('GESTURE-GUARD | index.html, style.css, main.mjs, and title.mjs block long-press text selection and double-tap browser gestures', () => {
  const html = readFileSync('dist/index.html', 'utf8');
  assert.match(html, /maximum-scale=1,user-scalable=no/, 'viewport meta blocks double-tap and pinch zoom');

  const css = readFileSync('dist/style.css', 'utf8');
  assert.match(css, /overscroll-behavior:\s*none/, 'blocks pull-to-refresh and overscroll bounce');
  assert.match(css, /-webkit-touch-callout:\s*none/, 'blocks iOS/Android/Quest long-press callout');
  assert.match(css, /-webkit-user-select:\s*none/, 'blocks webkit text selection');
  assert.match(css, /-webkit-user-drag:\s*none/, 'blocks drag ghosts');
  assert.match(css, /touch-action:\s*pan-y/, 'preserves smooth vertical scroll in scrollable panels');

  const main = readFileSync('dist/src/main.mjs', 'utf8');
  for (const ev of ['contextmenu', 'selectstart', 'dragstart', 'dblclick', 'gesturestart', 'touchstart', 'touchend']) {
    assert.ok(main.includes(`'${ev}'`), `main.mjs must guard ${ev}`);
  }

  const title = readFileSync('dist/src/raven/title.mjs', 'utf8');
  assert.match(title, /needsHold[\s\S]{0,80}preventDefault\(\)/, 'title hold button prevents default on pointerdown');
});
