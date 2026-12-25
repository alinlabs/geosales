import { useState, type FormEvent } from 'react';
import { useLoaderData } from 'react-router';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Skeleton } from '@/components/feedback/skeleton';
import { useToast } from '@/components/feedback/toast';
import { PublicLayout } from '@/components/layout/public-layout';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Container } from '@/components/ui/container';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { SectionHeading } from '@/components/ui/section-heading';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { getRepository } from '@/services/repository';

export function meta() {
  return [
    { title: 'Design System — Internal Dev Bench (GMG)' },
    { name: 'robots', content: 'noindex, nofollow' },
  ];
}

export async function loader() {
  const repo = getRepository();
  const situs = await repo.getPengaturanSitus();
  return { situs };
}

export default function DesignSystemDevRoute() {
  const { situs } = useLoaderData<typeof loader>();
  const { pushToast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [nama, setNama] = useState('');
  const [layanan, setLayanan] = useState('');
  const [catatan, setCatatan] = useState('');
  const [setuju, setSetuju] = useState(false);
  const [errorNama, setErrorNama] = useState<string | undefined>();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!nama.trim()) {
      setErrorNama('Nama wajib diisi untuk verifikasi komponen form.');
      pushToast({
        status: 'error',
        title: 'Validasi form',
        description: 'Mohon isi field nama terlebih dahulu.',
      });
      return;
    }
    setErrorNama(undefined);
    pushToast({
      status: 'sukses',
      title: 'Simulasi form berhasil',
      description: `Input untuk "${nama}" tervalidasi di sisi klien.`,
    });
  }

  return (
    <PublicLayout situs={situs}>
      <section className="py-14">
        <Container>
          <SectionHeading
            as="h1"
            eyebrow="Internal Dev Bench · Noindex"
            title="Design System & Komponen Inti GMG"
            description="Halaman verifikasi internal Tahap 2 untuk menguji token warna light/dark, tipografi Inter, form controls, dialog, dan feedback states. Tidak ditautkan pada navigasi publik."
          />

          <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Button &amp; Interaksi Dialog</CardTitle>
                <CardDescription>
                  Uji varian tombol, loading state, toast notifikasi, dan modal
                  dialog aksesibel.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex flex-wrap gap-3">
                  <Button
                    variant="primary"
                    onClick={() =>
                      pushToast({
                        status: 'sukses',
                        title: 'Aksi berhasil',
                        description: 'Toast notifikasi aktif dan aksesibel.',
                      })
                    }
                  >
                    Primary &amp; Toast
                  </Button>
                  <Button variant="secondary">Secondary</Button>
                  <Button variant="outline">Outline</Button>
                  <Button variant="ghost">Ghost</Button>
                  <Button variant="primary" isLoading>
                    Memuat
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2 border-t border-[var(--warna-border)] pt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    data-testid="demo-toast-image"
                    onClick={() =>
                      pushToast({
                        status: 'sukses',
                        title: 'Bukti Keuangan Diunggah',
                        message: 'Gambar berhasil diunggah ke ImageKit.',
                        fileName: 'bukti-keuangan-operasional.webp',
                        imageUrl: '/gambar/logo/official-red.webp',
                      })
                    }
                  >
                    Toast Gambar
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    data-testid="demo-toast-pdf"
                    onClick={() =>
                      pushToast({
                        status: 'sukses',
                        title: 'Dokumen PDF Diunggah',
                        message: 'Berkas penawaran siap dipratinjau.',
                        fileName: 'penawaran-gmg-2026.pdf',
                        mimeType: 'application/pdf',
                      })
                    }
                  >
                    Toast PDF
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    data-testid="demo-toast-excel"
                    onClick={() =>
                      pushToast({
                        status: 'sukses',
                        title: 'CSV Mitra Diunduh',
                        message: 'Berhasil mengunduh 12 data mitra (CSV).',
                        fileName: 'database-mitra-gmg.csv',
                      })
                    }
                  >
                    Toast Excel
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    data-testid="demo-toast-delete"
                    onClick={() =>
                      pushToast({
                        status: 'sukses',
                        mediaKind: 'delete',
                        title: 'Berhasil Dihapus',
                        message: 'Data catatan telah dihapus permanen.',
                      })
                    }
                  >
                    Toast Hapus
                  </Button>
                </div>
                <div className="border-t border-[var(--warna-border)] pt-4">
                  <Button
                    variant="outline"
                    data-testid="open-demo-dialog"
                    onClick={() => setDialogOpen(true)}
                  >
                    Buka Contoh Dialog
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Form Controls &amp; Validasi</CardTitle>
                <CardDescription>
                  Uji Input, Select, Textarea, Checkbox, info tooltip, dan error state.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                  <Input
                    label="Nama Lengkap"
                    placeholder="Contoh: Budi Santoso"
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    error={errorNama}
                    hint="Digunakan hanya untuk pengujian komponen input."
                    required
                  />
                  <Select
                    label="Pilar Layanan"
                    placeholder="Pilih salah satu layanan"
                    value={layanan}
                    onChange={(e) => setLayanan(e.target.value)}
                    options={[
                      {
                        value: 'sales-marketing',
                        label: 'Sales & Marketing',
                      },
                      {
                        value: 'software-ai-automation',
                        label: 'Software & AI Automation',
                      },
                      {
                        value: 'oem-white-label-tkdn',
                        label: 'OEM, White Label & TKDN',
                      },
                    ]}
                  />
                  <Textarea
                    label="Catatan Kebutuhan"
                    placeholder="Ringkasan kebutuhan..."
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    rows={3}
                  />
                  <Checkbox
                    label="Saya memahami ini adalah simulasi pengujian komponen Tahap 2."
                    checked={setuju}
                    onChange={(e) => setSetuju(e.target.checked)}
                  />
                  <Button type="submit" variant="primary">
                    Uji Validasi Form
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Feedback States (Skeleton, Empty, Error)</CardTitle>
                <CardDescription>
                  Komponen status standar lintas modul publik dan admin.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-6 md:grid-cols-3">
                <div className="space-y-3 rounded-lg border border-[var(--warna-border)] p-4">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-6 w-3/4" />
                  <Skeleton className="h-16 w-full" />
                </div>
                <EmptyState
                  title="Belum ada data tersedia"
                  description="Contoh tampilan kosong saat portofolio atau berita belum diterbitkan."
                />
                <ErrorState
                  description="Contoh status error yang terhubung dengan tombol muat ulang."
                  onRetry={() =>
                    pushToast({
                      status: 'info',
                      title: 'Percobaan ulang',
                      description: 'Handler retry berhasil dipicu.',
                    })
                  }
                />
              </CardContent>
            </Card>
          </div>
        </Container>
      </section>

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="Contoh Dialog Aksesibel"
        description="Dialog ini mendukung focus trap, tombol Escape, dan pemulihan fokus saat ditutup."
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--warna-teks-sekunder)]">
            Tekan tombol Tab untuk menguji focus trap atau Escape untuk menutup.
          </p>
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setDialogOpen(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setDialogOpen(false);
                pushToast({
                  status: 'info',
                  title: 'Dialog dikonfirmasi',
                });
              }}
            >
              Konfirmasi
            </Button>
          </div>
        </div>
      </Dialog>
    </PublicLayout>
  );
}
