import { useMemo, useState } from 'react';
import { AdminLayout, type AdminLayoutUser } from '@/components/layout/admin-layout';
import type {
  DokumenPenawaranRecord,
  ProdukCatalogItem,
} from '@/types/blueprint';
import {
  createDefaultDocumentSettings,
  normalizeDocumentSettings,
  type DocumentGlobalSettings,
} from '../lib/document-settings';
import {
  createDefaultFormState,
  getDocumentTemplateById,
} from '../templates';
import { DokumenSettingsPage } from './dokumen-settings-page';

export interface DokumenStudioViewProps {
  user: AdminLayoutUser;
  mode: 'admin' | 'sales';
  initialSettings?: DocumentGlobalSettings;
  initialSettingsUpdatedByNama?: string | null;
  initialSettingsUpdatedAtIso?: string | null;
  initialDocuments?: DokumenPenawaranRecord[];
  initialProducts?: ProdukCatalogItem[];
}

export function DokumenStudioView({
  user,
  mode,
  initialSettings,
}: DokumenStudioViewProps) {
  const [settings, setSettings] = useState<DocumentGlobalSettings>(() =>
    normalizeDocumentSettings(initialSettings ?? createDefaultDocumentSettings()),
  );
  const activeTemplate = useMemo(
    () => getDocumentTemplateById('proposal_penawaran'),
    [],
  );
  const [docForm, setDocForm] = useState(() =>
    createDefaultFormState('proposal_penawaran', undefined, settings),
  );

  return (
    <AdminLayout
      user={user}
      title="Dokumen"
      subtitle="Pengaturan format kop surat, penomoran, dan template dokumen"
      breadcrumbs={[
        {
          label: mode === 'sales' ? 'Portal Sales' : 'Admin',
          href: mode === 'sales' ? '/sales' : '/admin',
        },
        { label: 'Dokumen' },
      ]}
      flushContent
    >
      <DokumenSettingsPage
        settings={settings}
        docForm={docForm}
        activeTemplate={activeTemplate}
        draftCount={0}
        onUpdateSettings={(patch) =>
          setSettings((prev) => normalizeDocumentSettings({ ...prev, ...patch }))
        }
        onUpdateKopDivisi={(divisi, patch) =>
          setSettings((prev) =>
            normalizeDocumentSettings({
              ...prev,
              kopByDivisi: {
                ...prev.kopByDivisi,
                [divisi]: { ...prev.kopByDivisi[divisi], ...patch },
              },
            }),
          )
        }
        onChangeDivisi={(divisi) => setDocForm((prev) => ({ ...prev, divisi }))}
        onToggleAutoNomor={(autoNomor) =>
          setDocForm((prev) => ({ ...prev, autoNomor }))
        }
        onChangeSequenceNumber={(sequenceNumber) =>
          setDocForm((prev) => ({ ...prev, sequenceNumber }))
        }
        onChangeTempat={(tempat) => setDocForm((prev) => ({ ...prev, tempat }))}
        onToggleHarga={(sertakanHarga) =>
          setDocForm((prev) => ({ ...prev, sertakanHarga }))
        }
        onTogglePpn={(sertakanPpn) =>
          setDocForm((prev) => ({ ...prev, sertakanPpn }))
        }
        onChangePenandatanganNama={(penandatanganNama) =>
          setDocForm((prev) => ({ ...prev, penandatanganNama }))
        }
        onChangePenandatanganJabatan={(penandatanganJabatan) =>
          setDocForm((prev) => ({ ...prev, penandatanganJabatan }))
        }
        onOpenDrafts={() => {}}
        onResetTemplate={() =>
          setDocForm(
            createDefaultFormState('proposal_penawaran', undefined, settings),
          )
        }
        onResetSettings={() => setSettings(createDefaultDocumentSettings())}
      />
    </AdminLayout>
  );
}
