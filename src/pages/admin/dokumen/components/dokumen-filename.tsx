import { cn } from '@/lib/utilitas/cn';
import { splitFilenameExtension } from '@/lib/utilitas/dokumen-view';

export interface DokumenFilenameProps {
  name: string;
  className?: string;
}

/**
 * Menampilkan nama berkas dalam tepat 1 baris sambil menjaga ekstensi
 * (mis. `.pdf`, `.docx`, `.png`) tetap terlihat di ujung kanan saat terpotong.
 */
export function DokumenFilename({ name, className }: DokumenFilenameProps) {
  const { base, ext } = splitFilenameExtension(name);
  const fullName = (name ?? '').trim();

  return (
    <span
      title={fullName}
      className={cn('flex min-w-0 flex-1 items-baseline gap-0', className)}
    >
      <span className="min-w-0 shrink overflow-hidden text-ellipsis whitespace-nowrap">
        {ext ? base : fullName}
      </span>
      {ext && <span className="shrink-0 whitespace-nowrap">{ext}</span>}
    </span>
  );
}
