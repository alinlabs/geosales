import { type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Filter, X } from 'lucide-react';
import { Select } from '@/components/ui/select';
import type { AdminHeaderSearchConfig } from './admin-layout';

export interface AdminLayoutSearchBarProps {
  activeHeaderSearch: AdminHeaderSearchConfig;
  searchInputRef: RefObject<HTMLInputElement | null>;
  filterContainerRef: RefObject<HTMLDivElement | null>;
  filterToggleRef: RefObject<HTMLButtonElement | null>;
  filterPanelRef: RefObject<HTMLDivElement | null>;
  filterOpen: boolean;
  setFilterOpen: (val: boolean | ((prev: boolean) => boolean)) => void;
  setSearchOpen: (val: boolean) => void;
  filterCoords: { top: number; right: number } | null;
  hasFiltersConfig: boolean;
  hasActiveFilterValue: boolean;
  hasActiveSearchOrFilter: boolean;
  onReset: () => void;
}

export function AdminLayoutSearchBar({
  activeHeaderSearch,
  searchInputRef,
  filterContainerRef,
  filterToggleRef,
  filterPanelRef,
  filterOpen,
  setFilterOpen,
  setSearchOpen,
  filterCoords,
  hasFiltersConfig,
  hasActiveFilterValue,
  hasActiveSearchOrFilter,
  onReset,
}: AdminLayoutSearchBarProps) {
  return (
    <div
      data-testid="admin-header-search-bar"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (filterOpen) {
            setFilterOpen(false);
          } else {
            setSearchOpen(false);
          }
        }
      }}
      className="flex h-14 w-full items-center gap-2 px-3 sm:h-16 sm:gap-2.5 sm:px-6"
    >
      <button
        type="button"
        onClick={() => {
          setFilterOpen(false);
          setSearchOpen(false);
        }}
        aria-label="Tutup pencarian"
        title="Tutup pencarian"
        data-testid="admin-header-search-close"
        className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md p-0 text-white/90 transition-colors hover:bg-white/15 hover:text-white active:bg-white/20"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>

      <input
        ref={searchInputRef}
        type="search"
        enterKeyHint="search"
        value={activeHeaderSearch.value}
        onChange={(e) => activeHeaderSearch.onChange(e.target.value)}
        placeholder={activeHeaderSearch.placeholder ?? 'Cari data...'}
        aria-label={activeHeaderSearch.ariaLabel ?? activeHeaderSearch.placeholder ?? 'Cari data'}
        data-testid="admin-header-search-input"
        className="h-full min-w-0 flex-1 border-0 bg-transparent px-1 text-base text-white placeholder:text-white/70 outline-none focus:border-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
      />

      {hasFiltersConfig && (
        <div ref={filterContainerRef} className="relative shrink-0">
          <button
            ref={filterToggleRef}
            type="button"
            onClick={() => setFilterOpen((prev) => !prev)}
            aria-label="Buka opsi filter"
            aria-expanded={filterOpen}
            title="Filter"
            data-testid="admin-header-filter-toggle"
            className={`relative inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-white/45 p-0 transition-colors ${
              filterOpen || hasActiveFilterValue
                ? 'bg-white/20 text-white'
                : 'text-white/85 hover:bg-white/15 hover:text-white'
            }`}
          >
            <Filter className="h-4 w-4" aria-hidden="true" />
            {hasActiveFilterValue && (
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-white"
              />
            )}
          </button>

          {filterOpen &&
            filterCoords &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                ref={filterPanelRef}
                data-testid="admin-header-filter-panel"
                data-floating-popup="true"
                role="dialog"
                aria-label="Opsi filter"
                style={{
                  position: 'fixed',
                  top: `${filterCoords.top}px`,
                  right: `${filterCoords.right}px`,
                  zIndex: 1100,
                }}
                className="w-72 max-w-[calc(100vw-16px)] rounded-lg border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] p-4 text-[var(--warna-teks-utama)] shadow-[var(--bayangan-elevated)] sm:w-80 space-y-3"
              >
                <div className="flex items-center justify-between border-b border-[var(--warna-border)] pb-2">
                  <span className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                    Filter Data
                  </span>
                  {hasActiveSearchOrFilter && (
                    <button
                      type="button"
                      onClick={onReset}
                      data-testid="admin-header-filter-reset"
                      className="text-xs font-medium text-[var(--warna-aksen-emas)] hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  {activeHeaderSearch.filters?.map((field) => (
                    <Select
                      key={field.id}
                      id={`hdr-filter-${field.id}`}
                      label={field.label}
                      size="sm"
                      value={field.value}
                      onChange={(e) => field.onChange(e.target.value)}
                      options={field.options}
                    />
                  ))}
                </div>
              </div>,
              document.body,
            )}
        </div>
      )}
    </div>
  );
}
