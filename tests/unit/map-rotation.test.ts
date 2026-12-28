import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeAngleDeg,
  computeRotatedCanvasSize,
  normalizeBearingDeg,
  screenDeltaToMapPanDelta,
  shortestAngleDeltaDeg,
} from '../../src/lib/peta/map-rotation.ts';

test('normalizeBearingDeg menormalkan sudut ke rentang (-180, 180]', () => {
  assert.equal(normalizeBearingDeg(0), 0);
  assert.equal(normalizeBearingDeg(360), 0);
  assert.equal(normalizeBearingDeg(-360), 0);
  assert.equal(normalizeBearingDeg(180), 180);
  assert.equal(normalizeBearingDeg(-180), 180);
  assert.equal(normalizeBearingDeg(270), -90);
  assert.equal(normalizeBearingDeg(-270), 90);
  assert.equal(normalizeBearingDeg(375), 15);
  assert.equal(normalizeBearingDeg(NaN), 0);
});

test('computeRotatedCanvasSize menghasilkan sisi kanvas >= diagonal viewport', () => {
  const size = computeRotatedCanvasSize(800, 600, 24);
  assert.equal(size, 1024);
  assert.ok(computeRotatedCanvasSize(1440, 400, 24) > Math.hypot(1440, 400));
});

test('screenDeltaToMapPanDelta menyelaraskan arah geser layar pada setiap sudut rotasi', () => {
  // 0°: geser layar kanan (+10, 0) => panBy(-10, 0)
  const d0 = screenDeltaToMapPanDelta(10, 0, 0);
  assert.ok(Math.abs(d0.x - -10) < 1e-6 && Math.abs(d0.y) < 1e-6);

  // 90° CW: geser layar kanan (+10, 0) => panBy(0, +10)
  const d90 = screenDeltaToMapPanDelta(10, 0, 90);
  assert.ok(Math.abs(d90.x) < 1e-6 && Math.abs(d90.y - 10) < 1e-6);

  // 180°: geser layar kanan (+10, 0) => panBy(+10, 0)
  const d180 = screenDeltaToMapPanDelta(10, 0, 180);
  assert.ok(Math.abs(d180.x - 10) < 1e-6 && Math.abs(d180.y) < 1e-6);
});

test('computeAngleDeg dan shortestAngleDeltaDeg menghitung perubahan sudut terpendek', () => {
  assert.ok(Math.abs(computeAngleDeg({ x: 0, y: 0 }, { x: 10, y: 0 }) - 0) < 1e-6);
  assert.ok(Math.abs(computeAngleDeg({ x: 0, y: 0 }, { x: 0, y: 10 }) - 90) < 1e-6);
  assert.equal(shortestAngleDeltaDeg(170, -170), 20);
  assert.equal(shortestAngleDeltaDeg(-170, 170), -20);
});
