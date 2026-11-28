import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  MessageCircle,
  Printer,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { AppSettings, Member, MonthlyDuePayment } from '../types/kas';
import { MONTHS_ID } from '../data/initialData';
import {
  buildWhatsAppUrl,
  formatRupiah,
  formatTanggalIndonesia,
} from '../utils/formatters';
import { ConfirmDialog } from './ConfirmDialog';
import { ReceiptModal } from './ReceiptModal';

interface MemberDuesViewProps {
  members: Member[];
  dues: MonthlyDuePayment[];
  settings: AppSettings;
  onRecordPayment: (input: {
    member: Member;
    year: number;
    month: number;
    amount: number;
    paymentMethod: string;
    notes: string;
  }) => MonthlyDuePayment;
  onVoidPayment: (due: MonthlyDuePayment) => void;
}

const DEFAULT_AVATAR = '/src/assets/images/avatar_member_1_1795864215344.jpg';

export const MemberDuesView: React.FC<MemberDuesViewProps> = ({
  members,
  dues,
  settings,
  onRecordPayment,
  onVoidPayment,
}) => {
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [search, setSearch] = useState('');

  // Payment modal
  const [payMonth, setPayMonth] = useState<number | null>(null);
  const [payAmount, setPayAmount] = useState(String(settings.monthlyDueAmount));
  const [payMethod, setPayMethod] = useState('QRIS SRS');
  const [payNotes, setPayNotes] = useState('');

  // Receipt modal (opens immediately on payment!)
  const [receiptPayment, setReceiptPayment] = useState<MonthlyDuePayment | null>(null);

  // Void payment confirmation
  const [voidTarget, setVoidTarget] = useState<MonthlyDuePayment | null>(null);

  const selectedMember = useMemo(
    () => members.find((m) => m.id === selectedMemberId) || null,
    [members, selectedMemberId]
  );

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        m.address.toLowerCase().includes(q)
    );
  }, [members, search]);

  const memberYearPayments = useMemo(() => {
    if (!selectedMember) return new Map<number, MonthlyDuePayment>();
    const map = new Map<number, MonthlyDuePayment>();
    dues
      .filter((d) => d.memberId === selectedMember.id && d.year === selectedYear)
      .forEach((d) => map.set(d.month, d));
    return map;
  }, [dues, selectedMember, selectedYear]);

  const openPayDialog = (monthNum: number) => {
    setPayMonth(monthNum);
    setPayAmount(String(settings.monthlyDueAmount || 50000));
    setPayMethod('QRIS SRS');
    setPayNotes('');
  };

  const handleConfirmPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMember || payMonth === null) return;
    const numeric = Number(payAmount.replace(/\D/g, ''));
    if (numeric <= 0) return;

    const createdPayment = onRecordPayment({
      member: selectedMember,
      year: selectedYear,
      month: payMonth,
      amount: numeric,
      paymentMethod: payMethod,
      notes: payNotes.trim(),
    });

    setPayMonth(null);
    // Automatically open printed/stamped receipt immediately after payment!
    setReceiptPayment(createdPayment);
  };

  // STEP 1: Initial View — Photo Grid of Members
  if (!selectedMember) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">
              Buku Kas Anggota (Januari – Desember)
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Pilih foto anggota di bawah ini untuk membuka catatan iuran Januari sampai Desember dan cetak struk stempel lunas.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Tahun Buku:
            </label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {[2024, 2025, 2026, 2027, 2028].map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama anggota..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        {filteredMembers.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            Tidak ada anggota ditemukan. Tambahkan anggota di menu Daftar Anggota terlebih dahulu.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {filteredMembers.map((member) => {
              const paidCount = dues.filter(
                (d) => d.memberId === member.id && d.year === selectedYear
              ).length;
              const paidTotal = dues
                .filter((d) => d.memberId === member.id && d.year === selectedYear)
                .reduce((s, d) => s + d.amount, 0);

              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => setSelectedMemberId(member.id)}
                  className="group overflow-hidden rounded-2xl border border-slate-200 bg-white text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                >
                  <div className="relative aspect-square w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                    <img
                      src={member.photoUrl || DEFAULT_AVATAR}
                      alt={member.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent p-4">
                      <div className="text-lg font-bold text-white">{member.name}</div>
                      <div className="text-xs font-medium text-slate-200">
                        {member.role || 'Anggota Aktif'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between px-4 py-3.5">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Tahun {selectedYear}
                      </div>
                      <div className="font-mono-tabular text-sm font-bold text-slate-900 dark:text-slate-100">
                        {paidCount} / 12 Bulan Lunas
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-slate-500 dark:text-slate-400">Total Masuk</div>
                      <div
                        className="font-mono-tabular text-sm font-bold"
                        style={{ color: 'var(--accent-color)' }}
                      >
                        {formatRupiah(paidTotal)}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // STEP 2: Member's Personal Jan–Dec Cashbook
  const paidMonthsCount = memberYearPayments.size;
  const totalPaidYear = Array.from(memberYearPayments.values()).reduce(
    (sum, p) => sum + p.amount,
    0
  );

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb / Back */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setSelectedMemberId(null)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Foto Anggota
        </button>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            Tahun Buku:
          </label>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            {[2024, 2025, 2026, 2027, 2028].map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Member Banner */}
      <div className="flex flex-col justify-between gap-5 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-4">
          <img
            src={selectedMember.photoUrl || DEFAULT_AVATAR}
            alt={selectedMember.name}
            referrerPolicy="no-referrer"
            className="h-20 w-20 shrink-0 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
          />
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              {selectedMember.name}
            </h1>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {selectedMember.role || 'Anggota Aktif'} · {selectedMember.address || '-'}
            </p>
            <a
              href={buildWhatsAppUrl(
                selectedMember.whatsapp,
                `Halo ${selectedMember.name}, berikut informasi buku kas iuran tahun ${selectedYear} dari ${settings.communityName}.`
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp: {selectedMember.whatsapp}
            </a>
          </div>
        </div>

        <div className="flex items-center gap-6 border-t border-slate-100 pt-4 sm:border-t-0 sm:pt-0 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Progres Tahun {selectedYear}</div>
            <div className="font-mono-tabular mt-0.5 text-xl font-bold text-slate-900 dark:text-slate-100">
              {paidMonthsCount} / 12 Bulan
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Total Iuran Dibayar</div>
            <div
              className="font-mono-tabular mt-0.5 text-xl font-bold"
              style={{ color: 'var(--accent-color)' }}
            >
              {formatRupiah(totalPaidYear)}
            </div>
          </div>
        </div>
      </div>

      {/* January - December Ledger Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-[820px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <th className="w-14 px-4 py-3 text-center">No</th>
              <th className="px-4 py-3">Bulan ({selectedYear})</th>
              <th className="px-4 py-3">Status Pembayaran</th>
              <th className="px-4 py-3 text-right">Nominal Kas</th>
              <th className="px-4 py-3">Tanggal Bayar & Metode</th>
              <th className="px-4 py-3">No. Kuitansi</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {MONTHS_ID.map((monthName, idx) => {
              const monthNum = idx + 1;
              const payment = memberYearPayments.get(monthNum);

              return (
                <tr
                  key={monthName}
                  className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <td className="font-mono-tabular px-4 py-3.5 text-center text-xs text-slate-500">
                    {monthNum}
                  </td>
                  <td className="px-4 py-3.5 font-semibold text-slate-900 dark:text-slate-100">
                    {monthName} {selectedYear}
                  </td>
                  <td className="px-4 py-3.5">
                    {payment ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-4 w-4" />
                        LUNAS
                      </span>
                    ) : (
                      <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                        Belum Dibayar
                      </span>
                    )}
                  </td>
                  <td className="font-mono-tabular px-4 py-3.5 text-right font-semibold text-slate-900 dark:text-slate-100">
                    {payment ? formatRupiah(payment.amount) : formatRupiah(settings.monthlyDueAmount)}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                    {payment ? (
                      <div>
                        <div className="font-medium">{formatTanggalIndonesia(payment.paidAt)}</div>
                        <div className="text-slate-400">{payment.paymentMethod}</div>
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="font-mono-tabular px-4 py-3.5 text-xs text-slate-600 dark:text-slate-400">
                    {payment ? payment.receiptNo : '—'}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    {payment ? (
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setReceiptPayment(payment)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Struk Lunas
                        </button>
                        <button
                          type="button"
                          onClick={() => setVoidTarget(payment)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                          title="Batalkan status bayar"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openPayDialog(monthNum)}
                        style={{ backgroundColor: 'var(--accent-color)' }}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap"
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        Bayar & Cetak Struk
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Payment Modal */}
      {payMonth !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Catat Pembayaran Kas
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedMember.name} · {MONTHS_ID[payMonth - 1]} {selectedYear}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayMonth(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmPayment} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nominal Pembayaran (Rp) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-bold dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Metode Pembayaran
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="QRIS SRS">QRIS SRS</option>
                  <option value="Transfer BCA">Transfer BCA</option>
                  <option value="Transfer BRI">Transfer BRI</option>
                  <option value="E-Wallet DANA">E-Wallet DANA</option>
                  <option value="E-Wallet GoPay">E-Wallet GoPay</option>
                  <option value="Tunai Kas">Tunai Kas</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Contoh: Lunas via transfer"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                Saat dikonfirmasi, pembayaran otomatis masuk ke <strong>Buku Kas Utama</strong> dan langsung menampilkan <strong>Struk Kuitansi Stempel Merah LUNAS</strong>.
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setPayMonth(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  style={{ backgroundColor: 'var(--accent-color)' }}
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
                >
                  Bayar & Terbitkan Struk
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Official Receipt Modal with Red Circular Stamp */}
      <ReceiptModal
        open={Boolean(receiptPayment)}
        payment={receiptPayment}
        member={selectedMember}
        settings={settings}
        onClose={() => setReceiptPayment(null)}
      />

      {/* Void Confirmation */}
      <ConfirmDialog
        open={Boolean(voidTarget)}
        title="Batalkan status pembayaran bulan ini?"
        description={`Pembayaran ${
          voidTarget ? MONTHS_ID[voidTarget.month - 1] : ''
        } ${selectedYear} (${voidTarget?.receiptNo || ''}) akan dibatalkan dan entri terkait di Buku Kas utama juga akan dihapus.`}
        confirmLabel="Batalkan Pembayaran"
        destructive
        onConfirm={() => {
          if (voidTarget) onVoidPayment(voidTarget);
          setVoidTarget(null);
        }}
        onCancel={() => setVoidTarget(null)}
      />
    </div>
  );
};
