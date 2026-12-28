import test from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldApplySilentSelect,
  shouldClearSilentSelectOnKey,
} from '../../src/lib/utilitas/silent-select';

test('shouldApplySilentSelect allows only non-empty editable combobox inputs', () => {
  assert.equal(
    shouldApplySilentSelect({
      tagName: 'INPUT',
      type: 'text',
      role: 'combobox',
      valueLength: 5,
    }),
    true,
  );
  assert.equal(
    shouldApplySilentSelect({
      tagName: 'INPUT',
      type: 'search',
      role: 'COMBOBOX',
      valueLength: 3,
    }),
    true,
  );
});

test('shouldApplySilentSelect skips normal inputs and textareas without combobox role', () => {
  assert.equal(
    shouldApplySilentSelect({ tagName: 'INPUT', type: 'text', valueLength: 5 }),
    false,
  );
  assert.equal(
    shouldApplySilentSelect({ tagName: 'INPUT', type: 'email', valueLength: 10 }),
    false,
  );
  assert.equal(
    shouldApplySilentSelect({ tagName: 'INPUT', type: 'url', valueLength: 8 }),
    false,
  );
  assert.equal(
    shouldApplySilentSelect({ tagName: 'INPUT', type: 'search', valueLength: 3 }),
    false,
  );
  assert.equal(
    shouldApplySilentSelect({ tagName: 'TEXTAREA', valueLength: 20 }),
    false,
  );
  assert.equal(
    shouldApplySilentSelect({
      tagName: 'TEXTAREA',
      role: 'combobox',
      valueLength: 20,
    }),
    false,
  );
});

test('shouldApplySilentSelect skips empty, disabled, readOnly, hidden, non-text, or opted-out combobox inputs', () => {
  assert.equal(
    shouldApplySilentSelect({
      tagName: 'INPUT',
      type: 'text',
      role: 'combobox',
      valueLength: 0,
    }),
    false,
  );
  assert.equal(
    shouldApplySilentSelect({
      tagName: 'INPUT',
      type: 'text',
      role: 'combobox',
      disabled: true,
      valueLength: 4,
    }),
    false,
  );
  assert.equal(
    shouldApplySilentSelect({
      tagName: 'INPUT',
      type: 'text',
      role: 'combobox',
      readOnly: true,
      valueLength: 4,
    }),
    false,
  );
  assert.equal(
    shouldApplySilentSelect({
      tagName: 'INPUT',
      type: 'hidden',
      role: 'combobox',
      valueLength: 4,
    }),
    false,
  );
  assert.equal(
    shouldApplySilentSelect({
      tagName: 'INPUT',
      type: 'checkbox',
      role: 'combobox',
      valueLength: 2,
    }),
    false,
  );
  assert.equal(
    shouldApplySilentSelect({
      tagName: 'INPUT',
      type: 'text',
      role: 'combobox',
      valueLength: 4,
      silentSelectAttr: 'off',
    }),
    false,
  );
  assert.equal(
    shouldApplySilentSelect({
      tagName: 'SELECT',
      role: 'combobox',
      valueLength: 4,
    }),
    false,
  );
});

test('shouldClearSilentSelectOnKey clears on navigation, Escape, and Ctrl/Cmd+A', () => {
  assert.equal(shouldClearSilentSelectOnKey({ key: 'ArrowLeft' }), true);
  assert.equal(shouldClearSilentSelectOnKey({ key: 'ArrowDown' }), true);
  assert.equal(shouldClearSilentSelectOnKey({ key: 'Home' }), true);
  assert.equal(shouldClearSilentSelectOnKey({ key: 'Escape' }), true);
  assert.equal(
    shouldClearSilentSelectOnKey({ key: 'a', ctrlKey: true }),
    true,
  );
  assert.equal(
    shouldClearSilentSelectOnKey({ key: 'A', metaKey: true }),
    true,
  );
  assert.equal(shouldClearSilentSelectOnKey({ key: 'a' }), false);
  assert.equal(shouldClearSilentSelectOnKey({ key: 'Shift' }), false);
});
