import { DataIoMenu } from '@/components/shared/data-io-menu';

export interface HeaderIoButtonProps {
  mode: 'upload' | 'download';
  entityLabel: 'Klien' | 'Mitra';
  onSelectCsv: () => void;
  onSelectCsvSemicolon?: () => void;
  onSelectXlsx?: () => void;
  onSelectCombinedXlsx?: () => void;
  onSelectTemplateXlsx?: () => void;
  onSelectJson: () => void;
  onSelectPdf?: () => void;
  testId?: string;
}

export function HeaderIoMenu({
  mode,
  entityLabel,
  onSelectCsv,
  onSelectCsvSemicolon,
  onSelectXlsx,
  onSelectCombinedXlsx,
  onSelectTemplateXlsx,
  onSelectJson,
  onSelectPdf,
  testId,
}: HeaderIoButtonProps) {
  return (
    <DataIoMenu
      mode={mode === 'upload' ? 'import' : 'export'}
      kind="data"
      tone="onRed"
      label={mode === 'upload' ? `Impor ${entityLabel}` : `Ekspor ${entityLabel}`}
      testId={testId}
      onSelectExcel={onSelectXlsx}
      onSelectJson={onSelectJson}
      onSelectPdf={onSelectPdf}
      onSelectCsv={onSelectCsv}
      onSelectCsvSemicolon={onSelectCsvSemicolon}
      onSelectCombinedXlsx={onSelectCombinedXlsx}
      onSelectTemplateXlsx={onSelectTemplateXlsx}
    />
  );
}
