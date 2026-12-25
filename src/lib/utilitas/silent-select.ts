export const SILENT_SELECT_ATTR = 'data-silent-select';

const ELIGIBLE_INPUT_TYPES = new Set([
  'text',
  'search',
  'email',
  'url',
  'tel',
  'password',
  'number',
]);

const CLEAR_ON_KEY_NAMES = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Escape',
]);

export interface SilentSelectTargetDescriptor {
  tagName: string;
  type?: string;
  role?: string | null;
  disabled?: boolean;
  readOnly?: boolean;
  valueLength: number;
  silentSelectAttr?: string | null;
}

export function shouldApplySilentSelect(
  target: SilentSelectTargetDescriptor,
): boolean {
  if (target.disabled || target.readOnly) return false;
  if (target.silentSelectAttr === 'off') return false;
  if (target.valueLength <= 0) return false;
  if (target.role?.toLowerCase() !== 'combobox') return false;

  const tag = target.tagName.toUpperCase();
  if (tag !== 'INPUT') return false;

  const type = (target.type ?? 'text').toLowerCase();
  return ELIGIBLE_INPUT_TYPES.has(type);
}

export function shouldClearSilentSelectOnKey(event: {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}): boolean {
  if (CLEAR_ON_KEY_NAMES.has(event.key)) return true;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
    return true;
  }
  return false;
}

function isComboboxInputElement(
  node: EventTarget | null,
): node is HTMLInputElement {
  if (typeof window === 'undefined' || !(node instanceof HTMLInputElement)) {
    return false;
  }
  if (node.getAttribute('role')?.toLowerCase() !== 'combobox') {
    return false;
  }
  return ELIGIBLE_INPUT_TYPES.has((node.type || 'text').toLowerCase());
}

function clearSilentSelect(el: HTMLInputElement): void {
  if (el.getAttribute(SILENT_SELECT_ATTR) === 'true') {
    el.removeAttribute(SILENT_SELECT_ATTR);
  }
}

export function installSilentSelectOnFocus(
  doc: Document = document,
): () => void {
  let pendingMouseFocusEl: HTMLInputElement | null = null;
  let pointerDownX = 0;
  let pointerDownY = 0;
  let pointerDragged = false;

  function onMouseDown(event: MouseEvent) {
    const target = event.target;
    if (!isComboboxInputElement(target)) {
      pendingMouseFocusEl = null;
      return;
    }

    pointerDownX = event.clientX;
    pointerDownY = event.clientY;
    pointerDragged = false;

    if (doc.activeElement === target) {
      // Subsequent click inside an already-focused combobox releases silent select
      // so normal caret placement and drag selection show visibly.
      clearSilentSelect(target);
      pendingMouseFocusEl = null;
    } else {
      pendingMouseFocusEl = target;
    }
  }

  function onMouseMove(event: MouseEvent) {
    if (!pendingMouseFocusEl || (event.buttons & 1) === 0) return;
    const dx = Math.abs(event.clientX - pointerDownX);
    const dy = Math.abs(event.clientY - pointerDownY);
    if (dx > 4 || dy > 4) {
      pointerDragged = true;
      clearSilentSelect(pendingMouseFocusEl);
    }
  }

  function onFocusIn(event: FocusEvent) {
    const target = event.target;
    if (!isComboboxInputElement(target)) return;

    const eligible = shouldApplySilentSelect({
      tagName: target.tagName,
      type: target.type,
      role: target.getAttribute('role'),
      disabled: target.disabled,
      readOnly: target.readOnly,
      valueLength: target.value.length,
      silentSelectAttr: target.getAttribute(SILENT_SELECT_ATTR),
    });

    if (!eligible) {
      clearSilentSelect(target);
      return;
    }

    target.setAttribute(SILENT_SELECT_ATTR, 'true');
    try {
      target.select();
    } catch {
      clearSilentSelect(target);
    }
  }

  function onMouseUp(event: MouseEvent) {
    const target = event.target;
    if (!pendingMouseFocusEl) return;

    const el = pendingMouseFocusEl;
    pendingMouseFocusEl = null;

    if (
      target === el &&
      !pointerDragged &&
      el.getAttribute(SILENT_SELECT_ATTR) === 'true'
    ) {
      // Keep the silent full selection intact instead of collapsing to a caret.
      event.preventDefault();
    }
  }

  function onDoubleClick(event: MouseEvent) {
    if (isComboboxInputElement(event.target)) {
      clearSilentSelect(event.target);
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    const target = event.target;
    if (!isComboboxInputElement(target)) return;
    if (target.getAttribute(SILENT_SELECT_ATTR) !== 'true') return;

    if (shouldClearSilentSelectOnKey(event)) {
      clearSilentSelect(target);
    }
  }

  function onInput(event: Event) {
    const target = event.target;
    if (isComboboxInputElement(target)) {
      clearSilentSelect(target);
    }
  }

  function onFocusOut(event: FocusEvent) {
    const target = event.target;
    if (isComboboxInputElement(target)) {
      clearSilentSelect(target);
      if (pendingMouseFocusEl === target) {
        pendingMouseFocusEl = null;
      }
    }
  }

  doc.addEventListener('mousedown', onMouseDown, true);
  doc.addEventListener('mousemove', onMouseMove, true);
  doc.addEventListener('mouseup', onMouseUp, true);
  doc.addEventListener('dblclick', onDoubleClick, true);
  doc.addEventListener('focusin', onFocusIn, true);
  doc.addEventListener('keydown', onKeyDown, true);
  doc.addEventListener('input', onInput, true);
  doc.addEventListener('focusout', onFocusOut, true);

  return () => {
    doc.removeEventListener('mousedown', onMouseDown, true);
    doc.removeEventListener('mousemove', onMouseMove, true);
    doc.removeEventListener('mouseup', onMouseUp, true);
    doc.removeEventListener('dblclick', onDoubleClick, true);
    doc.removeEventListener('focusin', onFocusIn, true);
    doc.removeEventListener('keydown', onKeyDown, true);
    doc.removeEventListener('input', onInput, true);
    doc.removeEventListener('focusout', onFocusOut, true);
  };
}
