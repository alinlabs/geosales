import test from 'node:test';
import assert from 'node:assert/strict';
import {
  accumulatePinchZoom,
  computeGestureScaleZoom,
  isPinchWheelEvent,
  screenOffsetToRotatedContainerPoint,
} from '../../src/lib/peta/map-gesture';

test('isPinchWheelEvent hanya bernilai true saat ctrlKey aktif agar scroll biasa tidak membajak zoom', () => {
  assert.equal(isPinchWheelEvent({ ctrlKey: false }), false);
  assert.equal(isPinchWheelEvent({ ctrlKey: true }), true);
});

test('accumulatePinchZoom mengakumulasi delta touchpad kecil hingga melewati satu langkah snap', () => {
  const first = accumulatePinchZoom({
    currentZoom: 8,
    remainderZoom: 0,
    deltaY: -10,
    minZoom: 4,
    maxZoom: 16,
    snap: 0.25,
    sensitivity: 0.01,
  });
  assert.equal(first.changed, false);
  assert.equal(first.nextZoom, 8);
  assert.ok(Math.abs(first.remainderZoom - 0.1) < 1e-6);

  const second = accumulatePinchZoom({
    currentZoom: 8,
    remainderZoom: first.remainderZoom,
    deltaY: -20,
    minZoom: 4,
    maxZoom: 16,
    snap: 0.25,
    sensitivity: 0.01,
  });
  assert.equal(second.changed, true);
  assert.equal(second.nextZoom, 8.25);
  assert.ok(Math.abs(second.remainderZoom - 0.05) < 1e-6);
});

test('accumulatePinchZoom mendukung zoom out (menciutkan) dan melakukan clamp di minZoom/maxZoom', () => {
  const out = accumulatePinchZoom({
    currentZoom: 5,
    remainderZoom: 0,
    deltaY: 120,
    minZoom: 4.5,
    maxZoom: 16,
    snap: 0.25,
    sensitivity: 0.01,
  });
  assert.equal(out.changed, true);
  assert.equal(out.nextZoom, 4.5);

  const atMax = accumulatePinchZoom({
    currentZoom: 16,
    remainderZoom: 0,
    deltaY: -100,
    minZoom: 4,
    maxZoom: 16,
    snap: 0.25,
    sensitivity: 0.01,
  });
  assert.equal(atMax.changed, false);
  assert.equal(atMax.nextZoom, 16);
  assert.equal(atMax.remainderZoom, 0);
});

test('computeGestureScaleZoom menghitung zoom Safari gesture secara proporsional dan tersnap', () => {
  assert.equal(
    computeGestureScaleZoom({
      baseZoom: 10,
      scale: 2,
      minZoom: 4,
      maxZoom: 16,
    }),
    11,
  );
  assert.equal(
    computeGestureScaleZoom({
      baseZoom: 10,
      scale: 0.5,
      minZoom: 4,
      maxZoom: 16,
    }),
    9,
  );
});

test('screenOffsetToRotatedContainerPoint memetakan posisi kursor layar ke kanvas peta yang diputar', () => {
  const unrotated = screenOffsetToRotatedContainerPoint({
    offsetFromCenterX: 100,
    offsetFromCenterY: 0,
    bearingDeg: 0,
    canvasWidthPx: 600,
    canvasHeightPx: 600,
  });
  assert.ok(Math.abs(unrotated.x - 400) < 1e-6);
  assert.ok(Math.abs(unrotated.y - 300) < 1e-6);

  const rot90 = screenOffsetToRotatedContainerPoint({
    offsetFromCenterX: 100,
    offsetFromCenterY: 0,
    bearingDeg: 90,
    canvasWidthPx: 600,
    canvasHeightPx: 600,
  });
  assert.ok(Math.abs(rot90.x - 300) < 1e-6);
  assert.ok(Math.abs(rot90.y - 200) < 1e-6);
});
