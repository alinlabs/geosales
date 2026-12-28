import type { DocumentFormState, SavedDocumentDraft } from '../templates/types';

export const DOCUMENT_DRAFTS_STORAGE_KEY = 'gmg_dokumen_drafts_v1';
const MAX_SAVED_DRAFTS = 40;

export function loadSavedDocumentDrafts(): SavedDocumentDraft[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DOCUMENT_DRAFTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedDocumentDraft =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.label === 'string' &&
          typeof item.templateId === 'string' &&
          typeof item.updatedAtIso === 'string' &&
          typeof item.state === 'object' &&
          item.state !== null,
      )
      .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
  } catch {
    return [];
  }
}

function persistDrafts(drafts: SavedDocumentDraft[]): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(
      DOCUMENT_DRAFTS_STORAGE_KEY,
      JSON.stringify(drafts.slice(0, MAX_SAVED_DRAFTS)),
    );
    return true;
  } catch {
    return false;
  }
}

export function saveDocumentDraft(
  state: DocumentFormState,
  existingId?: string | null,
  customLabel?: string,
): { drafts: SavedDocumentDraft[]; saved: SavedDocumentDraft; ok: boolean } {
  const current = loadSavedDocumentDrafts();
  const id =
    existingId?.trim() ||
    `draft_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const fallbackLabel =
    [state.judulProyek.trim(), state.klienTujuan.trim()]
      .filter(Boolean)
      .join(' — ') || state.nomorDokumen || 'Draf Tanpa Judul';
  const saved: SavedDocumentDraft = {
    id,
    label: (customLabel?.trim() || fallbackLabel).slice(0, 120),
    templateId: state.templateId,
    updatedAtIso: new Date().toISOString(),
    state: {
      ...state,
      items: state.items.map((item) => ({ ...item })),
    },
  };

  const next = [saved, ...current.filter((d) => d.id !== id)];
  const ok = persistDrafts(next);
  return { drafts: next.slice(0, MAX_SAVED_DRAFTS), saved, ok };
}

export function deleteDocumentDraft(id: string): SavedDocumentDraft[] {
  const next = loadSavedDocumentDrafts().filter((d) => d.id !== id);
  persistDrafts(next);
  return next;
}

export function duplicateDocumentDraft(id: string): SavedDocumentDraft[] {
  const current = loadSavedDocumentDrafts();
  const target = current.find((d) => d.id === id);
  if (!target) return current;
  const copy: SavedDocumentDraft = {
    ...target,
    id: `draft_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    label: `${target.label} (Salinan)`.slice(0, 120),
    updatedAtIso: new Date().toISOString(),
    state: {
      ...target.state,
      sequenceNumber: target.state.sequenceNumber + 1,
      items: target.state.items.map((item) => ({ ...item })),
    },
  };
  const next = [copy, ...current];
  persistDrafts(next);
  return next.slice(0, MAX_SAVED_DRAFTS);
}
