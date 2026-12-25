import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePopoverPlacement,
  getVisualViewportMetrics,
} from '../../src/lib/utilitas/visual-viewport';

test('getVisualViewportMetrics returns safe defaults in non-DOM environment', () => {
  const metrics = getVisualViewportMetrics();
  assert.ok(metrics.width > 0);
  assert.ok(metrics.height > 0);
  assert.equal(metrics.right, metrics.left + metrics.width);
  assert.equal(metrics.bottom, metrics.top + metrics.height);
});

test('computePopoverPlacement opens below when enough space is available', () => {
  const result = computePopoverPlacement({
    anchorTop: 100,
    anchorBottom: 144,
    viewportTop: 0,
    viewportBottom: 800,
    preferredMaxHeight: 260,
  });
  assert.equal(result.openAbove, false);
  assert.equal(result.top, 150);
  assert.equal(result.maxHeight, 260);
});

test('computePopoverPlacement opens above when soft keyboard shrinks bottom space', () => {
  const result = computePopoverPlacement({
    anchorTop: 360,
    anchorBottom: 404,
    viewportTop: 0,
    viewportBottom: 440,
    preferredMaxHeight: 260,
  });
  assert.equal(result.openAbove, true);
  assert.ok(result.top >= 12);
  assert.equal(result.maxHeight, 260);
  assert.ok(result.top + result.maxHeight <= 354);
});

test('computePopoverPlacement clamps maxHeight when both sides are tight', () => {
  const result = computePopoverPlacement({
    anchorTop: 140,
    anchorBottom: 184,
    viewportTop: 0,
    viewportBottom: 280,
    preferredMaxHeight: 260,
    minBelowSpace: 180,
  });
  assert.equal(result.openAbove, true);
  assert.ok(result.maxHeight >= 120);
  assert.ok(result.top >= 12);
});
