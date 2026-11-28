import React, { useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { CashTransaction, Member, TransactionType } from '../types/kas';
import { formatNumber, formatRupiah } from '../utils/formatters';
import { ConfirmDialog } from './ConfirmDialog';

interface CashbookViewProps {
  transactions: CashTransaction[];
  members: Member[];
  onAddTransaction: (trx: Omit<CashTransaction, 'id'>) => void;
  onUpdateTransaction: (trx: CashTransaction) => void;
  onDeleteTransaction: (id: string) => void;
}

const CATEGORIES_MASUK = [
  'Iuran Bulanan',
  'Saldo Awal',
  'Donasi / Sponsor',
  'Penjualan Merchandise',
  'Pemasukan Lainnya',
];

const CATEGORIES_KELUAR = [
  'Konsumsi & Acara',
  'Atribut & Perlengkapan',
  'Bakti Sosial',
  'Touring & Operasional',
  'Administrasi',
  'Pengeluaran Lainnya',
];

export const CashbookView: React.FC<CashbookViewProps> = ({
  transactions,
  members,
  onAddTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
}) => {
  const [filterType, setFilterType] = useState<'all' | TransactionType>('all');
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTrx, setEditingTrx] = useState<CashTransaction | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CashTransaction | null>(null);

  // Form states
  const [type, setType] = useState<TransactionType>('masuk');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState(new Date().toTimeString().slice(0, 5));
  const [refNo, setRefNo] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Iuran Bulanan');
  const [memberName, setMemberName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Transfer BCA');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');

  // Compute chronological running balance on ALL transactions first (like Excel column I formula)
  const sortedWithBalance = useMemo(() => {
    const chronological = [...transactions].sort((a, b) =>
      `${a.date} ${a.time} ${a.id}`.localeCompare(`${b.date} ${b.time} ${b.id}`)
    );
    let running = 0;
    return chronological.map((trx) => {
      running += trx.type === 'masuk' ? trx.amount : -trx.amount;
      return { ...trx, runningBalance: running };
    });
  }, [transactions]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((t) => {
      if (t.date && t.date.length >= 7) {
        set.add(t.date.slice(0, 7));
      }
    });
    return Array.from(set).sort().reverse();
  }, [transactions]);

  const visibleRows = useMemo(() => {
    return sortedWithBalance.filter((trx) => {
      if (filterType !== 'all' && trx.type !== filterType) return false;
      if (monthFilter !== 'all' && !trx.date.startsWith(monthFilter)) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        trx.description.toLowerCase().includes(q) ||
        trx.category.toLowerCase().includes(q) ||
        (trx.memberName || '').toLowerCase().includes(q) ||
        trx.refNo.toLowerCase().includes(q) ||
        trx.paymentMethod.toLowerCase().includes(q) ||
        trx.notes.toLowerCase().includes(q)
      );
    });
  }, [sortedWithBalance, filterType, monthFilter, search]);

  const totals = useMemo(() => {
    const masukAll = transactions
      .filter((t) => t.type === 'masuk')
      .reduce((sum, t) => sum + t.amount, 0);
    const keluarAll = transactions
      .filter((t) => t.type === 'keluar')
      .reduce((sum, t) => sum + t.amount, 0);
    const masukFiltered = visibleRows
      .filter((t) => t.type === 'masuk')
      .reduce((sum, t) => sum + t.amount, 0);
    const keluarFiltered = visibleRows
      .filter((t) => t.type === 'keluar')
      .reduce((sum, t) => sum + t.amount, 0);
    return {
      masukAll,
      keluarAll,
      saldoAkhir: masukAll - keluarAll,
      masukFiltered,
      keluarFiltered,
    };
  }, [transactions, visibleRows]);

  const openModal = (initialType: TransactionType, trxToEdit?: CashTransaction) => {
    if (trxToEdit) {
      setEditingTrx(trxToEdit);
      setType(trxToEdit.type);
      setDate(trxToEdit.date);
      setTime(trxToEdit.time);
      setRefNo(trxToEdit.refNo);
      setDescription(trxToEdit.description);
      setCategory(trxToEdit.category);
      setMemberName(trxToEdit.memberName || '');
      setPaymentMethod(trxToEdit.paymentMethod);
      setAmount(String(trxToEdit.amount));
      setNotes(trxToEdit.notes);
    } else {
      setEditingTrx(null);
      setType(initialType);
      setDate(new Date().toISOString().slice(0, 10));
      setTime(new Date().toTimeString().slice(0, 5));
      const prefix = initialType === 'masuk' ? 'IN' : 'OUT';
      setRefNo(`${prefix}-${new Date().toISOString().slice(0, 7).replace('-', '')}-${String(transactions.length + 1).padStart(3, '0')}`);
      setDescription('');
      setCategory(initialType === 'masuk' ? 'Iuran Bulanan' : 'Konsumsi & Acara');
      setMemberName('');
      setPaymentMethod('Transfer BCA');
      setAmount('');
      setNotes('');
    }
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount.replace(/\D/g, ''));
    if (!description.trim() || numericAmount <= 0) return;

    const payload: Omit<CashTransaction, 'id'> = {
      date,
      time,
      refNo: refNo.trim() || '-',
      description: description.trim(),
      category: category.trim() || 'Umum',
      memberName: memberName.trim() || '-',
      paymentMethod: paymentMethod.trim() || 'Tunai',
      type,
      amount: numericAmount,
      notes: notes.trim(),
    };

    if (editingTrx) {
      onUpdateTransaction({ ...editingTrx, ...payload });
    } else {
      onAddTransaction(payload);
    }
    setModalOpen(false);
  };

  const handleExportCsv = () => {
    const header = [
      'No',
      'Tanggal',
      'Jam',
      'No Referensi',
      'Uraian Terperinci',
      'Kategori',
      'Anggota / Sumber',
      'Metode Pembayaran',
      'Uang Masuk (Rp)',
      'Uang Keluar (Rp)',
      'Saldo Berjalan (Rp)',
      'Catatan',
    ];
    const rows = visibleRows.map((t, idx) => [
      idx + 1,
      t.date,
      t.time,
      t.refNo,
      `"${t.description.replace(/"/g, '""')}"`,
      `"${t.category.replace(/"/g, '""')}"`,
      `"${(t.memberName || '').replace(/"/g, '""')}"`,
      `"${t.paymentMethod.replace(/"/g, '""')}"`,
      t.type === 'masuk' ? t.amount : 0,
      t.type === 'keluar' ? t.amount : 0,
      t.runningBalance,
      `"${(t.notes || '').replace(/"/g, '""')}"`,
    ]);

    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Buku-Kas-SRS-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const excelColumns = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">
            Buku Kas (Tabel Excel Otomatis)
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Catatan terperinci setiap uang masuk dan uang keluar dengan kalkulasi saldo berjalan otomatis baris demi baris.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => openModal('masuk')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
          >
            <ArrowDownCircle className="h-4 w-4" />
            Catat Uang Masuk
          </button>
          <button
            type="button"
            onClick={() => openModal('keluar')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 whitespace-nowrap shrink-0"
          >
            <ArrowUpCircle className="h-4 w-4" />
            Catat Uang Keluar
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            Ekspor Excel (CSV)
          </button>
        </div>
      </div>

      {/* Auto-calculated summary row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Total Uang Masuk (Debit)
          </div>
          <div className="font-mono-tabular mt-1.5 text-xl font-bold text-emerald-700 dark:text-emerald-400">
            {formatRupiah(totals.masukAll)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Total Uang Keluar (Kredit)
          </div>
          <div className="font-mono-tabular mt-1.5 text-xl font-bold text-red-700 dark:text-red-400">
            {formatRupiah(totals.keluarAll)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Saldo Akhir Kas (Otomatis)
          </div>
          <div
            className="font-mono-tabular mt-1.5 text-xl font-bold"
            style={{ color: 'var(--accent-color)' }}
          >
            {formatRupiah(totals.saldoAkhir)}
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
            {(['all', 'masuk', 'keluar'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterType(mode)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  filterType === mode
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {mode === 'all' ? 'Semua' : mode === 'masuk' ? 'Uang Masuk' : 'Uang Keluar'}
              </button>
            ))}
          </div>

          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            aria-label="Filter bulan"
          >
            <option value="all">Semua Bulan</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                Bulan {m}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari uraian, ref, nama..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      {/* Excel-Style Spreadsheet Ledger Table */}
      <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white shadow-xs dark:border-slate-700 dark:bg-slate-900">
        <table className="w-full min-w-[1060px] border-collapse text-left text-xs">
          {/* Excel Column Letters Row */}
          <thead>
            <tr className="border-b border-slate-300 bg-slate-200/80 text-center font-mono text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
              <th className="w-10 border-r border-slate-300 py-1.5 dark:border-slate-700">
                #
              </th>
              {excelColumns.map((col) => (
                <th
                  key={col}
                  className="border-r border-slate-300 py-1.5 last:border-r-0 dark:border-slate-700"
                >
                  {col}
                </th>
              ))}
            </tr>

            {/* Excel Field Headers */}
            <tr className="border-b-2 border-slate-300 bg-slate-100 font-semibold text-slate-800 dark:border-slate-600 dark:bg-slate-950/70 dark:text-slate-200">
              <th className="border-r border-slate-300 px-2.5 py-2.5 text-center dark:border-slate-700">
                Row
              </th>
              <th className="border-r border-slate-300 px-3 py-2.5 dark:border-slate-700">
                Tanggal & Jam
              </th>
              <th className="border-r border-slate-300 px-3 py-2.5 dark:border-slate-700">
                No. Ref
              </th>
              <th className="border-r border-slate-300 px-3 py-2.5 dark:border-slate-700">
                Uraian / Keterangan Terperinci
              </th>
              <th className="border-r border-slate-300 px-3 py-2.5 dark:border-slate-700">
                Kategori
              </th>
              <th className="border-r border-slate-300 px-3 py-2.5 dark:border-slate-700">
                Anggota / Sumber
              </th>
              <th className="border-r border-slate-300 px-3 py-2.5 dark:border-slate-700">
                Metode
              </th>
              <th className="border-r border-slate-300 bg-emerald-50/70 px-3 py-2.5 text-right text-emerald-900 dark:border-slate-700 dark:bg-emerald-950/30 dark:text-emerald-300">
                Uang Masuk (Rp)
              </th>
              <th className="border-r border-slate-300 bg-red-50/70 px-3 py-2.5 text-right text-red-900 dark:border-slate-700 dark:bg-red-950/30 dark:text-red-300">
                Uang Keluar (Rp)
              </th>
              <th className="border-r border-slate-300 bg-slate-200/50 px-3 py-2.5 text-right dark:border-slate-700 dark:bg-slate-800/70">
                Saldo Berjalan (Rp)
              </th>
              <th className="px-2.5 py-2.5 text-center">Aksi</th>
            </tr>
          </thead>

          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={11}
                  className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                >
                  Belum ada baris transaksi yang sesuai filter.
                </td>
              </tr>
            ) : (
              visibleRows.map((trx, idx) => (
                <tr
                  key={trx.id}
                  className="border-b border-slate-200 transition-colors hover:bg-sky-50/50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                >
                  <td className="font-mono-tabular border-r border-slate-200 bg-slate-50 px-2 py-2.5 text-center font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                    {idx + 1}
                  </td>
                  <td className="font-mono-tabular whitespace-nowrap border-r border-slate-200 px-3 py-2.5 text-slate-700 dark:border-slate-800 dark:text-slate-300">
                    <div>{trx.date}</div>
                    <div className="text-[11px] text-slate-400">{trx.time} WIB</div>
                  </td>
                  <td className="font-mono-tabular whitespace-nowrap border-r border-slate-200 px-3 py-2.5 text-slate-600 dark:border-slate-800 dark:text-slate-400">
                    {trx.refNo || '-'}
                  </td>
                  <td className="border-r border-slate-200 px-3 py-2.5 text-slate-900 dark:border-slate-800 dark:text-slate-100">
                    <div className="font-semibold">{trx.description}</div>
                    {trx.notes && (
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Catatan: {trx.notes}
                      </div>
                    )}
                  </td>
                  <td className="whitespace-nowrap border-r border-slate-200 px-3 py-2.5 text-slate-700 dark:border-slate-800 dark:text-slate-300">
                    {trx.category}
                  </td>
                  <td className="whitespace-nowrap border-r border-slate-200 px-3 py-2.5 text-slate-700 dark:border-slate-800 dark:text-slate-300">
                    {trx.memberName || '-'}
                  </td>
                  <td className="whitespace-nowrap border-r border-slate-200 px-3 py-2.5 text-slate-700 dark:border-slate-800 dark:text-slate-300">
                    {trx.paymentMethod}
                  </td>
                  <td className="font-mono-tabular whitespace-nowrap border-r border-slate-200 bg-emerald-50/30 px-3 py-2.5 text-right font-semibold text-emerald-700 dark:border-slate-800 dark:bg-emerald-950/15 dark:text-emerald-400">
                    {trx.type === 'masuk' ? formatNumber(trx.amount) : ''}
                  </td>
                  <td className="font-mono-tabular whitespace-nowrap border-r border-slate-200 bg-red-50/30 px-3 py-2.5 text-right font-semibold text-red-700 dark:border-slate-800 dark:bg-red-950/15 dark:text-red-400">
                    {trx.type === 'keluar' ? formatNumber(trx.amount) : ''}
                  </td>
                  <td className="font-mono-tabular whitespace-nowrap border-r border-slate-200 bg-slate-50/80 px-3 py-2.5 text-right font-bold text-slate-900 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-100">
                    {formatNumber(trx.runningBalance)}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2 text-center">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openModal(trx.type, trx)}
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
                        title="Edit baris"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(trx)}
                        className="rounded p-1.5 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
                        title="Hapus baris"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>

          {/* Excel-Style Auto-SUM Footer Row */}
          <tfoot>
            <tr className="border-t-2 border-slate-300 bg-slate-100 font-bold text-slate-900 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100">
              <td
                colSpan={7}
                className="border-r border-slate-300 px-4 py-3 text-right text-xs uppercase tracking-wider dark:border-slate-700"
              >
                Total Terfilter ({visibleRows.length} Baris) · Rumus SUM Otomatis
              </td>
              <td className="font-mono-tabular whitespace-nowrap border-r border-slate-300 bg-emerald-100/70 px-3 py-3 text-right text-emerald-900 dark:border-slate-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                {formatRupiah(totals.masukFiltered)}
              </td>
              <td className="font-mono-tabular whitespace-nowrap border-r border-slate-300 bg-red-100/70 px-3 py-3 text-right text-red-900 dark:border-slate-700 dark:bg-red-950/50 dark:text-red-300">
                {formatRupiah(totals.keluarFiltered)}
              </td>
              <td className="font-mono-tabular whitespace-nowrap border-r border-slate-300 px-3 py-3 text-right dark:border-slate-700">
                {formatRupiah(totals.masukFiltered - totals.keluarFiltered)}
              </td>
              <td className="px-2 py-3" />
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Add / Edit Transaction Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {editingTrx
                  ? 'Edit Transaksi Buku Kas'
                  : type === 'masuk'
                    ? 'Catat Uang Masuk'
                    : 'Catat Uang Keluar'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {/* Type toggle */}
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setType('masuk');
                    setCategory(CATEGORIES_MASUK[0]);
                  }}
                  className={`rounded-md py-2 text-xs font-bold transition-colors ${
                    type === 'masuk'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Uang Masuk (Debit)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setType('keluar');
                    setCategory(CATEGORIES_KELUAR[0]);
                  }}
                  className={`rounded-md py-2 text-xs font-bold transition-colors ${
                    type === 'keluar'
                      ? 'bg-red-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Uang Keluar (Kredit)
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Tanggal *
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Jam
                  </label>
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    No. Referensi
                  </label>
                  <input
                    type="text"
                    value={refNo}
                    onChange={(e) => setRefNo(e.target.value)}
                    placeholder="KAS-001"
                    className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Uraian / Keterangan Terperinci *
                </label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Contoh: Pembelian konsumsi kopdar bulanan SRS"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Kategori
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    {(type === 'masuk' ? CATEGORIES_MASUK : CATEGORIES_KELUAR).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Nominal (Rp) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="50000"
                    className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Penanggung Jawab / Anggota
                  </label>
                  <input
                    type="text"
                    list="srs-members-datalist"
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    placeholder="Nama anggota / sumber"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                  <datalist id="srs-members-datalist">
                    {members.map((m) => (
                      <option key={m.id} value={m.name} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Metode Pembayaran
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="Transfer BCA">Transfer BCA</option>
                    <option value="Transfer BRI">Transfer BRI</option>
                    <option value="QRIS SRS">QRIS SRS</option>
                    <option value="E-Wallet DANA">E-Wallet DANA</option>
                    <option value="E-Wallet GoPay">E-Wallet GoPay</option>
                    <option value="Tunai Kas">Tunai Kas</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Catatan Tambahan (Opsional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Rincian nota, lokasi pembelian, atau keterangan lainnya"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  style={{ backgroundColor: 'var(--accent-color)' }}
                  className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
                >
                  <Plus className="h-4 w-4" />
                  {editingTrx ? 'Simpan Perubahan' : 'Simpan ke Buku Kas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus baris transaksi ini?"
        description={`Transaksi "${deleteTarget?.description || ''}" senilai ${formatRupiah(
          deleteTarget?.amount || 0
        )} akan dihapus dan saldo berjalan akan dihitung ulang otomatis.`}
        confirmLabel="Hapus Baris"
        destructive
        onConfirm={() => {
          if (deleteTarget) onDeleteTransaction(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
