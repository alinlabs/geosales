import { useEffect, useState, type FormEvent } from 'react';
import {
  cleanKlienPicInfo,
  cleanKontakSaluran,
  formatPicSummary,
  resolveKlienPicInfo,
} from '@/services/geomarketing-logic';
import {
  saveLocalGeoMarketingPin,
  saveLocalPrincipal,
} from '@/services/local-portal-db';
import {
  resolvePrincipalKontakInfo,
  updatePrincipalProfile,
} from '@/services/principal-logic';
import type { AdminUserPublic } from '@/lib/keamanan/admin-permissions';
import type {
  AlamatHirarki,
  GeoMarketingPin,
  PrincipalRecord,
  PrincipalStatus,
  PrincipalTier,
} from '@/types/blueprint';
import {
  EMPTY_ALAMAT_HIRARKI,
  formatAlamatSingkat,
  formatKotaProvinsiSummary,
  validateAlamatHirarki,
} from '../../lib/address-helpers';

import type { RichFeedbackPayload } from '@/components';

interface UseMitraDetailProfileArgs {
  user: AdminUserPublic;
  principal: PrincipalRecord | null;
  geoMitraPin: GeoMarketingPin | null;
  rawLocalGeoPin: GeoMarketingPin | null;
  canWritePrincipal: boolean;
  canWriteCrm: boolean;
  setPrincipals: React.Dispatch<React.SetStateAction<PrincipalRecord[]>>;
  setSavedGeoPins: React.Dispatch<React.SetStateAction<GeoMarketingPin[]>>;
  pushFeedback: (feedback: RichFeedbackPayload) => void;
}

export function useMitraDetailProfile({
  user,
  principal,
  geoMitraPin,
  rawLocalGeoPin,
  canWritePrincipal,
  canWriteCrm,
  setPrincipals,
  setSavedGeoPins,
  pushFeedback,
}: UseMitraDetailProfileArgs) {
  // Principal profile edit state
  const [editingProfile, setEditingProfile] = useState(false);
  const [pNama, setPNama] = useState('');
  const [pKategori, setPKategori] = useState('');
  const [pTier, setPTier] = useState<PrincipalTier>('supplier_langsung');
  const [pStatus, setPStatus] = useState<PrincipalStatus>('lead');
  const [pAlamatLengkap, setPAlamatLengkap] = useState<AlamatHirarki>({
    ...EMPTY_ALAMAT_HIRARKI,
  });
  const [pWeb, setPWeb] = useState('');
  const [pTelpon, setPTelpon] = useState('');
  const [pWaPerusahaan, setPWaPerusahaan] = useState('');
  const [pEmailPerusahaan, setPEmailPerusahaan] = useState('');
  const [pPicNama, setPPicNama] = useState('');
  const [pPicJabatan, setPPicJabatan] = useState('');
  const [pPicWhatsapp, setPPicWhatsapp] = useState('');
  const [pPicEmail, setPPicEmail] = useState('');
  const [pDeskripsi, setPDeskripsi] = useState('');
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [editingDeskripsi, setEditingDeskripsi] = useState(false);
  const [savingDeskripsi, setSavingDeskripsi] = useState(false);

  // Regional geo mitra edit state
  const [editingGeo, setEditingGeo] = useState(false);
  const [geoNama, setGeoNama] = useState('');
  const [geoIndustri, setGeoIndustri] = useState('');
  const [geoWeb, setGeoWeb] = useState('');
  const [geoTelpon, setGeoTelpon] = useState('');
  const [geoWaPerusahaan, setGeoWaPerusahaan] = useState('');
  const [geoEmailPerusahaan, setGeoEmailPerusahaan] = useState('');
  const [geoPicNama, setGeoPicNama] = useState('');
  const [geoPicJabatan, setGeoPicJabatan] = useState('');
  const [geoPicWhatsapp, setGeoPicWhatsapp] = useState('');
  const [geoPicEmail, setGeoPicEmail] = useState('');
  const [geoAlamatLengkap, setGeoAlamatLengkap] = useState<AlamatHirarki>({
    ...EMPTY_ALAMAT_HIRARKI,
  });
  const [geoDeskripsi, setGeoDeskripsi] = useState('');
  const [geoError, setGeoError] = useState<string | null>(null);
  const [savingGeo, setSavingGeo] = useState(false);
  const [editingGeoDeskripsi, setEditingGeoDeskripsi] = useState(false);
  const [savingGeoDeskripsi, setSavingGeoDeskripsi] = useState(false);

  useEffect(() => {
    if (!principal) return;
    const kontak = resolvePrincipalKontakInfo(principal);
    setPNama(principal.namaPrincipal);
    setPKategori(principal.kategoriUtama);
    setPTier(principal.tierKemitraan);
    setPStatus(principal.statusKerjasama);
    setPAlamatLengkap(
      principal.alamatLengkap
        ? { ...EMPTY_ALAMAT_HIRARKI, ...principal.alamatLengkap }
        : { ...EMPTY_ALAMAT_HIRARKI, kotaKab: principal.kotaNegara },
    );
    setPWeb(kontak.kontakPerusahaan.website);
    setPTelpon(kontak.kontakPerusahaan.telepon);
    setPWaPerusahaan(kontak.kontakPerusahaan.whatsapp);
    setPEmailPerusahaan(kontak.kontakPerusahaan.email);
    setPPicNama(kontak.pic.nama);
    setPPicJabatan(kontak.pic.jabatan);
    setPPicWhatsapp(kontak.pic.whatsapp);
    setPPicEmail(kontak.pic.email);
    setPDeskripsi(principal.catatanUmum);
    setProfileError(null);
  }, [principal]);

  useEffect(() => {
    if (!geoMitraPin) return;
    const initialPic = resolveKlienPicInfo(
      geoMitraPin.pic,
      geoMitraPin.kontakPic,
    );
    setGeoNama(geoMitraPin.namaLokasi);
    setGeoIndustri(geoMitraPin.industri);
    setGeoWeb(geoMitraPin.kontakPerusahaan?.website ?? '');
    setGeoTelpon(geoMitraPin.kontakPerusahaan?.telepon ?? '');
    setGeoWaPerusahaan(geoMitraPin.kontakPerusahaan?.whatsapp ?? '');
    setGeoEmailPerusahaan(geoMitraPin.kontakPerusahaan?.email ?? '');
    setGeoPicNama(initialPic.nama);
    setGeoPicJabatan(initialPic.jabatan);
    setGeoPicWhatsapp(initialPic.whatsapp);
    setGeoPicEmail(initialPic.email);
    setGeoAlamatLengkap(
      geoMitraPin.alamatLengkap
        ? { ...EMPTY_ALAMAT_HIRARKI, ...geoMitraPin.alamatLengkap }
        : {
            ...EMPTY_ALAMAT_HIRARKI,
            kotaKab: geoMitraPin.kotaProvinsi,
            detailJalan: geoMitraPin.alamatSingkat,
          },
    );
    setGeoDeskripsi(geoMitraPin.catatanLapangan);
    setGeoError(null);
  }, [geoMitraPin]);

  async function saveUpdatedPrincipal(
    updated: PrincipalRecord,
    message: string,
  ) {
    await saveLocalPrincipal(updated);
    setPrincipals((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
    pushFeedback({ ok: true, mediaKind: 'update', message });
  }

  async function handleSaveProfile(event: FormEvent) {
    event.preventDefault();
    if (!principal || !canWritePrincipal || savingProfile) return;
    const alamatCheck = validateAlamatHirarki(pAlamatLengkap);
    if (!alamatCheck.ok) {
      setProfileError(alamatCheck.message);
      return;
    }
    const result = updatePrincipalProfile(principal, {
      namaPrincipal: pNama,
      kategoriUtama: pKategori,
      tierKemitraan: pTier,
      statusKerjasama: pStatus,
      kotaNegara: formatKotaProvinsiSummary(
        alamatCheck.value,
        principal.kotaNegara,
      ),
      alamatLengkap: alamatCheck.value,
      website: pWeb,
      namaPic: pPicNama,
      jabatanPic: pPicJabatan,
      kontakPerusahaan: {
        website: pWeb,
        telepon: pTelpon,
        whatsapp: pWaPerusahaan,
        email: pEmailPerusahaan,
      },
      pic: {
        nama: pPicNama,
        jabatan: pPicJabatan,
        whatsapp: pPicWhatsapp,
        email: pPicEmail,
      },
      catatanUmum: principal.catatanUmum,
      updatedByNama: user.nama,
    });
    if (!result.ok) {
      setProfileError(result.message);
      return;
    }
    setSavingProfile(true);
    setProfileError(null);
    await saveUpdatedPrincipal(
      result.record,
      `Informasi mitra "${result.record.namaPrincipal}" berhasil diperbarui.`,
    );
    setSavingProfile(false);
    setEditingProfile(false);
  }

  async function handleSaveDeskripsi(event: FormEvent) {
    event.preventDefault();
    if (!principal || !canWritePrincipal || savingDeskripsi) return;
    setSavingDeskripsi(true);
    const updated: PrincipalRecord = {
      ...principal,
      catatanUmum: pDeskripsi.trim(),
      updatedAtIso: new Date().toISOString(),
    };
    await saveUpdatedPrincipal(
      updated,
      `Deskripsi perusahaan "${updated.namaPrincipal}" berhasil diperbarui.`,
    );
    setSavingDeskripsi(false);
    setEditingDeskripsi(false);
  }

  async function handleSaveGeoMitraProfile(event: FormEvent) {
    event.preventDefault();
    if (!rawLocalGeoPin || !canWriteCrm || savingGeo) return;
    const alamatCheck = validateAlamatHirarki(geoAlamatLengkap);
    if (!alamatCheck.ok) {
      setGeoError(alamatCheck.message);
      return;
    }
    const cleanedKontak = cleanKontakSaluran({
      website: geoWeb,
      telepon: geoTelpon,
      whatsapp: geoWaPerusahaan,
      email: geoEmailPerusahaan,
    });
    const cleanedPic = cleanKlienPicInfo({
      nama: geoPicNama,
      jabatan: geoPicJabatan,
      whatsapp: geoPicWhatsapp,
      email: geoPicEmail,
    });
    setSavingGeo(true);
    setGeoError(null);
    const updated: GeoMarketingPin = {
      ...rawLocalGeoPin,
      namaLokasi: geoNama.trim() || rawLocalGeoPin.namaLokasi,
      industri: geoIndustri.trim() || rawLocalGeoPin.industri,
      kotaProvinsi: formatKotaProvinsiSummary(
        alamatCheck.value,
        rawLocalGeoPin.kotaProvinsi,
      ),
      alamatSingkat: formatAlamatSingkat(alamatCheck.value),
      alamatLengkap: alamatCheck.value,
      kontakPerusahaan: cleanedKontak,
      pic: cleanedPic,
      kontakPic: formatPicSummary(cleanedPic, ''),
      updatedAtIso: new Date().toISOString(),
    };
    await saveLocalGeoMarketingPin(updated);
    setSavedGeoPins((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
    setSavingGeo(false);
    setEditingGeo(false);
    pushFeedback({
      ok: true,
      mediaKind: 'update',
      message: `Informasi mitra "${updated.namaLokasi}" berhasil diperbarui.`,
    });
  }

  async function handleSaveGeoDeskripsi(event: FormEvent) {
    event.preventDefault();
    if (!rawLocalGeoPin || !canWriteCrm || savingGeoDeskripsi) return;
    setSavingGeoDeskripsi(true);
    const updated: GeoMarketingPin = {
      ...rawLocalGeoPin,
      catatanLapangan: geoDeskripsi.trim(),
      updatedAtIso: new Date().toISOString(),
    };
    await saveLocalGeoMarketingPin(updated);
    setSavedGeoPins((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
    setSavingGeoDeskripsi(false);
    setEditingGeoDeskripsi(false);
    pushFeedback({
      ok: true,
      mediaKind: 'update',
      message: `Deskripsi perusahaan "${updated.namaLokasi}" berhasil diperbarui.`,
    });
  }

  return {
    editingProfile,
    setEditingProfile,
    pNama,
    setPNama,
    pKategori,
    setPKategori,
    pTier,
    setPTier,
    pStatus,
    setPStatus,
    pAlamatLengkap,
    setPAlamatLengkap,
    pWeb,
    setPWeb,
    pTelpon,
    setPTelpon,
    pWaPerusahaan,
    setPWaPerusahaan,
    pEmailPerusahaan,
    setPEmailPerusahaan,
    pPicNama,
    setPPicNama,
    pPicJabatan,
    setPPicJabatan,
    pPicWhatsapp,
    setPPicWhatsapp,
    pPicEmail,
    setPPicEmail,
    pDeskripsi,
    setPDeskripsi,
    profileError,
    savingProfile,
    editingDeskripsi,
    setEditingDeskripsi,
    savingDeskripsi,
    editingGeo,
    setEditingGeo,
    geoNama,
    setGeoNama,
    geoIndustri,
    setGeoIndustri,
    geoWeb,
    setGeoWeb,
    geoTelpon,
    setGeoTelpon,
    geoWaPerusahaan,
    setGeoWaPerusahaan,
    geoEmailPerusahaan,
    setGeoEmailPerusahaan,
    geoPicNama,
    setGeoPicNama,
    geoPicJabatan,
    setGeoPicJabatan,
    geoPicWhatsapp,
    setGeoPicWhatsapp,
    geoPicEmail,
    setGeoPicEmail,
    geoAlamatLengkap,
    setGeoAlamatLengkap,
    geoDeskripsi,
    setGeoDeskripsi,
    geoError,
    savingGeo,
    editingGeoDeskripsi,
    setEditingGeoDeskripsi,
    savingGeoDeskripsi,
    saveUpdatedPrincipal,
    handleSaveProfile,
    handleSaveDeskripsi,
    handleSaveGeoMitraProfile,
    handleSaveGeoDeskripsi,
  };
}
