import { type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Alert, Button, Input, Modal, Select } from '@/components';
import { MIN_ADMIN_PASSWORD_LENGTH } from '@/lib/keamanan/admin-permissions';
import { type CustomSalesAreaItem } from '@/services/sales-team-logic';
import { SalesAreaSelector } from './sales-area-selector';

export interface SalesTeamModalsProps {
  createModalOpen: boolean;
  setCreateModalOpen: (v: boolean) => void;
  isBusy: boolean;
  handleSubmitCreateSales: (e: FormEvent) => void;
  createMitraId: string;
  setCreateMitraId: (v: string) => void;
  mitraOptions: Array<{ value: string; label: string }>;
  createNama: string;
  setCreateNama: (v: string) => void;
  createEmail: string;
  setCreateEmail: (v: string) => void;
  handleAutoUsername: (nama: string, email: string) => void;
  createUsername: string;
  setCreateUsername: (v: string) => void;
  setUsernameManual: (v: boolean) => void;
  showPassword: boolean;
  setShowPassword: (v: boolean | ((p: boolean) => boolean)) => void;
  createPassword: string;
  setCreatePassword: (v: string) => void;
  createGasUrl: string;
  setCreateGasUrl: (v: string) => void;
  createAreas: string[];
  setCreateAreas: (v: string[]) => void;
  customAreas: CustomSalesAreaItem[];
  handleAddCustomAreaItem: (label: string, region: string) => void;
  areaModalOpen: boolean;
  setAreaModalOpen: (v: boolean) => void;
  handleSaveMemberAreas: () => void;
  editingAreaUserId: string;
  handleSelectMemberInAreaModal: (id: string) => void;
  members: Array<{ id: string; nama: string; areas: string[] }>;
  editingAreas: string[];
  setEditingAreas: (v: string[]) => void;
}

export function SalesTeamModals(p: SalesTeamModalsProps) {
  const {
    createModalOpen, setCreateModalOpen, isBusy, handleSubmitCreateSales,
    createMitraId, setCreateMitraId, mitraOptions, createNama, setCreateNama,
    createEmail, setCreateEmail, handleAutoUsername, createUsername,
    setCreateUsername, setUsernameManual, showPassword, setShowPassword,
    createPassword, setCreatePassword, createGasUrl, setCreateGasUrl,
    createAreas, setCreateAreas, customAreas, handleAddCustomAreaItem,
    areaModalOpen, setAreaModalOpen, handleSaveMemberAreas, editingAreaUserId,
    handleSelectMemberInAreaModal, members, editingAreas, setEditingAreas,
  } = p;
  return (
    <>
      {/* Modal Tambah Sales */}
      <Modal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Tambah Akun Sales Baru"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setCreateModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="form-create-sales-member"
              variant="primary"
              size="sm"
              isLoading={isBusy}
              data-testid="submit-create-sales"
            >
              Simpan Akun Sales
            </Button>
          </div>
        }
      >
        <form
          id="form-create-sales-member"
          onSubmit={handleSubmitCreateSales}
          className="space-y-4"
        >
          <Alert variant="info">
            Akun baru akan diberikan peran <strong>Sales Lapangan</strong> dan diarahkan ke portal lapangan saat login.
          </Alert>
          <Select
            label="Mitra Perusahaan (Tenant)"
            name="mitraId"
            value={createMitraId}
            onChange={(e) => setCreateMitraId(e.target.value)}
            options={mitraOptions}
          />
          <Input
            label="Nama Lengkap Sales"
            name="nama"
            value={createNama}
            onChange={(e) => {
              const nextNama = e.target.value;
              setCreateNama(nextNama);
              handleAutoUsername(nextNama, createEmail);
            }}
            placeholder="Contoh: Raka Pratama"
            required
          />
          <Input
            label="Email Resmi"
            name="email"
            type="email"
            value={createEmail}
            onChange={(e) => {
              const nextEmail = e.target.value;
              setCreateEmail(nextEmail);
              handleAutoUsername(createNama, nextEmail);
            }}
            placeholder="raka@pt-gmg.com"
            required
          />
          <Input
            label="Username (Login)"
            name="username"
            value={createUsername}
            onChange={(e) => {
              setUsernameManual(true);
              setCreateUsername(e.target.value.toLowerCase());
            }}
            placeholder="sales.raka"
            required
            autoCapitalize="none"
            spellCheck={false}
          />
          <div className="relative">
            <Input
              label="Kata Sandi Awal"
              name="password"
              type={showPassword ? 'text' : 'password'}
              value={createPassword}
              onChange={(e) => setCreatePassword(e.target.value)}
              minLength={MIN_ADMIN_PASSWORD_LENGTH}
              required
              hint={`Minimal ${MIN_ADMIN_PASSWORD_LENGTH} karakter.`}
            />
            <button
              type="button"
              aria-label={
                showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'
              }
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-2.5 top-[34px] cursor-pointer text-[var(--warna-teks-muted)] hover:text-[var(--warna-teks-utama)]"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <Input
            label="URL Google Apps Script (Opsional)"
            name="gasUrl"
            type="url"
            value={createGasUrl}
            onChange={(e) => setCreateGasUrl(e.target.value)}
            placeholder="https://script.google.com/macros/s/.../exec"
          />
          <SalesAreaSelector
            label="Cakupan Wilayah Tugas Awal (Opsional)"
            selectedAreas={createAreas}
            onChange={setCreateAreas}
            customAreas={customAreas}
            onAddCustomArea={handleAddCustomAreaItem}
          />
        </form>
      </Modal>

      {/* Modal Kelola & Tambah Cakupan Area Sales */}
      <Modal
        open={areaModalOpen}
        onClose={() => setAreaModalOpen(false)}
        title="Kelola Cakupan Area & Wilayah Sales"
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setAreaModalOpen(false)}
            >
              Tutup
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleSaveMemberAreas}
              data-testid="submit-save-sales-area"
            >
              Simpan Cakupan Area
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Select
            label="Personel Sales"
            value={editingAreaUserId}
            onChange={(e) => handleSelectMemberInAreaModal(e.target.value)}
            options={members.map((m) => ({
              value: m.id,
              label: `${m.nama} (${m.areas.length} area)`,
            }))}
          />
          <SalesAreaSelector
            selectedAreas={editingAreas}
            onChange={setEditingAreas}
            customAreas={customAreas}
            onAddCustomArea={handleAddCustomAreaItem}
            helperText="Pilih wilayah tugas seluruh Indonesia atau tambahkan area kota/kabupaten baru. Area langsung muncul pada filter Direktori Sales Team."
          />
        </div>
      </Modal>
    </>
  );
}
