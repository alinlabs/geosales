import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTextareaAutoHeight } from '../../src/lib/utilitas/textarea-height';

test('computeTextareaAutoHeight keeps empty and 1-line content at 1-line height without scroll', () => {
  const result = computeTextareaAutoHeight({
    scrollHeight: 20,
    lineHeight: 20,
    paddingY: 20,
    borderY: 2,
    minLines: 1,
    maxLines: 3,
  });
  assert.equal(result.minHeightPx, 42);
  assert.equal(result.maxHeightPx, 82);
  assert.equal(result.heightPx, 42);
  assert.equal(result.scrollable, false);
});

test('computeTextareaAutoHeight grows cleanly for 2 and 3 lines without scroll', () => {
  const twoLines = computeTextareaAutoHeight({
    scrollHeight: 60,
    lineHeight: 20,
    paddingY: 20,
    borderY: 2,
    minLines: 1,
    maxLines: 3,
  });
  assert.equal(twoLines.heightPx, 62);
  assert.equal(twoLines.scrollable, false);

  const threeLinesExact = computeTextareaAutoHeight({
    scrollHeight: 80,
    lineHeight: 20,
    paddingY: 20,
    borderY: 2,
    minLines: 1,
    maxLines: 3,
  });
  assert.equal(threeLinesExact.heightPx, 82);
  assert.equal(threeLinesExact.scrollable, false);
});

test('computeTextareaAutoHeight caps at 3 lines and enables scroll beyond 3 lines', () => {
  const fourLines = computeTextareaAutoHeight({
    scrollHeight: 100,
    lineHeight: 20,
    paddingY: 20,
    borderY: 2,
    minLines: 1,
    maxLines: 3,
  });
  assert.equal(fourLines.heightPx, 82);
  assert.equal(fourLines.scrollable, true);
});
