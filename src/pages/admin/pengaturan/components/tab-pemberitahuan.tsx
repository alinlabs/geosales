import { useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  MoonStar,
  Send,
  ShieldAlert,
  Smartphone,
  Volume2,
} from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  useToast,
} from '@/components';
import {
  DEFAULT_NOTIFICATION_PREFS,
  NOTIFICATION_CHANNELS,
  isWithinDndWindow,
  readNotificationPrefs,
  saveNotificationPrefs,
  type LockscreenPreviewMode,
  type NotificationChannelId,
  type NotificationPreferences,
} from '@/lib/utilitas/portal-preferences';
import { cn } from '@/lib/utilitas/cn';
import { SettingsRow, SettingsSwitch } from './settings-switch';

type BrowserPermissionState = 'unsupported' | 'default' | 'granted' | 'denied';

function normalizePermissionValue(raw: unknown): BrowserPermissionState {
  if (raw === 'granted' || raw === 'denied' || raw === 'default') {
    return raw;
  }
  return 'default';
}

function readBrowserNotificationPermission(): BrowserPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return normalizePermissionValue(window.Notification.permission);
}

function requestBrowserNotificationPermission(): Promise<BrowserPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return Promise.resolve('unsupported');
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (value: unknown) => {
      if (settled) return;
      settled = true;
      resolve(normalizePermissionValue(value));
    };
    try {
      const maybePromise = window.Notification.requestPermission((result) => {
        finish(result);
      });
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(finish, (err) => {
          if (settled) return;
          settled = true;
          reject(err);
        });
      }
    } catch (err) {
      if (settled) return;
      settled = true;
      reject(err);
    }
  });
}

function getCurrentHHMM(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function TabPemberitahuan() {
  const { pushToast } = useToast();
  const [prefs, setPrefs] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFS,
  );
  const [permission, setPermission] = useState<BrowserPermissionState>('default');
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    setPrefs(readNotificationPrefs());
    const syncPermission = () => {
      const next = readBrowserNotificationPermission();
      setPermission(next);
    };
    syncPermission();

    let statusRef: PermissionStatus | null = null;
    let active = true;
    if (
      typeof navigator !== 'undefined' &&
      'permissions' in navigator &&
      typeof navigator.permissions?.query === 'function'
    ) {
      navigator.permissions
        .query({ name: 'notifications' as PermissionName })
        .then((status) => {
          if (!active) return;
          statusRef = status;
          syncPermission();
          status.addEventListener('change', syncPermission);
        })
        .catch(() => {
          // Sebagian browser tidak mendukung query 'notifications'
        });
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncPermission();
      }
    };
    window.addEventListener('focus', syncPermission);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      active = false;
      window.removeEventListener('focus', syncPermission);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (statusRef) {
        statusRef.removeEventListener('change', syncPermission);
      }
    };
  }, []);

  function updatePrefs(
    patch: Partial<Omit<NotificationPreferences, 'channels'>> & {
      channels?: NotificationPreferences['channels'];
    },
  ) {
    setPrefs((prev) => {
      const saved = saveNotificationPrefs({
        ...prev,
        ...patch,
        channels: patch.channels ?? prev.channels,
      });
      return saved;
    });
  }

  function updateChannel(
    channelId: NotificationChannelId,
    field: 'inAppToast' | 'osBanner',
    value: boolean,
  ) {
    setPrefs((prev) => {
      const nextChannels = {
        ...prev.channels,
        [channelId]: {
          ...prev.channels[channelId],
          [field]: value,
        },
      };
      return saveNotificationPrefs({ ...prev, channels: nextChannels });
    });
  }

  async function handleRequestPermission() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported');
      pushToast({
        status: 'error',
        title: 'Browser Tidak Mendukung',
        description: 'Perangkat atau browser ini belum mendukung Web Notifications API.',
      });
      return;
    }

    setRequesting(true);
    try {
      const result = await requestBrowserNotificationPermission();
      setPermission(result);
      if (result === 'granted') {
        updatePrefs({ osEnabled: true });
        pushToast({
          status: 'sukses',
          title: 'Izin Notifikasi Aktif',
          description: 'Banner notifikasi perangkat siap digunakan selama browser diizinkan.',
        });
      } else if (result === 'denied') {
        updatePrefs({ osEnabled: false });
        pushToast({
          status: 'error',
          title: 'Izin Notifikasi Ditolak',
          description:
            'Aktifkan kembali izin notifikasi melalui pengaturan situs pada browser atau pratinjau aplikasi Anda.',
        });
      } else if (result === 'default') {
        pushToast({
          status: 'info',
          title: 'Izin Belum Dipilih',
          description: 'Dialog izin ditutup sebelum Anda menyetujui notifikasi.',
        });
      }
    } catch {
      pushToast({
        status: 'error',
        title: 'Gagal Meminta Izin',
        description: 'Tidak dapat membuka dialog izin notifikasi perangkat.',
      });
    } finally {
      setRequesting(false);
    }
  }

  async function handleSendTestNotification() {
    pushToast({
      status: 'info',
      title: 'Pratinjau Notifikasi Floating',
      description: 'Ini contoh notifikasi mengambang di dalam portal GMG.',
      durationMs: prefs.toastDurationMs,
    });

    const livePermission = readBrowserNotificationPermission();
    setPermission(livePermission);
    if (livePermission !== 'granted' || typeof window === 'undefined' || !('Notification' in window)) {
      return;
    }

    const title =
      prefs.lockscreenPreview === 'tersembunyi'
        ? 'PT GMG — Notifikasi Baru'
        : 'PT GMG · Uji Notifikasi';
    const body =
      prefs.lockscreenPreview === 'tanpa_isi'
        ? '1 pembaruan baru tersedia di portal.'
        : prefs.lockscreenPreview === 'tersembunyi'
          ? 'Ketuk untuk membuka portal internal.'
          : 'Banner notifikasi layar kunci & perangkat aktif dengan baik.';

    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, {
            body,
            icon: '/gambar/logo/official-red.webp',
            tag: 'gmg-test-notification',
            silent: !prefs.soundEnabled,
          });
          return;
        }
      }
      new window.Notification(title, {
        body,
        icon: '/gambar/logo/official-red.webp',
        tag: 'gmg-test-notification',
        silent: !prefs.soundEnabled,
      });
    } catch {
      pushToast({
        status: 'error',
        title: 'Banner OS Gagal Ditampilkan',
        description: 'Beberapa browser ponsel mewajibkan HTTPS aktif & Service Worker.',
      });
    }
  }

  const dndActiveNow = isWithinDndWindow(
    getCurrentHHMM(),
    prefs.dndEnabled,
    prefs.dndStart,
    prefs.dndEnd,
  );

  return (
    <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
      {/* Status Izin Notifikasi Layar Kunci / Banner OS */}
      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span>Notifikasi Layar Kunci &amp; Banner Perangkat</span>
          </CardTitle>
          <CardDescription>
            Kelola izin banner notifikasi ala WhatsApp pada ponsel/desktop melalui Web Notifications API.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3.5">
            <div className="flex items-center gap-2.5">
              <BellRing className="h-4 w-4 shrink-0 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                  Status Izin Browser
                </p>
                <p className="text-[11px] text-[var(--warna-teks-muted)]">
                  {permission === 'granted'
                    ? 'Diizinkan untuk menampilkan banner OS & layar kunci'
                    : permission === 'denied'
                      ? 'Diblokir oleh pengaturan browser'
                      : permission === 'unsupported'
                        ? 'Tidak didukung oleh browser ini'
                        : 'Belum diminta izin pada perangkat ini'}
                </p>
              </div>
            </div>

            {permission === 'granted' ? (
              <Badge variant="success">Diizinkan</Badge>
            ) : permission === 'denied' ? (
              <Badge variant="danger">Diblokir</Badge>
            ) : permission === 'unsupported' ? (
              <Badge variant="warning">Tidak Didukung</Badge>
            ) : (
              <Badge variant="warning">Menunggu Izin</Badge>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {permission !== 'granted' && permission !== 'unsupported' && (
              <Button
                type="button"
                size="sm"
                onClick={handleRequestPermission}
                disabled={requesting}
                data-testid="settings-notif-request"
              >
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{requesting ? 'Meminta Izin...' : 'Aktifkan Izin Notifikasi'}</span>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSendTestNotification}
              data-testid="settings-notif-test"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kirim Notifikasi Uji</span>
            </Button>
          </div>

          <Alert variant="info">
            Banner layar kunci langsung berfungsi saat izin browser aktif dan situs dibuka melalui HTTPS. Untuk menerima pesan saat tab tertutup penuh di latar belakang, server Web Push (VAPID &amp; Service Worker) tetap diperlukan.
          </Alert>

          <div className="pt-1">
            <SettingsRow
              title="Aktifkan Banner Notifikasi OS"
              description="Tampilkan pemberitahuan sistem selain notifikasi floating di dalam aplikasi."
              control={
                <SettingsSwitch
                  checked={prefs.osEnabled && permission === 'granted'}
                  disabled={permission !== 'granted'}
                  onCheckedChange={(checked) => updatePrefs({ osEnabled: checked })}
                  ariaLabel="Aktifkan banner notifikasi OS"
                  testId="settings-notif-os-enabled"
                />
              }
            />
            <SettingsRow
              title="Suara Notifikasi"
              description="Putar bunyi sistem saat banner notifikasi masuk."
              control={
                <SettingsSwitch
                  checked={prefs.soundEnabled}
                  onCheckedChange={(checked) => updatePrefs({ soundEnabled: checked })}
                  ariaLabel="Aktifkan suara notifikasi"
                  testId="settings-notif-sound"
                />
              }
            />
            <SettingsRow
              title="Getaran Perangkat (Mobile)"
              description="Aktifkan pola getar singkat pada ponsel yang mendukung."
              control={
                <SettingsSwitch
                  checked={prefs.vibrationEnabled}
                  onCheckedChange={(checked) => updatePrefs({ vibrationEnabled: checked })}
                  ariaLabel="Aktifkan getaran perangkat"
                  testId="settings-notif-vibration"
                />
              }
            />
          </div>
        </CardContent>
      </Card>

      {/* Privasi Layar Kunci, Jam Senyap & Durasi Toast */}
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MoonStar className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span>Privasi Layar Kunci &amp; Jam Senyap</span>
          </CardTitle>
          <CardDescription>
            Atur visibilitas isi pesan di layar kunci dan jadwal hening otomatis.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">
              Mode Pratinjau Layar Kunci
            </p>
            <div className="grid grid-cols-1 gap-2">
              {(
                [
                  { id: 'penuh', label: 'Tampilkan Judul & Isi', desc: 'Rincian pesan langsung terbaca.' },
                  { id: 'tanpa_isi', label: 'Jumlah Saja', desc: 'Contoh: "1 pembaruan baru tersedia".' },
                  { id: 'tersembunyi', label: 'Sembunyikan Seluruh Isi', desc: 'Privasi maksimal untuk data keuangan.' },
                ] as ReadonlyArray<{ id: LockscreenPreviewMode; label: string; desc: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => updatePrefs({ lockscreenPreview: item.id })}
                  className={cn(
                    'flex cursor-pointer flex-col rounded-lg border px-3 py-2 text-left transition-colors',
                    prefs.lockscreenPreview === item.id
                      ? 'border-[var(--warna-aksen-emas)] bg-[var(--warna-aksen-emas-bg)]/10'
                      : 'border-[var(--warna-border)] bg-[var(--warna-latar)] hover:border-[var(--warna-aksen-emas)]/50',
                  )}
                >
                  <span className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                    {item.label}
                  </span>
                  <span className="text-[11px] text-[var(--warna-teks-muted)]">
                    {item.desc}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 border-t border-[var(--warna-border)] pt-3">
            <SettingsRow
              title="Jam Senyap (Do Not Disturb)"
              description={
                dndActiveNow
                  ? 'Saat ini sedang dalam jadwal senyap.'
                  : 'Menahan banner OS selama rentang waktu istirahat.'
              }
              control={
                <SettingsSwitch
                  checked={prefs.dndEnabled}
                  onCheckedChange={(checked) => updatePrefs({ dndEnabled: checked })}
                  ariaLabel="Aktifkan jam senyap"
                  testId="settings-notif-dnd"
                />
              }
            />

            {prefs.dndEnabled && (
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
                <label className="space-y-1">
                  <span className="block text-[11px] font-medium text-[var(--warna-teks-sekunder)]">
                    Mulai Senyap
                  </span>
                  <input
                    type="time"
                    value={prefs.dndStart}
                    onChange={(e) => updatePrefs({ dndStart: e.target.value })}
                    className="h-9 w-full rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-2.5 text-xs text-[var(--warna-teks-utama)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] font-medium text-[var(--warna-teks-sekunder)]">
                    Selesai Senyap
                  </span>
                  <input
                    type="time"
                    value={prefs.dndEnd}
                    onChange={(e) => updatePrefs({ dndEnd: e.target.value })}
                    className="h-9 w-full rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-2.5 text-xs text-[var(--warna-teks-utama)]"
                  />
                </label>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-[var(--warna-border)] pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium text-[var(--warna-teks-utama)]">
                <Volume2 className="h-3.5 w-3.5 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
                <span>Durasi Notifikasi Floating</span>
              </span>
              <span className="font-semibold text-[var(--warna-aksen-emas)] tabular-nums">
                {(prefs.toastDurationMs / 1000).toFixed(1)} dtk
              </span>
            </div>
            <input
              type="range"
              min={2000}
              max={10000}
              step={500}
              value={prefs.toastDurationMs}
              onChange={(e) => updatePrefs({ toastDurationMs: Number(e.target.value) })}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[var(--warna-permukaan-sekunder)] accent-[var(--warna-aksen-emas)]"
            />
          </div>
        </CardContent>
      </Card>

      {/* Matriks Kanal Pemberitahuan */}
      <Card className="lg:col-span-12">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span>Pilih Jenis Pemberitahuan Aktif</span>
          </CardTitle>
          <CardDescription>
            Atur secara terpisah notifikasi floating di dalam aplikasi dan banner layar kunci per modul kerja.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--warna-border)] text-[var(--warna-teks-muted)]">
                  <th className="py-2.5 pr-4 font-semibold">Jenis Pemberitahuan</th>
                  <th className="px-4 py-2.5 text-center font-semibold">Floating Portal</th>
                  <th className="py-2.5 pl-4 text-center font-semibold">Banner OS / Layar Kunci</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--warna-border)]">
                {NOTIFICATION_CHANNELS.map((ch) => {
                  const row = prefs.channels[ch.id];
                  return (
                    <tr key={ch.id}>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-[var(--warna-teks-utama)]">
                          {ch.label}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--warna-teks-muted)]">
                          {ch.description}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex justify-center">
                          <SettingsSwitch
                            size="sm"
                            checked={row.inAppToast}
                            onCheckedChange={(v) => updateChannel(ch.id, 'inAppToast', v)}
                            ariaLabel={`Aktifkan toast ${ch.label}`}
                            testId={`settings-ch-${ch.id}-toast`}
                          />
                        </div>
                      </td>
                      <td className="py-3 pl-4 text-center">
                        <div className="flex justify-center">
                          <SettingsSwitch
                            size="sm"
                            checked={row.osBanner}
                            disabled={permission !== 'granted' || !prefs.osEnabled}
                            onCheckedChange={(v) => updateChannel(ch.id, 'osBanner', v)}
                            ariaLabel={`Aktifkan banner OS ${ch.label}`}
                            testId={`settings-ch-${ch.id}-os`}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end border-t border-[var(--warna-border)] pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const reset = saveNotificationPrefs(DEFAULT_NOTIFICATION_PREFS);
                setPrefs(reset);
                pushToast({
                  status: 'info',
                  title: 'Pemberitahuan Direset',
                  description: 'Pengaturan kanal notifikasi dikembalikan ke standar awal.',
                });
              }}
            >
              Reset Pengaturan Notifikasi
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
