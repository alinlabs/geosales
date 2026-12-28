import {
  stripFileExtension,
  validateGdriveUploadFile,
} from '../lib/pending-upload-files';
import type { DokumenFilingKategori } from '@/types/blueprint';

export type UploadQueueStatus = 'idle' | 'uploading' | 'done' | 'error';

export interface UploadQueueItem {
  key: string;
  file: File;
  judul: string;
  kategoriRak: DokumenFilingKategori;
  status: UploadQueueStatus;
  error?: string;
}

export function createQueueKey(): string {
  return `q_${
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  }`;
}

export function filesToQueueItems(
  files: readonly File[],
  defaultRak: DokumenFilingKategori = 'Umum',
): UploadQueueItem[] {
  return files.map((file) => {
    const check = validateGdriveUploadFile(file);
    return {
      key: createQueueKey(),
      file,
      judul: stripFileExtension(file.name),
      kategoriRak: defaultRak,
      status: check.ok ? 'idle' : 'error',
      error: check.ok ? undefined : check.message,
    };
  });
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}


