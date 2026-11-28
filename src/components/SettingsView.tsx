import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  Code2,
  Copy,
  Database,
  DownloadCloud,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  HardDrive,
  LogOut,
  Moon,
  Palette,
  RefreshCw,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
  UploadCloud,
} from 'lucide-react';
import { AppSettings, AppStateData } from '../types/kas';
import { DEFAULT_LOGO_URL, THEME_PRESETS } from '../data/initialData';
import { GOOGLE_APPS_SCRIPT_CODE } from '../utils/appsScriptTemplate';
import { MAX_PHOTO_FILE_BYTES, readFileAsDataUrl } from '../utils/idbStorage';
import {
  createUangKasSpreadsheet,
  pullAllFromGoogleSheets,
  pullViaAppsScript,
  pushAllToGoogleSheets,
  pushViaAppsScript,
} from '../services/sheetsSync';
import {
  deleteDriveFile,
  downloadDriveBackup,
  DriveFileItem,
  listDriveBackups,
  listDriveSpreadsheets,
  uploadBackupToDrive,
} from '../services/driveService';
import { pullAllFromFirebase, pushAllToFirebase } from '../services/firebaseDb';
import { ConfirmDialog } from './ConfirmDialog';

interface SettingsViewProps {
  state: AppStateData;
  googleUser: User | null;
  accessToken: string | null;
  isLoggingIn: boolean;
  firebaseSyncState: 'disconnected' | 'connecting' | 'synced' | 'error';
  firebaseLastSync?: string;
  onGoogleLogin: () => Promise<void>;
  onGoogleLogout: () => Promise<void>;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onReplaceSyncedData: (partial: Partial<AppStateData>) => void;
  onResetAllData: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  googleUser,
  accessToken,
  isLoggingIn,
  firebaseSyncState,
  firebaseLastSync,
  onGoogleLogin,
  onGoogleLogout,
  onUpdateSettings,
  onReplaceSyncedData,
  onResetAllData,
}) => {
  const { settings } = state;

  const [communityName, setCommunityName] = useState(settings.communityName);
  const [communityTagline, setCommunityTagline] = useState(settings.communityTagline);
  const [monthlyDueAmount, setMonthlyDueAmount] = useState(String(settings.monthlyDueAmount));
  const [googleSheetId, setGoogleSheetId] = useState(settings.googleSheetId);
  const [appsScriptUrl, setAppsScriptUrl] = useState(settings.appsScriptUrl);

  const [logoError, setLogoError] = useState('');
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  const [isSyncing, setIsSyncing] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [showScriptCode, setShowScriptCode] = useState(false);

  // Google Drive states
  const [driveSpreadsheets, setDriveSpreadsheets] = useState<DriveFileItem[] | null>(null);
  const [driveBackups, setDriveBackups] = useState<DriveFileItem[] | null>(null);
  const [driveLoading, setDriveLoading] = useState(false);
  const [selectedDriveBackup, setSelectedDriveBackup] = useState<DriveFileItem | null>(null);

  // Mandatory explicit user confirmation before mutating/overwriting cloud data
  const [confirmAction, setConfirmAction] = useState<
    | null
    | 'push_sheets'
    | 'pull_sheets'
    | 'push_appscript'
    | 'pull_appscript'
    | 'reset_local'
    | 'backup_drive'
    | 'restore_drive'
    | 'delete_drive'
    | 'push_firebase'
    | 'pull_firebase'
  >(null);

  const handleSaveIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      communityName: communityName.trim() || 'UANG KAS SRS',
      communityTagline: communityTagline.trim() || 'Siliwangi Riders Squad',
      monthlyDueAmount: Number(monthlyDueAmount.replace(/\D/g, '')) || 50000,
      googleSheetId: googleSheetId.trim(),
      appsScriptUrl: appsScriptUrl.trim(),
    });
    setStatusMessage({
      kind: 'success',
      text: 'Pengaturan identitas komunitas dan koneksi tersimpan.',
    });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError('');
    if (!file.type.startsWith('image/')) {
      setLogoError('Logo harus berupa file gambar (PNG, JPG, WEBP, SVG).');
      return;
    }
    if (file.size > MAX_PHOTO_FILE_BYTES) {
      setLogoError('Ukuran logo maksimal 10 MB.');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      onUpdateSettings({ logoUrl: dataUrl });
      setStatusMessage({ kind: 'success', text: 'Logo komunitas berhasil diperbarui.' });
    } catch {
      setLogoError('Gagal membaca file logo.');
    }
  };

  const handleCreateSpreadsheet = async () => {
    if (!accessToken) {
      setStatusMessage({
        kind: 'error',
        text: 'Silakan masuk dengan Google terlebih dahulu sebelum membuat Spreadsheet baru.',
      });
      return;
    }
    setIsSyncing(true);
    setStatusMessage(null);
    try {
      const created = await createUangKasSpreadsheet(accessToken, settings.communityName);
      setGoogleSheetId(created.spreadsheetId);
      onUpdateSettings({ googleSheetId: created.spreadsheetId });
      await pushAllToGoogleSheets(accessToken, created.spreadsheetId, {
        ...state,
        settings: { ...settings, googleSheetId: created.spreadsheetId },
      });
      onUpdateSettings({
        googleSheetId: created.spreadsheetId,
        lastSyncedAt: new Date().toLocaleString('id-ID'),
      });
      setStatusMessage({
        kind: 'success',
        text: `Spreadsheet baru berhasil dibuat & diisi! ID: ${created.spreadsheetId}`,
      });
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Gagal membuat Spreadsheet baru.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const executeConfirmedAction = async () => {
    const action = confirmAction;
    setConfirmAction(null);
    if (!action) return;

    if (action === 'reset_local') {
      onResetAllData();
      setStatusMessage({
        kind: 'success',
        text: 'Data lokal berhasil dikembalikan ke data awal.',
      });
      return;
    }

    setIsSyncing(true);
    setStatusMessage(null);
    try {
      if (action === 'push_sheets') {
        if (!accessToken) throw new Error('Anda belum masuk dengan akun Google.');
        if (!googleSheetId.trim()) throw new Error('Masukkan Google Spreadsheet ID terlebih dahulu.');
        await pushAllToGoogleSheets(accessToken, googleSheetId.trim(), state);
        onUpdateSettings({
          googleSheetId: googleSheetId.trim(),
          lastSyncedAt: new Date().toLocaleString('id-ID'),
        });
        setStatusMessage({
          kind: 'success',
          text: 'Seluruh data berhasil disinkronkan ke Google Sheets.',
        });
      } else if (action === 'pull_sheets') {
        if (!accessToken) throw new Error('Anda belum masuk dengan akun Google.');
        if (!googleSheetId.trim()) throw new Error('Masukkan Google Spreadsheet ID terlebih dahulu.');
        const pulled = await pullAllFromGoogleSheets(
          accessToken,
          googleSheetId.trim(),
          settings,
          state.members
        );
        onReplaceSyncedData({
          ...pulled,
          settings: {
            ...(pulled.settings || settings),
            lastSyncedAt: new Date().toLocaleString('id-ID'),
          },
        });
        setStatusMessage({
          kind: 'success',
          text: 'Data berhasil dimuat dari Google Sheets.',
        });
      } else if (action === 'push_appscript') {
        if (!appsScriptUrl.trim()) throw new Error('Masukkan URL Web App Apps Script terlebih dahulu.');
        await pushViaAppsScript(appsScriptUrl.trim(), state);
        onUpdateSettings({
          appsScriptUrl: appsScriptUrl.trim(),
          lastSyncedAt: new Date().toLocaleString('id-ID'),
        });
        setStatusMessage({
          kind: 'success',
          text: 'Seluruh data berhasil dikirim ke Google Sheets melalui Apps Script.',
        });
      } else if (action === 'pull_appscript') {
        if (!appsScriptUrl.trim()) throw new Error('Masukkan URL Web App Apps Script terlebih dahulu.');
        const pulled = await pullViaAppsScript(appsScriptUrl.trim(), settings, state.members);
        onReplaceSyncedData({
          ...pulled,
          settings: {
            ...(pulled.settings || settings),
            appsScriptUrl: appsScriptUrl.trim(),
            lastSyncedAt: new Date().toLocaleString('id-ID'),
          },
        });
        setStatusMessage({
          kind: 'success',
          text: 'Data berhasil diambil dari Google Apps Script.',
        });
      } else if (action === 'backup_drive') {
        if (!accessToken) throw new Error('Anda belum masuk dengan akun Google.');
        const uploaded = await uploadBackupToDrive(accessToken, state);
        const backups = await listDriveBackups(accessToken);
        setDriveBackups(backups);
        setStatusMessage({
          kind: 'success',
          text: `Cadangan "${uploaded.name}" berhasil disimpan ke folder Google Drive (UANG KAS SRS Backup).`,
        });
      } else if (action === 'restore_drive') {
        if (!accessToken || !selectedDriveBackup) throw new Error('File cadangan tidak valid.');
        const restored = await downloadDriveBackup(accessToken, selectedDriveBackup.id);
        onReplaceSyncedData({
          ...restored,
          settings: {
            ...(restored.settings || settings),
            lastSyncedAt: new Date().toLocaleString('id-ID'),
          },
        });
        setStatusMessage({
          kind: 'success',
          text: `Data berhasil dipulihkan dari cadangan "${selectedDriveBackup.name}".`,
        });
      } else if (action === 'delete_drive') {
        if (!accessToken || !selectedDriveBackup) throw new Error('File cadangan tidak valid.');
        await deleteDriveFile(accessToken, selectedDriveBackup.id);
        setDriveBackups((prev) =>
          prev ? prev.filter((item) => item.id !== selectedDriveBackup.id) : prev
        );
        setStatusMessage({
          kind: 'success',
          text: `File "${selectedDriveBackup.name}" telah dihapus dari Google Drive.`,
        });
      } else if (action === 'push_firebase') {
        if (!googleUser) throw new Error('Silakan masuk dengan Google terlebih dahulu.');
        await pushAllToFirebase(googleUser.uid, state);
        setStatusMessage({
          kind: 'success',
          text: 'Seluruh data berhasil disinkronkan ke Firebase Firestore.',
        });
      } else if (action === 'pull_firebase') {
        if (!googleUser) throw new Error('Silakan masuk dengan Google terlebih dahulu.');
        const pulled = await pullAllFromFirebase(googleUser.uid, settings);
        if (!pulled) {
          throw new Error('Belum ada data tersimpan di Firebase Firestore untuk akun ini.');
        }
        onReplaceSyncedData(pulled);
        setStatusMessage({
          kind: 'success',
          text: 'Data berhasil dimuat dari Firebase Firestore.',
        });
      }
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Sinkronisasi gagal.',
      });
    } finally {
      setIsSyncing(false);
      setSelectedDriveBackup(null);
    }
  };

  const handleLoadDriveSpreadsheets = async () => {
    if (!accessToken) {
      setStatusMessage({
        kind: 'error',
        text: 'Silakan masuk dengan Google terlebih dahulu untuk menelusuri Google Drive.',
      });
      return;
    }
    setDriveLoading(true);
    setStatusMessage(null);
    try {
      const files = await listDriveSpreadsheets(accessToken);
      setDriveSpreadsheets(files);
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca Google Drive.',
      });
    } finally {
      setDriveLoading(false);
    }
  };

  const handleLoadDriveBackups = async () => {
    if (!accessToken) {
      setStatusMessage({
        kind: 'error',
        text: 'Silakan masuk dengan Google terlebih dahulu untuk membuka folder cadangan Drive.',
      });
      return;
    }
    setDriveLoading(true);
    setStatusMessage(null);
    try {
      const files = await listDriveBackups(accessToken);
      setDriveBackups(files);
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Gagal memuat cadangan Google Drive.',
      });
    } finally {
      setDriveLoading(false);
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">
          Pengaturan Aplikasi & Sinkronisasi
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Atur warna tampilan, ganti logo dan nama komunitas, serta hubungkan database Google Sheets & Google Apps Script.
        </p>
      </div>

      {statusMessage && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            statusMessage.kind === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        {/* Section 1: Theme Color & Mode + Community Identity & Logo */}
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
              <Palette className="h-5 w-5" style={{ color: 'var(--accent-color)' }} />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Tampilan Warna & Mode Aplikasi
              </h2>
            </div>

            <div className="mt-5 space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Pilih Palet Warna Utama
                </label>
                <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {THEME_PRESETS.map((preset) => {
                    const active = settings.themePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            themePresetId: preset.id,
                            customAccentHex: preset.accentHex,
                          })
                        }
                        className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-xs font-semibold transition-all ${
                          active
                            ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900 dark:border-white dark:bg-slate-800 dark:ring-white'
                            : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-950'
                        }`}
                      >
                        <span
                          className="h-5 w-5 shrink-0 rounded-full border border-black/10"
                          style={{ backgroundColor: preset.accentHex }}
                        />
                        <span className="truncate text-slate-800 dark:text-slate-200">
                          {preset.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <label
                    htmlFor="custom-accent-picker"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Warna Kustom:
                  </label>
                  <input
                    id="custom-accent-picker"
                    type="color"
                    value={settings.customAccentHex}
                    onChange={(e) =>
                      onUpdateSettings({
                        themePresetId: 'custom',
                        customAccentHex: e.target.value,
                      })
                    }
                    className="h-9 w-12 cursor-pointer rounded border border-slate-300 bg-transparent p-0.5 dark:border-slate-700"
                  />
                  <span className="font-mono-tabular text-xs text-slate-500">
                    {settings.customAccentHex.toUpperCase()}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onUpdateSettings({ darkMode: !settings.darkMode })}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {settings.darkMode ? (
                    <>
                      <Sun className="h-4 w-4 text-amber-500" />
                      Ganti ke Mode Terang
                    </>
                  ) : (
                    <>
                      <Moon className="h-4 w-4 text-slate-600" />
                      Ganti ke Mode Gelap
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>

          {/* Community Name & Logo */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="border-b border-slate-200 pb-4 text-base font-bold text-slate-900 dark:border-slate-800 dark:text-slate-100">
              Identitas Komunitas & Logo
            </h2>

            <form onSubmit={handleSaveIdentity} className="mt-5 space-y-4">
              {/* Logo uploader */}
              <div className="flex flex-wrap items-center gap-4">
                <img
                  src={settings.logoUrl}
                  alt="Logo Komunitas"
                  referrerPolicy="no-referrer"
                  className="h-20 w-20 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
                />
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Logo Aplikasi & Kuitansi
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <Upload className="h-3.5 w-3.5" />
                      Ganti Logo
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        className="sr-only"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ logoUrl: DEFAULT_LOGO_URL })}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Logo Default SRS
                    </button>
                  </div>
                  {logoError && <p className="text-xs text-red-600">{logoError}</p>}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nama Aplikasi / Komunitas
                </label>
                <input
                  type="text"
                  value={communityName}
                  onChange={(e) => setCommunityName(e.target.value)}
                  placeholder="UANG KAS SRS"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nama Lengkap Komunitas (di Kuitansi)
                </label>
                <input
                  type="text"
                  value={communityTagline}
                  onChange={(e) => setCommunityTagline(e.target.value)}
                  placeholder="Siliwangi Riders Squad"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nominal Iuran Bulanan Default (Rp)
                </label>
                <input
                  type="number"
                  min={1000}
                  value={monthlyDueAmount}
                  onChange={(e) => setMonthlyDueAmount(e.target.value)}
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction('reset_local')}
                  className="text-xs font-semibold text-red-600 hover:underline dark:text-red-400"
                >
                  Reset Data ke Awal
                </button>

                <button
                  type="submit"
                  style={{ backgroundColor: 'var(--accent-color)' }}
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
                >
                  Simpan Identitas
                </button>
              </div>
            </form>
          </section>
        </div>

        {/* Section 2: Firebase Firestore, Google Sheets, Drive & Apps Script */}
        <div className="space-y-6">
          {/* Firebase Firestore Sync Card */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Database className="h-5 w-5 text-amber-600" />
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Sinkronisasi Firebase Firestore (Real-Time)
                </h2>
              </div>
              {firebaseLastSync && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Update: {firebaseLastSync}
                </span>
              )}
            </div>

            <div className="mt-4 space-y-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                {googleUser ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {firebaseSyncState === 'synced'
                          ? 'Sinkronisasi Otomatis Firebase Aktif'
                          : firebaseSyncState === 'connecting'
                            ? 'Menghubungkan ke Firebase Firestore...'
                            : firebaseSyncState === 'error'
                              ? 'Gangguan Koneksi Firebase'
                              : 'Siap Sinkronisasi'}
                      </div>
                      <div className="mt-0.5 text-slate-600 dark:text-slate-400">
                        Akun: {googleUser.email}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-slate-600 dark:text-slate-400">
                    Masuk dengan akun Google untuk mengaktifkan sinkronisasi real-time lintas perangkat via Firebase Firestore.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmAction('push_firebase')}
                  disabled={isSyncing || !googleUser}
                  style={{ backgroundColor: 'var(--accent-color)' }}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  <UploadCloud className="h-4 w-4" />
                  Kirim Semua ke Firebase
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction('pull_firebase')}
                  disabled={isSyncing || !googleUser}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <DownloadCloud className="h-4 w-4" />
                  Muat Ulang dari Firebase
                </button>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Koneksi Google Sheets Langsung
                </h2>
              </div>

              {settings.lastSyncedAt && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Sinkron: {settings.lastSyncedAt}
                </span>
              )}
            </div>

            <div className="mt-5 space-y-4">
              {/* Google Sign-In Status */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                {googleUser && accessToken ? (
                  <>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        Terhubung dengan Akun Google
                      </div>
                      <div className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                        {googleUser.displayName || googleUser.email}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onGoogleLogout}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Keluar
                    </button>
                  </>
                ) : (
                  <>
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      Masuk dengan Google untuk membuat & menyinkronkan Google Spreadsheet secara otomatis.
                    </div>
                    <button
                      type="button"
                      onClick={onGoogleLogin}
                      disabled={isLoggingIn}
                      className="gsi-material-button"
                    >
                      <div className="gsi-material-button-content-wrapper">
                        <div className="gsi-material-button-icon">
                          <svg
                            version="1.1"
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 48 48"
                            style={{ display: 'block' }}
                          >
                            <path
                              fill="#EA4335"
                              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                            />
                            <path
                              fill="#4285F4"
                              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                            />
                            <path
                              fill="#34A853"
                              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                            />
                          </svg>
                        </div>
                        <span className="gsi-material-button-contents">
                          {isLoggingIn ? 'Menghubungkan...' : 'Sign in with Google'}
                        </span>
                      </div>
                    </button>
                  </>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Google Spreadsheet ID
                </label>
                <input
                  type="text"
                  value={googleSheetId}
                  onChange={(e) => {
                    setGoogleSheetId(e.target.value);
                    onUpdateSettings({ googleSheetId: e.target.value });
                  }}
                  placeholder="Contoh: 1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms"
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={handleCreateSpreadsheet}
                  disabled={isSyncing || !accessToken}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Buat Spreadsheet Baru Otomatis
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmAction('push_sheets')}
                  disabled={isSyncing || !accessToken || !googleSheetId.trim()}
                  style={{ backgroundColor: 'var(--accent-color)' }}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  <UploadCloud className="h-4 w-4" />
                  Simpan ke Google Sheets
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmAction('pull_sheets')}
                  disabled={isSyncing || !accessToken || !googleSheetId.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <DownloadCloud className="h-4 w-4" />
                  Muat dari Google Sheets
                </button>
              </div>
            </div>
          </section>

          {/* Google Drive Spreadsheet Picker & Backup Manager */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <HardDrive className="h-5 w-5 text-sky-600" />
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Google Drive (Pilih File & Cadangan Otomatis)
                </h2>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={handleLoadDriveSpreadsheets}
                  disabled={driveLoading || !accessToken}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <FolderOpen className="h-4 w-4" />
                  Pilih Spreadsheet dari Drive
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmAction('backup_drive')}
                  disabled={isSyncing || !accessToken}
                  style={{ backgroundColor: 'var(--accent-color)' }}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  <UploadCloud className="h-4 w-4" />
                  Cadangkan JSON ke Google Drive
                </button>

                <button
                  type="button"
                  onClick={handleLoadDriveBackups}
                  disabled={driveLoading || !accessToken}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <RefreshCw className="h-4 w-4" />
                  Daftar Cadangan Drive
                </button>
              </div>

              {/* Drive Spreadsheets Picker Results */}
              {driveSpreadsheets !== null && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Spreadsheet di Google Drive ({driveSpreadsheets.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setDriveSpreadsheets(null)}
                      className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      Tutup
                    </button>
                  </div>
                  {driveSpreadsheets.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Tidak ditemukan file Google Sheets di akun Drive ini.
                    </p>
                  ) : (
                    <div className="max-h-48 space-y-1.5 overflow-y-auto">
                      {driveSpreadsheets.map((file) => (
                        <div
                          key={file.id}
                          className="flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                              {file.name}
                            </div>
                            <div className="font-mono-tabular truncate text-[11px] text-slate-500">
                              ID: {file.id}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {file.webViewLink && (
                              <a
                                href={file.webViewLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded border border-slate-200 p-1.5 text-slate-500 hover:text-slate-900 dark:border-slate-700"
                                title="Buka di Google Drive"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setGoogleSheetId(file.id);
                                onUpdateSettings({ googleSheetId: file.id });
                                setStatusMessage({
                                  kind: 'success',
                                  text: `Spreadsheet "${file.name}" dipilih.`,
                                });
                              }}
                              className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                            >
                              Gunakan
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Drive Backups List */}
              {driveBackups !== null && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Folder "UANG KAS SRS Backup" ({driveBackups.length} file)
                    </span>
                    <button
                      type="button"
                      onClick={() => setDriveBackups(null)}
                      className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      Tutup
                    </button>
                  </div>
                  {driveBackups.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Belum ada file cadangan di folder Google Drive.
                    </p>
                  ) : (
                    <div className="max-h-52 space-y-1.5 overflow-y-auto">
                      {driveBackups.map((file) => (
                        <div
                          key={file.id}
                          className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                              {file.name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {file.modifiedTime
                                ? new Date(file.modifiedTime).toLocaleString('id-ID')
                                : '-'}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDriveBackup(file);
                                setConfirmAction('restore_drive');
                              }}
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                              Pulihkan
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDriveBackup(file);
                                setConfirmAction('delete_drive');
                              }}
                              className="rounded-md border border-slate-200 p-1 text-red-600 hover:bg-red-50 dark:border-slate-700 dark:text-red-400"
                              title="Hapus cadangan"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Apps Script Web App Integration */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Code2 className="h-5 w-5" style={{ color: 'var(--accent-color)' }} />
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Integrasi Google Apps Script (Web App)
                </h2>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  URL Web App Google Apps Script (/exec)
                </label>
                <input
                  type="url"
                  value={appsScriptUrl}
                  onChange={(e) => {
                    setAppsScriptUrl(e.target.value);
                    onUpdateSettings({ appsScriptUrl: e.target.value });
                  }}
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmAction('push_appscript')}
                  disabled={isSyncing || !appsScriptUrl.trim()}
                  style={{ backgroundColor: 'var(--accent-color)' }}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Kirim Data ke Apps Script
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction('pull_appscript')}
                  disabled={isSyncing || !appsScriptUrl.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <DownloadCloud className="h-3.5 w-3.5" />
                  Ambil Data dari Apps Script
                </button>
              </div>

              <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowScriptCode((v) => !v)}
                    className="text-xs font-semibold hover:underline"
                    style={{ color: 'var(--accent-color)' }}
                  >
                    {showScriptCode
                      ? 'Sembunyikan Kode Code.gs Apps Script'
                      : 'Lihat & Salin Kode Code.gs Google Apps Script'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyScript}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {copiedScript ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Tersalin
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Salin Code.gs
                      </>
                    )}
                  </button>
                </div>

                {showScriptCode && (
                  <pre className="font-mono-tabular mt-3 max-h-72 overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-4 text-[11px] leading-relaxed text-slate-100 dark:border-slate-700">
                    {GOOGLE_APPS_SCRIPT_CODE}
                  </pre>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Confirmation Modal for Firebase / Google Sheets / Drive / Apps Script Overwrite or Reset */}
      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction === 'push_sheets'
            ? 'Perbarui data di Google Sheets?'
            : confirmAction === 'pull_sheets'
              ? 'Muat data dari Google Sheets?'
              : confirmAction === 'push_appscript'
                ? 'Kirim data ke Google Apps Script?'
                : confirmAction === 'pull_appscript'
                  ? 'Ambil data dari Google Apps Script?'
                  : confirmAction === 'push_firebase'
                    ? 'Kirim seluruh data ke Firebase Firestore?'
                    : confirmAction === 'pull_firebase'
                      ? 'Muat data dari Firebase Firestore?'
                      : confirmAction === 'backup_drive'
                        ? 'Simpan cadangan ke Google Drive?'
                        : confirmAction === 'restore_drive'
                          ? `Pulihkan data dari "${selectedDriveBackup?.name || ''}"?`
                          : confirmAction === 'delete_drive'
                            ? `Hapus file "${selectedDriveBackup?.name || ''}" dari Google Drive?`
                            : 'Reset seluruh data lokal?'
        }
        description={
          confirmAction === 'push_sheets' || confirmAction === 'push_appscript'
            ? `Operasi ini akan menulis ulang tab Anggota (${state.members.length}), Buku_Kas (${state.transactions.length}), Iuran_Bulanan (${state.dues.length}), Akun_Bank (${state.bankAccounts.length}), dan Pengaturan pada Spreadsheet tujuan.`
            : confirmAction === 'push_firebase'
              ? `Seluruh data anggota (${state.members.length}), buku kas (${state.transactions.length}), iuran (${state.dues.length}), dan akun bank (${state.bankAccounts.length}) akan disinkronkan ke Firebase Firestore.`
              : confirmAction === 'pull_sheets' ||
                  confirmAction === 'pull_appscript' ||
                  confirmAction === 'restore_drive' ||
                  confirmAction === 'pull_firebase'
                ? 'Data lokal saat ini akan digantikan oleh data yang tersimpan di cloud Anda.'
                : confirmAction === 'backup_drive'
                  ? 'File cadangan JSON lengkap akan dibuat dan diunggah ke folder "UANG KAS SRS Backup" di Google Drive Anda.'
                  : confirmAction === 'delete_drive'
                    ? 'File cadangan ini akan dihapus secara permanen dari Google Drive Anda.'
                    : 'Seluruh data yang tersimpan di browser akan dikembalikan ke data contoh awal SRS.'
        }
        confirmLabel="Lanjutkan"
        destructive={confirmAction === 'reset_local' || confirmAction === 'delete_drive'}
        isLoading={isSyncing}
        onConfirm={executeConfirmedAction}
        onCancel={() => {
          setConfirmAction(null);
          setSelectedDriveBackup(null);
        }}
      />
    </div>
  );
};
