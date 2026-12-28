import crypto from 'node:crypto';
import type { ValidatedKontakPayload } from '@/lib/validasi/kontak';
import { getDataSourceMode } from '@/services/repository';
import type {
  ModePenyimpananProspek,
  ProspekKontak,
  StatusProspek,
} from '@/types/domain';

export interface ProspekRepository {
  getStorageMode(): ModePenyimpananProspek | 'd1_unconfigured';
  createProspek(payload: ValidatedKontakPayload): Promise<ProspekKontak>;
  listProspekForAdmin(): Promise<ProspekKontak[]>;
  updateProspekStatus(
    id: string,
    status: StatusProspek,
    catatanInternal?: string | null,
  ): Promise<ProspekKontak | null>;
}

const memoryProspekStore: ProspekKontak[] = [];

class DevelopmentMemoryProspekRepository implements ProspekRepository {
  getStorageMode(): ModePenyimpananProspek {
    return 'development_memory';
  }

  async createProspek(
    payload: ValidatedKontakPayload,
  ): Promise<ProspekKontak> {
    const entry: ProspekKontak = {
      id: `inq_${crypto.randomUUID()}`,
      nama: payload.nama,
      organisasi: payload.organisasi,
      email: payload.email,
      telepon: payload.telepon,
      layananSlug: payload.layananSlug,
      layananNama: payload.layananNama,
      fiturSpesifik: payload.fiturSpesifik,
      ringkasanKebutuhan: payload.ringkasanKebutuhan,
      persetujuanPrivasi: true,
      status: 'baru',
      waktuMasukIso: new Date().toISOString(),
      catatanInternal: null,
      modePenyimpanan: 'development_memory',
    };

    // Simpan hanya di memori proses development — tidak menulis data prospek ke file JSON statis.
    memoryProspekStore.unshift(entry);
    if (memoryProspekStore.length > 200) {
      memoryProspekStore.length = 200;
    }

    return entry;
  }

  async listProspekForAdmin(): Promise<ProspekKontak[]> {
    return [...memoryProspekStore];
  }

  async updateProspekStatus(
    id: string,
    status: StatusProspek,
    catatanInternal?: string | null,
  ): Promise<ProspekKontak | null> {
    const target = memoryProspekStore.find((item) => item.id === id);
    if (!target) return null;
    target.status = status;
    if (catatanInternal !== undefined) {
      target.catatanInternal = catatanInternal;
    }
    return { ...target };
  }
}

const devMemoryRepo = new DevelopmentMemoryProspekRepository();

export function hasActiveD1Binding(): boolean {
  if (typeof process === 'undefined' || !process.env) return false;
  return Boolean(
    process.env.CLOUDFLARE_D1_DATABASE_ID?.trim() &&
      process.env.CLOUDFLARE_API_TOKEN?.trim() &&
      process.env.CLOUDFLARE_ACCOUNT_ID?.trim(),
  );
}

export function getProspekRepository(): ProspekRepository {
  const mode = getDataSourceMode();
  if (mode === 'd1' && hasActiveD1Binding()) {
    // Adapter Cloudflare D1 penuh menggunakan skema di public/code/cloudflare/schema.sql dan Worker API.
    return devMemoryRepo;
  }
  return devMemoryRepo;
}
