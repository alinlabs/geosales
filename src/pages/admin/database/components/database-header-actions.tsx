import type { RefObject } from 'react';
import { Link } from 'react-router';
import { Plus } from 'lucide-react';
import type {
  PelangganRecord,
  PrincipalRecord,
} from '@/types/blueprint';
import type { UnifiedMapPin } from '@/services/geomarketing-logic';
import type { RichFeedbackPayload } from '@/components';
import { HeaderIoMenu } from './header-io-menus';
import {
  downloadDatabaseCombinedXlsx,
  downloadDatabaseCsv,
  downloadDatabaseJson,
  downloadDatabasePdf,
  downloadDatabaseTemplateXlsx,
  downloadDatabaseXlsx,
} from '../lib/database-io-handlers';
import type { DatabaseTabId } from '../lib/database-tabs';

export interface DatabaseHeaderActionsProps {
  activeTab: DatabaseTabId;
  entityLabel: 'Klien' | 'Mitra';
  addHref: string;
  canUploadActive: boolean;
  xlsxInputRef: RefObject<HTMLInputElement | null>;
  csvInputRef: RefObject<HTMLInputElement | null>;
  jsonInputRef: RefObject<HTMLInputElement | null>;
  filteredPrincipals: PrincipalRecord[];
  filteredKlienPins: UnifiedMapPin[];
  allKlienPins: UnifiedMapPin[];
  principalRecords: PrincipalRecord[];
  pelangganRecords: PelangganRecord[];
  pushFeedback: (feedback: RichFeedbackPayload) => void;
}

export function DatabaseHeaderActions({
  activeTab,
  entityLabel,
  addHref,
  canUploadActive,
  xlsxInputRef,
  csvInputRef,
  jsonInputRef,
  filteredPrincipals,
  filteredKlienPins,
  allKlienPins,
  principalRecords,
  pelangganRecords,
  pushFeedback,
}: DatabaseHeaderActionsProps) {
  return (
    <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
      {canUploadActive && (
        <HeaderIoMenu
          mode="upload"
          entityLabel={entityLabel}
          testId="header-upload-menu"
          onSelectXlsx={() => xlsxInputRef.current?.click()}
          onSelectCsv={() => csvInputRef.current?.click()}
          onSelectJson={() => jsonInputRef.current?.click()}
        />
      )}

      <HeaderIoMenu
        mode="download"
        entityLabel={entityLabel}
        testId="header-download-menu"
        onSelectXlsx={() =>
          void downloadDatabaseXlsx({
            activeTab,
            filteredPrincipals,
            filteredKlienPins,
            pelangganRecords,
            pushFeedback,
          })
        }
        onSelectCombinedXlsx={() =>
          void downloadDatabaseCombinedXlsx({
            allKlienPins,
            principalRecords,
            pelangganRecords,
            pushFeedback,
          })
        }
        onSelectTemplateXlsx={() =>
          void downloadDatabaseTemplateXlsx({ activeTab, pushFeedback })
        }
        onSelectCsv={() =>
          downloadDatabaseCsv({
            activeTab,
            delimiter: ',',
            filteredPrincipals,
            filteredKlienPins,
            pushFeedback,
          })
        }
        onSelectCsvSemicolon={() =>
          downloadDatabaseCsv({
            activeTab,
            delimiter: ';',
            filteredPrincipals,
            filteredKlienPins,
            pushFeedback,
          })
        }
        onSelectJson={() =>
          downloadDatabaseJson({
            activeTab,
            filteredPrincipals,
            filteredKlienPins,
            pelangganRecords,
            pushFeedback,
          })
        }
        onSelectPdf={() =>
          void downloadDatabasePdf({
            activeTab,
            filteredPrincipals,
            filteredKlienPins,
            pushFeedback,
          })
        }
      />

      {canUploadActive && (
        <Link
          to={addHref}
          aria-label={`Tambah ${entityLabel}`}
          title={`Tambah ${entityLabel}`}
          data-testid={
            activeTab === 'mitra' ? 'btn-tambah-mitra' : 'btn-tambah-klien'
          }
          className="ml-0.5 inline-flex h-9 w-9 min-h-9 min-w-9 shrink-0 items-center justify-center rounded-md border border-[var(--warna-aksen-emas-bg)] bg-[var(--warna-aksen-emas-bg)] p-0 text-[var(--warna-aksen-emas-teks-atas)] transition-colors hover:border-[var(--warna-aksen-emas-hover)] hover:bg-[var(--warna-aksen-emas-hover)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}
