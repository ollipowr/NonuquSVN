import { expect, it } from 'vitest';
import { buildNavViews } from './navViews.js';

const expected = ['changes', 'logs', 'reflog', 'repo'];
it('keeps exactly the same order with a working copy', () => {
  const views = buildNavViews({
    hasWorkspace: true,
    changesCount: 3,
    showRepoBrowser: true,
  });
  expect(views.map((v) => v.id)).toEqual(expected);
  expect(views[0].badge).toBe(3);
});
it('disables unavailable contexts without removing tabs', () => {
  const views = buildNavViews({
    hasWorkspace: false,
    changesCount: 0,
    showRepoBrowser: true,
  });
  expect(views.map((v) => v.id)).toEqual(expected);
  expect(views.every((v) => v.disabled)).toBe(true);
});
it('hides the file browser outside development', () => {
  const views = buildNavViews({
    hasWorkspace: true,
    changesCount: 0,
    showRepoBrowser: false,
  });
  expect(views.map((v) => v.id)).toEqual(['changes', 'logs', 'reflog']);
});
it('disables workspace views without a project or working copy', () => {
  const views = buildNavViews({
    hasWorkspace: false,
    changesCount: 0,
    showRepoBrowser: true,
  });
  expect(views.every((v) => v.disabled)).toBe(true);
});
