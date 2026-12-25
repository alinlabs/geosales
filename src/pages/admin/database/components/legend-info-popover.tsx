import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, MapPin, X } from 'lucide-react';
import { FLOATING_POPUP_OPEN_EVENT } from '@/components/layout/sidebar-notification-bell';
import {
  PRINCIPAL_STATUS_OPTIONS,
  getPrincipalStatusMeta,
} from '@/services/principal-logic';
import type { DatabaseTabId } from '../lib/database-tabs';
import { KLIEN_KATEGORI_LIST } from '../lib/klien-kategori';

export interface LegendInfoPopoverProps {
  activeTab: DatabaseTabId;
  counts: {
    lead: number;
    prospek: number;
    qualified: number;
    klien: number;
    dormant: number;
    mitra: number;
    mitraLead: number;
    mitraAktif: number;
    mitraPrioritas: number;
  };
}

export function LegendInfoPopover({
  activeTab,
  counts,
}: LegendInfoPopoverProps) {
  const popupId = useId();
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const updateCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(320, window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    setCoords({
      top: Math.round(rect.bottom + 8),
      left: Math.round(left),
    });
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [activeTab]);

  useLayoutEffect(() => {
    if (!open) return;
    updateCoords();
  }, [open, updateCoords]);

  useEffect(() => {
    if (!open) return;

    window.dispatchEvent(
      new CustomEvent(FLOATING_POPUP_OPEN_EVENT, {
        detail: { sourceId: popupId },
      }),
    );

    function handleOtherPopup(event: Event) {
      const detail = (event as CustomEvent<{ sourceId?: string }>).detail;
      if (detail?.sourceId !== popupId) {
        setOpen(false);
      }
    }

    function handleOutsideClick(event: PointerEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (cardRef.current?.contains(target)) return;
      setOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    function handleScrollOrResize(event: Event) {
      const target = event.target as Node | null;
      if (target && cardRef.current?.contains(target)) return;
      setOpen(false);
    }

    document.addEventListener('pointerdown', handleOutsideClick, true);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener(FLOATING_POPUP_OPEN_EVENT, handleOtherPopup);
    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick, true);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener(FLOATING_POPUP_OPEN_EVENT, handleOtherPopup);
    };
  }, [open, popupId]);

  const title =
    activeTab === 'mitra' ? 'Klasifikasi Titik Mitra' : 'Klasifikasi Titik Klien';

  const cardPortal =
    open && coords && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={cardRef}
            role="dialog"
            aria-label={title}
            data-floating-popup="true"
            data-testid="database-legend-floating-card"
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              zIndex: 1100,
            }}
            className="w-80 max-w-[calc(100vw-24px)] rounded-lg border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] p-3.5 shadow-[var(--bayangan-elevated)]"
          >
            <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-[var(--warna-border)] pb-2">
              <span className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                {title}
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup informasi klasifikasi"
                className="inline-flex h-5 w-5 items-center justify-center rounded text-[var(--warna-teks-muted)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {activeTab === 'klien' ? (
              <ul className="space-y-2.5 text-xs">
                {KLIEN_KATEGORI_LIST.map((item) => (
                  <li key={item.value} className="flex items-start gap-2.5">
                    <MapPin
                      className={`mt-0.5 h-4 w-4 shrink-0 ${item.textClass}`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--warna-teks-utama)]">
                          {item.label}
                        </span>
                        <span
                          className={`tabular-nums font-semibold ${item.textClass}`}
                        >
                          {counts[item.value]}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--warna-teks-sekunder)]">
                        {item.deskripsi}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="space-y-2.5 text-xs">
                {PRINCIPAL_STATUS_OPTIONS.map((opt) => {
                  const meta = getPrincipalStatusMeta(opt.value);
                  const count =
                    opt.value === 'prioritas'
                      ? counts.mitraPrioritas
                      : opt.value === 'aktif'
                        ? counts.mitraAktif
                        : counts.mitraLead;
                  return (
                    <li key={opt.value} className="flex items-start gap-2.5">
                      <MapPin
                        className={`mt-0.5 h-4 w-4 shrink-0 ${meta.textClass}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--warna-teks-utama)]">
                            {meta.label}
                          </span>
                          <span
                            className={`tabular-nums font-semibold ${meta.textClass}`}
                          >
                            {count}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--warna-teks-sekunder)]">
                          {meta.deskripsi}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>,
          document.body,
        )
      : null;

  return (
    <div className="inline-flex items-center">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Informasi jenis ikon dan klasifikasi ${activeTab === 'mitra' ? 'mitra' : 'klien'}`}
        title="Info jenis ikon & klasifikasi"
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid="database-legend-info-trigger"
        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer ${
          open
            ? 'bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-aksen-emas)]'
            : 'text-[var(--warna-teks-muted)] hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)]'
        }`}
      >
        <HelpCircle className="h-4 w-4" aria-hidden="true" />
      </button>
      {cardPortal}
    </div>
  );
}
