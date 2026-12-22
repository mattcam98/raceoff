import { expect, it } from 'vitest';
import { keepAwake } from './wakeLock';

function browser(request?: () => Promise<{ release(): Promise<void> }>) {
  let onVis = () => {};
  const doc = {
    visibilityState: 'visible',
    addEventListener: (_: string, fn: () => void) => (onVis = fn),
    removeEventListener: () => (onVis = () => {}),
  };
  return { doc: doc as unknown as Document, nav: { wakeLock: request && { request } } as unknown as Navigator, show: (v: string) => ((doc.visibilityState = v), onVis()) };
}
const settle = () => new Promise((r) => setTimeout(r));

it('holds the screen awake, takes the lock again on coming back, and lets go at the end', async () => {
  let held = 0;
  const b = browser(async () => (held++, { release: async () => void held-- }));
  const heard: boolean[] = [];
  const stop = keepAwake((ok) => heard.push(ok), b.nav, b.doc);
  await settle();
  expect(held).toBe(1);
  // The browser drops the lock itself when the page is hidden.
  held = 0;
  b.show('hidden');
  await settle();
  expect(held).toBe(0);
  b.show('visible');
  await settle();
  expect(held).toBe(1);
  stop();
  await settle();
  expect(held).toBe(0);
  expect(heard).toEqual([true, true]);
});

it('lets go of a lock that arrives after the page has finished with it', async () => {
  let released = false;
  const b = browser(async () => ({ release: async () => void (released = true) }));
  keepAwake(() => {}, b.nav, b.doc)();
  await settle();
  expect(released).toBe(true);
});

it('says when the screen cannot be kept awake', async () => {
  const heard: boolean[] = [];
  keepAwake((ok) => heard.push(ok), browser().nav, browser().doc);
  const refused = browser(() => Promise.reject(new Error('NotAllowedError')));
  keepAwake((ok) => heard.push(ok), refused.nav, refused.doc);
  await settle();
  expect(heard).toEqual([false, false]);
});
