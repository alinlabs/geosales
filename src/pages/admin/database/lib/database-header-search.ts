import {
  MITRA_SPESIALISASI_OPTIONS,
  PRINCIPAL_STATUS_OPTIONS,
  PRINCIPAL_TIER_OPTIONS,
} from '@/services/principal-logic';
import type {
  KlienKategori,
  MitraSpesialisasi,
  PrincipalStatus,
  PrincipalTier,
} from '@/types/blueprint';
import type { DatabaseTabId } from './database-tabs';
import { KLIEN_KATEGORI_LIST } from './klien-kategori';

export function buildDatabaseHeaderSearchConfig(params: {
  activeTab: DatabaseTabId;
  mitraSearch: string;
  setMitraSearch: (v: string) => void;
  mitraSpesialisasiFilter: MitraSpesialisasi | 'semua';
  setMitraSpesialisasiFilter: (v: MitraSpesialisasi | 'semua') => void;
  mitraTierFilter: PrincipalTier | 'semua';
  setMitraTierFilter: (v: PrincipalTier | 'semua') => void;
  mitraStatusFilter: PrincipalStatus | 'semua';
  setMitraStatusFilter: (v: PrincipalStatus | 'semua') => void;
  klienSearch: string;
  setKlienSearch: (v: string) => void;
  klienKategoriFilter: 'semua' | KlienKategori;
  setKlienKategoriFilter: (v: 'semua' | KlienKategori) => void;
}) {
  const {
    activeTab,
    mitraSearch,
    setMitraSearch,
    mitraSpesialisasiFilter,
    setMitraSpesialisasiFilter,
    mitraTierFilter,
    setMitraTierFilter,
    mitraStatusFilter,
    setMitraStatusFilter,
    klienSearch,
    setKlienSearch,
    klienKategoriFilter,
    setKlienKategoriFilter,
  } = params;

  if (activeTab === 'mitra') {
    return {
      value: mitraSearch,
      onChange: setMitraSearch,
      placeholder: 'Cari nama mitra, spesialisasi, produk, kota, atau industri...',
      onReset: () => {
        setMitraSearch('');
        setMitraSpesialisasiFilter('semua');
        setMitraTierFilter('semua');
        setMitraStatusFilter('semua');
      },
      filters: [
        {
          id: 'mitra-spesialisasi',
          label: 'Filter Spesialisasi',
          value: mitraSpesialisasiFilter,
          defaultValue: 'semua',
          onChange: (val: string) =>
            setMitraSpesialisasiFilter(val as MitraSpesialisasi | 'semua'),
          options: [
            { value: 'semua', label: 'Semua Spesialisasi' },
            ...MITRA_SPESIALISASI_OPTIONS.map((s) => ({
              value: s.value,
              label: s.label,
            })),
          ],
        },
        {
          id: 'mitra-status',
          label: 'Filter Kategori Mitra',
          value: mitraStatusFilter,
          defaultValue: 'semua',
          onChange: (val: string) =>
            setMitraStatusFilter(val as PrincipalStatus | 'semua'),
          options: [
            { value: 'semua', label: 'Semua Kategori' },
            ...PRINCIPAL_STATUS_OPTIONS.map((s) => ({
              value: s.value,
              label: s.label,
            })),
          ],
        },
        {
          id: 'mitra-tier',
          label: 'Filter Tier Kemitraan',
          value: mitraTierFilter,
          defaultValue: 'semua',
          onChange: (val: string) =>
            setMitraTierFilter(val as PrincipalTier | 'semua'),
          options: [
            { value: 'semua', label: 'Semua Tier Kemitraan' },
            ...PRINCIPAL_TIER_OPTIONS.map((t) => ({
              value: t.value,
              label: t.label,
            })),
          ],
        },
      ],
    };
  }

  return {
    value: klienSearch,
    onChange: setKlienSearch,
    placeholder: 'Cari nama klien, kota, atau industri...',
    onReset: () => {
      setKlienSearch('');
      setKlienKategoriFilter('semua');
    },
    filters: [
      {
        id: 'klien-kategori',
        label: 'Filter Status Klien',
        value: klienKategoriFilter,
        defaultValue: 'semua',
        onChange: (val: string) =>
          setKlienKategoriFilter(val as 'semua' | KlienKategori),
        options: [
          { value: 'semua', label: 'Semua Klien' },
          ...KLIEN_KATEGORI_LIST.map((item) => ({
            value: item.value,
            label: item.label,
          })),
        ],
      },
    ],
  };
}
