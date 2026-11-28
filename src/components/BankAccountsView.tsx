import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Landmark,
  Maximize2,
  Pencil,
  Plus,
  QrCode,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { BankAccount, QrCodeMeta } from '../types/kas';
import { formatFileSize } from '../utils/formatters';
import {
  deleteBlobAsset,
  getBlobAsset,
  MAX_QR_FILE_BYTES,
  readFileAsDataUrl,
  saveBlobAsset,
} from '../utils/idbStorage';
import { ConfirmDialog } from './ConfirmDialog';

interface BankAccountsViewProps {
  accounts: BankAccount[];
  qrCodes: QrCodeMeta[];
  onAddAccount: (acc: Omit<BankAccount, 'id'>) => void;
  onUpdateAccount: (acc: BankAccount) => void;
  onDeleteAccount: (id: string) => void;
  onAddQrMeta: (qr: QrCodeMeta) => void;
  onDeleteQrMeta: (id: string) => void;
}

export const BankAccountsView: React.FC<BankAccountsViewProps> = ({
  accounts,
  qrCodes,
  onAddAccount,
  onUpdateAccount,
  onDeleteAccount,
  onAddQrMeta,
  onDeleteQrMeta,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAcc, setEditingAcc] = useState<BankAccount | null>(null);
  const [deleteAccTarget, setDeleteAccTarget] = useState<BankAccount | null>(null);

  // Account form state
  const [kind, setKind] = useState<'bank' | 'ewallet'>('bank');
  const [providerName, setProviderName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [notes, setNotes] = useState('');

  // QR Upload & Preview State (up to 20MB in IndexedDB)
  const [qrTitle, setQrTitle] = useState('QRIS Resmi Kas Komunitas');
  const [qrProvider, setQrProvider] = useState('QRIS / Bank / E-Wallet');
  const [qrError, setQrError] = useState('');
  const [isUploadingQr, setIsUploadingQr] = useState(false);
  const [qrDataMap, setQrDataMap] = useState<Record<string, string>>({});
  const [zoomQr, setZoomQr] = useState<{ meta: QrCodeMeta; src: string } | null>(null);
  const [deleteQrTarget, setDeleteQrTarget] = useState<QrCodeMeta | null>(null);

  useEffect(() => {
    let active = true;
    const loadImages = async () => {
      const entries: Record<string, string> = {};
      for (const q of qrCodes) {
        try {
          const data = await getBlobAsset(q.id);
          if (data) entries[q.id] = data;
        } catch {
          // ignore storage read error
        }
      }
      if (active) setQrDataMap(entries);
    };
    loadImages();
    return () => {
      active = false;
    };
  }, [qrCodes]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const openAccountModal = (acc?: BankAccount) => {
    if (acc) {
      setEditingAcc(acc);
      setKind(acc.kind);
      setProviderName(acc.providerName);
      setAccountNumber(acc.accountNumber);
      setAccountHolder(acc.accountHolder);
      setNotes(acc.notes);
    } else {
      setEditingAcc(null);
      setKind('bank');
      setProviderName('');
      setAccountNumber('');
      setAccountHolder('');
      setNotes('');
    }
    setAccountModalOpen(true);
  };

  const handleSaveAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!providerName.trim() || !accountNumber.trim() || !accountHolder.trim()) return;
    const payload: Omit<BankAccount, 'id'> = {
      kind,
      providerName: providerName.trim(),
      accountNumber: accountNumber.trim(),
      accountHolder: accountHolder.trim(),
      notes: notes.trim(),
    };
    if (editingAcc) {
      onUpdateAccount({ ...editingAcc, ...payload });
    } else {
      onAddAccount(payload);
    }
    setAccountModalOpen(false);
  };

  const handleQrFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setQrError('');

    if (!file.type.startsWith('image/')) {
      setQrError('Format file QR harus berupa gambar (PNG, JPG, JPEG, WEBP).');
      return;
    }

    if (file.size > MAX_QR_FILE_BYTES) {
      setQrError(
        `Ukuran file ${formatFileSize(file.size)} melebihi batas maksimal 20 MB. Silakan pilih file hingga 20 MB.`
      );
      return;
    }

    setIsUploadingQr(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const id = `qr-${Date.now()}`;
      await saveBlobAsset(id, dataUrl);
      const meta: QrCodeMeta = {
        id,
        title: qrTitle.trim() || file.name,
        provider: qrProvider.trim() || 'QRIS',
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type,
        uploadedAt: new Date().toISOString().slice(0, 10),
      };
      setQrDataMap((prev) => ({ ...prev, [id]: dataUrl }));
      onAddQrMeta(meta);
    } catch {
      setQrError('Gagal menyimpan foto QR ke penyimpanan lokal perangkat.');
    } finally {
      setIsUploadingQr(false);
    }
  };

  const handleConfirmDeleteQr = async () => {
    if (!deleteQrTarget) return;
    try {
      await deleteBlobAsset(deleteQrTarget.id);
    } catch {
      // ignore
    }
    onDeleteQrMeta(deleteQrTarget.id);
    setDeleteQrTarget(null);
  };

  const banks = accounts.filter((a) => a.kind === 'bank');
  const ewallets = accounts.filter((a) => a.kind === 'ewallet');

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">
            Akun Bank, E-Wallet & Foto QR
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Informasi nomor rekening bank, dompet digital e-wallet, dan unggah foto QRIS pembayaran (maksimal 20 MB).
          </p>
        </div>

        <button
          type="button"
          onClick={() => openAccountModal()}
          style={{ backgroundColor: 'var(--accent-color)' }}
          className="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Tambah Rekening / E-Wallet
        </button>
      </div>

      {/* Bank & E-Wallet Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Bank Accounts */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Landmark className="h-5 w-5 text-slate-700 dark:text-slate-300" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Rekening Bank ({banks.length})
            </h2>
          </div>

          {banks.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Belum ada nomor rekening bank terdaftar.
            </div>
          ) : (
            <div className="space-y-3">
              {banks.map((acc) => (
                <div
                  key={acc.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {acc.providerName}
                    </div>
                    <div className="font-mono-tabular mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
                      {acc.accountNumber}
                    </div>
                    <div className="mt-1 text-sm font-medium text-slate-700 dark:text-slate-300">
                      a.n. {acc.accountHolder}
                    </div>
                    {acc.notes && (
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {acc.notes}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopy(acc.id, acc.accountNumber)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {copiedId === acc.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Disalin
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Salin No
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openAccountModal(acc)}
                      className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      title="Edit rekening"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteAccTarget(acc)}
                      className="rounded-lg border border-slate-200 p-2 text-red-600 hover:bg-red-50 dark:border-slate-700 dark:text-red-400 dark:hover:bg-red-950/50"
                      title="Hapus rekening"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* E-Wallets */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-slate-700 dark:text-slate-300" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Dompet Digital / E-Wallet ({ewallets.length})
            </h2>
          </div>

          {ewallets.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Belum ada nomor e-wallet terdaftar.
            </div>
          ) : (
            <div className="space-y-3">
              {ewallets.map((acc) => (
                <div
                  key={acc.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {acc.providerName}
                    </div>
                    <div className="font-mono-tabular mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
                      {acc.accountNumber}
                    </div>
                    <div className="mt-1 text-sm font-medium text-slate-700 dark:text-slate-300">
                      a.n. {acc.accountHolder}
                    </div>
                    {acc.notes && (
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {acc.notes}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopy(acc.id, acc.accountNumber)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {copiedId === acc.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Disalin
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Salin No
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openAccountModal(acc)}
                      className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      title="Edit e-wallet"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteAccTarget(acc)}
                      className="rounded-lg border border-slate-200 p-2 text-red-600 hover:bg-red-50 dark:border-slate-700 dark:text-red-400 dark:hover:bg-red-950/50"
                      title="Hapus e-wallet"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* QR Code Upload & Gallery Section (Max 20 MB) */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center dark:border-slate-800">
          <div className="flex items-start gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: 'var(--accent-color)' }}
            >
              <QrCode className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Foto QR / QRIS Pembayaran
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Unggah gambar QRIS atau QR transfer beresolusi tinggi dengan batas ukuran maksimal{' '}
                <span className="font-semibold text-slate-700 dark:text-slate-200">20 MB</span> per file.
              </p>
            </div>
          </div>
        </div>

        {/* Upload Form */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Judul Foto QR
            </label>
            <input
              type="text"
              value={qrTitle}
              onChange={(e) => setQrTitle(e.target.value)}
              placeholder="QRIS Resmi Kas SRS"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Bank / Penyedia QR
            </label>
            <input
              type="text"
              value={qrProvider}
              onChange={(e) => setQrProvider(e.target.value)}
              placeholder="QRIS / BCA / DANA"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="flex flex-col justify-end">
            <label
              style={{ backgroundColor: 'var(--accent-color)' }}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
            >
              <Upload className="h-4 w-4" />
              {isUploadingQr ? 'Mengunggah QR...' : 'Unggah Foto QR (Maks 20 MB)'}
              <input
                type="file"
                accept="image/*"
                onChange={handleQrFileChange}
                disabled={isUploadingQr}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        {qrError && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
            {qrError}
          </div>
        )}

        {/* Uploaded QR List */}
        {qrCodes.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center dark:border-slate-700 dark:bg-slate-950/40">
            <QrCode className="mx-auto h-10 w-10 text-slate-400" />
            <p className="mt-2 text-sm font-medium text-slate-600 dark:text-slate-400">
              Belum ada foto QR yang diunggah.
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-500">
              Mendukung PNG, JPG, dan WEBP hingga 20 MB untuk kualitas scan yang tajam.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {qrCodes.map((qr) => {
              const src = qrDataMap[qr.id];
              return (
                <div
                  key={qr.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div className="relative flex aspect-square items-center justify-center bg-white p-4 dark:bg-slate-900">
                    {src ? (
                      <img
                        src={src}
                        alt={qr.title}
                        referrerPolicy="no-referrer"
                        className="max-h-full max-w-full rounded-lg object-contain"
                      />
                    ) : (
                      <span className="text-xs text-slate-400">Memuat gambar QR...</span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {qr.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {qr.provider} · {formatFileSize(qr.fileSize)}
                      </p>
                    </div>
                    <div className="mt-4 flex items-center gap-2">
                      {src && (
                        <>
                          <button
                            type="button"
                            onClick={() => setZoomQr({ meta: qr, src })}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <Maximize2 className="h-3.5 w-3.5" />
                            Perbesar
                          </button>
                          <a
                            href={src}
                            download={qr.fileName}
                            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            title="Unduh QR"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </a>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteQrTarget(qr)}
                        className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-2 text-red-600 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-800 dark:text-red-400"
                        title="Hapus QR"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Add / Edit Bank Account Modal */}
      {accountModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {editingAcc ? 'Edit Rekening / E-Wallet' : 'Tambah Rekening / E-Wallet'}
              </h3>
              <button
                type="button"
                onClick={() => setAccountModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAccount} className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setKind('bank')}
                  className={`rounded-md py-2 text-xs font-bold transition-colors ${
                    kind === 'bank'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Rekening Bank
                </button>
                <button
                  type="button"
                  onClick={() => setKind('ewallet')}
                  className={`rounded-md py-2 text-xs font-bold transition-colors ${
                    kind === 'ewallet'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  E-Wallet
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {kind === 'bank' ? 'Nama Bank *' : 'Nama E-Wallet *'}
                </label>
                <input
                  type="text"
                  required
                  value={providerName}
                  onChange={(e) => setProviderName(e.target.value)}
                  placeholder={kind === 'bank' ? 'Bank BCA / BRI / Mandiri' : 'DANA / GoPay / OVO'}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {kind === 'bank' ? 'Nomor Rekening *' : 'Nomor HP / ID E-Wallet *'}
                </label>
                <input
                  type="text"
                  required
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="7770458921"
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nama Pemilik Rekening *
                </label>
                <input
                  type="text"
                  required
                  value={accountHolder}
                  onChange={(e) => setAccountHolder(e.target.value)}
                  placeholder="Dimas Aditya (Bendahara SRS)"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Catatan
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Opsional"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAccountModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  style={{ backgroundColor: 'var(--accent-color)' }}
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Zoom QR Modal */}
      {zoomQr && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl dark:bg-slate-900">
            <div className="flex items-center justify-between pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {zoomQr.meta.title}
                </h3>
                <p className="text-xs text-slate-500">
                  {zoomQr.meta.provider} · {formatFileSize(zoomQr.meta.fileSize)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setZoomQr(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-2 flex items-center justify-center rounded-xl border border-slate-200 bg-white p-4">
              <img
                src={zoomQr.src}
                alt={zoomQr.meta.title}
                referrerPolicy="no-referrer"
                className="max-h-[65vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteAccTarget)}
        title={`Hapus rekening "${deleteAccTarget?.providerName || ''}"?`}
        description="Nomor rekening / e-wallet ini akan dihapus dari daftar akun pembayaran komunitas."
        confirmLabel="Hapus Akun"
        destructive
        onConfirm={() => {
          if (deleteAccTarget) onDeleteAccount(deleteAccTarget.id);
          setDeleteAccTarget(null);
        }}
        onCancel={() => setDeleteAccTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteQrTarget)}
        title={`Hapus foto QR "${deleteQrTarget?.title || ''}"?`}
        description="Gambar QR ini akan dihapus secara permanen dari penyimpanan lokal."
        confirmLabel="Hapus QR"
        destructive
        onConfirm={handleConfirmDeleteQr}
        onCancel={() => setDeleteQrTarget(null)}
      />
    </div>
  );
};
