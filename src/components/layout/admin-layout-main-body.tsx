import { type ReactNode } from 'react';

export interface AdminLayoutMainBodyProps {
  flushContent: boolean;
  activeBottomBar?: ReactNode;
  isUnderDevelopment: boolean;
  children: ReactNode;
}

export function AdminLayoutMainBody({
  flushContent,
  activeBottomBar,
  isUnderDevelopment,
  children,
}: AdminLayoutMainBodyProps) {
  return (
    <>
      <div
        className={
          flushContent
            ? 'relative flex min-h-0 flex-1 flex-col overflow-hidden'
            : 'gmg-layout-scroll relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden'
        }
      >
        <main
          className={
            flushContent
              ? 'flex h-full min-h-0 min-w-0 flex-1 flex-col p-0'
              : activeBottomBar
                ? 'flex min-h-full min-w-0 flex-col px-3.5 py-4 sm:px-6 sm:py-6'
                : 'flex min-h-full min-w-0 flex-col px-3.5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-6'
          }
        >
          <div
            className={
              flushContent
                ? 'flex h-full min-h-0 w-full flex-1 flex-col'
                : 'flex w-full flex-1 flex-col space-y-3.5 sm:space-y-6'
            }
          >
            {isUnderDevelopment ? (
              <div
                data-testid="admin-under-development"
                className="flex h-full min-h-[320px] w-full flex-1 items-center justify-center px-4 text-center"
              >
                <p className="text-sm font-medium text-[var(--warna-teks-sekunder)]">
                  Masih dalam tahap pengembangan
                </p>
              </div>
            ) : (
              children
            )}
          </div>
        </main>
      </div>

      {activeBottomBar && (
        <div
          data-testid="admin-bottom-action-bar"
          className="shrink-0 border-t border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-3.5 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-3.5 sm:pb-[max(0.875rem,env(safe-area-inset-bottom))]"
        >
          <div className="flex w-full items-center gap-2 sm:gap-3">
            {activeBottomBar}
          </div>
        </div>
      )}
    </>
  );
}
