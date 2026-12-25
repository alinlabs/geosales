import type { ReactNode } from 'react';
import { RouteTransitionLoader } from '@/components/feedback/brand-lazy-loader';
import { Footer } from './footer';
import { Header } from './header';
import type { PengaturanSitus } from '@/types/domain';

export interface PublicLayoutProps {
  situs: PengaturanSitus;
  children: ReactNode;
}

export function PublicLayout({ situs, children }: PublicLayoutProps) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--warna-latar)] text-[var(--warna-teks-utama)]">
      <Header
        brandShort={situs.namaSingkat}
        brandName={situs.namaResmi}
        slogan={situs.slogan}
      />
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="gmg-layout-scroll flex-1 overflow-y-auto overflow-x-hidden">
          <div className="flex min-h-full flex-col">
            <main id="konten-utama" className="flex-1">
              {children}
            </main>
            <Footer situs={situs} />
          </div>
        </div>
        <RouteTransitionLoader scope="panel" />
      </div>
    </div>
  );
}
