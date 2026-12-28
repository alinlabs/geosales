import { Button, Modal } from '@/components';
import type {
  PrincipalHistoryEntry,
  PrincipalProductItem,
  PrincipalRecord,
} from '@/types/blueprint';

export interface MitraDeleteModalsProps {
  principal: PrincipalRecord;
  deletingProduct: PrincipalProductItem | null;
  onCloseDeleteProduct: () => void;
  onConfirmDeleteProduct: () => void;
  deletingPrincipalHistory: PrincipalHistoryEntry | null;
  onCloseDeleteHistory: () => void;
  onConfirmDeleteHistory: () => void;
  deleteModalOpen: boolean;
  onCloseDeleteMitra: () => void;
  deleting: boolean;
  onConfirmDeleteMitra: () => void;
}

export function MitraDeleteModals({
  principal,
  deletingProduct,
  onCloseDeleteProduct,
  onConfirmDeleteProduct,
  deletingPrincipalHistory,
  onCloseDeleteHistory,
  onConfirmDeleteHistory,
  deleteModalOpen,
  onCloseDeleteMitra,
  deleting,
  onConfirmDeleteMitra,
}: MitraDeleteModalsProps) {
  return (
    <>
      <Modal
        open={Boolean(deletingProduct)}
        onClose={onCloseDeleteProduct}
        title="Hapus Produk?"
        description={
          deletingProduct
            ? `Produk "${deletingProduct.namaProduk}" akan dihapus dari katalog aktif dan dicatat di history.`
            : undefined
        }
        size="sm"
      >
        <Button
          type="button"
          variant="danger"
          className="w-full"
          onClick={onConfirmDeleteProduct}
        >
          Ya, Hapus
        </Button>
      </Modal>

      <Modal
        open={Boolean(deletingPrincipalHistory)}
        onClose={onCloseDeleteHistory}
        title="Hapus History?"
        description="Riwayat aktivitas yang dihapus tidak dapat dikembalikan."
        size="sm"
      >
        <Button
          type="button"
          variant="danger"
          className="w-full"
          data-testid="btn-confirm-delete-mitra-history"
          onClick={onConfirmDeleteHistory}
        >
          Ya, Hapus
        </Button>
      </Modal>

      <Modal
        open={deleteModalOpen}
        onClose={onCloseDeleteMitra}
        title="Hapus Data Mitra?"
        description={`Anda akan menghapus "${principal.namaPrincipal}" beserta daftar produk dan riwayat terkaitnya.`}
        size="sm"
      >
        <Button
          type="button"
          variant="danger"
          className="w-full"
          isLoading={deleting}
          onClick={onConfirmDeleteMitra}
        >
          Ya, Hapus Permanen
        </Button>
      </Modal>
    </>
  );
}
