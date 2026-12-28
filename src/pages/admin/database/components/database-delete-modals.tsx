import { Button, Modal } from '@/components';
import type { GeoMarketingPin, PrincipalRecord } from '@/types/blueprint';

export interface DatabaseDeleteModalsProps {
  pinDeleteTarget: GeoMarketingPin | null;
  setPinDeleteTarget: (pin: GeoMarketingPin | null) => void;
  isDeletingPin: boolean;
  onConfirmDeletePin: () => void;
  principalDeleteTarget: PrincipalRecord | null;
  setPrincipalDeleteTarget: (principal: PrincipalRecord | null) => void;
  isDeletingPrincipal: boolean;
  onConfirmDeletePrincipal: () => void;
}

export function DatabaseDeleteModals({
  pinDeleteTarget,
  setPinDeleteTarget,
  isDeletingPin,
  onConfirmDeletePin,
  principalDeleteTarget,
  setPrincipalDeleteTarget,
  isDeletingPrincipal,
  onConfirmDeletePrincipal,
}: DatabaseDeleteModalsProps) {
  return (
    <>
      <Modal
        open={Boolean(pinDeleteTarget)}
        onClose={() => setPinDeleteTarget(null)}
        title="Hapus Data?"
        description={
          pinDeleteTarget
            ? `Apakah Anda yakin ingin menghapus "${pinDeleteTarget.namaLokasi}" dari peta dan database?`
            : undefined
        }
        size="sm"
      >
        <Button
          type="button"
          variant="danger"
          className="w-full"
          isLoading={isDeletingPin}
          onClick={onConfirmDeletePin}
        >
          Ya, Hapus
        </Button>
      </Modal>

      <Modal
        open={Boolean(principalDeleteTarget)}
        onClose={() => setPrincipalDeleteTarget(null)}
        title="Hapus Data Mitra?"
        description={
          principalDeleteTarget
            ? `Anda akan menghapus "${principalDeleteTarget.namaPrincipal}" beserta daftar produk, harga, dan riwayat aktivitasnya.`
            : undefined
        }
        size="sm"
      >
        <Button
          type="button"
          variant="danger"
          className="w-full"
          isLoading={isDeletingPrincipal}
          onClick={onConfirmDeletePrincipal}
        >
          Ya, Hapus Permanen
        </Button>
      </Modal>
    </>
  );
}
