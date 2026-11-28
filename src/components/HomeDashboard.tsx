import React from 'react';
import {
  ArrowRight,
  CalendarCheck2,
  FileSpreadsheet,
  Landmark,
  Settings,
  Users,
} from 'lucide-react';
import { AppStateData, AppTab } from '../types/kas';
import { formatRupiah, formatTanggalIndonesia } from '../utils/formatters';

interface HomeDashboardProps {
  state: AppStateData;
  onNavigate: (tab: AppTab) => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({ state, onNavigate }) => {
  const totalMasuk = state.transactions
    .filter((t) => t.type === 'masuk')
    .reduce((acc, t) => acc + t.amount, 0);
  const totalKeluar = state.transactions
    .filter((t) => t.type === 'keluar')
    .reduce((acc, t) => acc + t.amount, 0);
  const saldoAkhir = totalMasuk - totalKeluar;

  const currentYear = new Date().getFullYear();
  const paidCountThisYear = state.dues.filter((d) => d.year === currentYear).length;

  const menuTiles: Array<{
    id: AppTab;
    title: string;
    subtitle: string;
    detail: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'members',
      title: 'Daftar Anggota',
      subtitle: `${state.members.length} Anggota Terdaftar`,
      detail: 'Nama, foto diri, alamat & klik langsung ke WhatsApp',
      icon: Users,
    },
    {
      id: 'cashbook',
      title: 'Buku Kas',
      subtitle: `${state.transactions.length} Baris Transaksi`,
      detail: 'Tabel ala Excel uang masuk & keluar dihitung otomatis',
      icon: FileSpreadsheet,
    },
    {
      id: 'banks',
      title: 'Akun Bank & QR',
      subtitle: `${state.bankAccounts.length} Rekening · ${state.qrCodes.length} QR`,
      detail: 'Nomor bank, e-wallet & unggah foto QR maksimal 20 MB',
      icon: Landmark,
    },
    {
      id: 'dues',
      title: 'Iuran Jan – Des',
      subtitle: `${paidCountThisYear} Setoran Tahun ${currentYear}`,
      detail: 'Pilih foto anggota, catat iuran & cetak struk stempel lunas',
      icon: CalendarCheck2,
    },
    {
      id: 'settings',
      title: 'Pengaturan',
      subtitle: 'Tema, Logo & Google Sheets',
      detail: 'Ubah warna tampilan, logo, nama komunitas & Apps Script',
      icon: Settings,
    },
  ];

  const recentTransactions = [...state.transactions]
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))
    .slice(0, 5);

  return (
    <div className="space-y-8">
      {/* KPI Financial Strip */}
      <section aria-label="Ringkasan Saldo Kas">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Saldo Kas Bersih
            </div>
            <div
              className="font-mono-tabular mt-2 text-2xl font-bold tracking-tight"
              style={{ color: 'var(--accent-color)' }}
            >
              {formatRupiah(saldoAkhir)}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Selisih otomatis masuk & keluar
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Uang Masuk
            </div>
            <div className="font-mono-tabular mt-2 text-2xl font-bold tracking-tight text-emerald-700 dark:text-emerald-400">
              {formatRupiah(totalMasuk)}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {state.transactions.filter((t) => t.type === 'masuk').length} transaksi pemasukan
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Uang Keluar
            </div>
            <div className="font-mono-tabular mt-2 text-2xl font-bold tracking-tight text-red-700 dark:text-red-400">
              {formatRupiah(totalKeluar)}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {state.transactions.filter((t) => t.type === 'keluar').length} transaksi pengeluaran
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Anggota Komunitas
            </div>
            <div className="font-mono-tabular mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {state.members.length} Orang
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Iuran standar {formatRupiah(state.settings.monthlyDueAmount)}/bln
            </div>
          </div>
        </div>
      </section>

      {/* Large & Clear Menu Icons Grid */}
      <section aria-labelledby="menu-utama-heading">
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h1
              id="menu-utama-heading"
              className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl"
            >
              Menu Utama {state.settings.communityName}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Pilih ikon menu di bawah ini untuk mengelola anggota, buku kas, rekening, iuran bulanan, dan pengaturan.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {menuTiles.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
              >
                <div>
                  <div className="flex items-start justify-between gap-4">
                    <div
                      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-white shadow-xs transition-transform duration-150 group-hover:scale-105"
                      style={{ backgroundColor: 'var(--accent-color)' }}
                    >
                      <Icon className="h-8 w-8 stroke-[2]" />
                    </div>
                    <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 transition-colors group-hover:text-slate-900 dark:text-slate-400 dark:group-hover:text-slate-100">
                      Buka Menu
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>

                  <h2 className="mt-5 text-xl font-bold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {item.subtitle}
                  </p>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.detail}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Cashbook Activity */}
      <section aria-labelledby="aktivitas-terbaru-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2
            id="aktivitas-terbaru-heading"
            className="text-base font-bold text-slate-900 dark:text-slate-100"
          >
            Aktivitas Buku Kas Terbaru
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('cashbook')}
            className="text-xs font-semibold hover:underline"
            style={{ color: 'var(--accent-color)' }}
          >
            Lihat Tabel Excel Lengkap
          </button>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Keterangan</th>
                <th className="px-4 py-3">Metode</th>
                <th className="px-4 py-3 text-right">Uang Masuk</th>
                <th className="px-4 py-3 text-right">Uang Keluar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentTransactions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                    Belum ada transaksi di buku kas.
                  </td>
                </tr>
              ) : (
                recentTransactions.map((trx) => (
                  <tr
                    key={trx.id}
                    className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="font-mono-tabular whitespace-nowrap px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      {formatTanggalIndonesia(trx.date)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                      <div>{trx.description}</div>
                      <div className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        {trx.category} · {trx.refNo || '-'}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {trx.paymentMethod}
                    </td>
                    <td className="font-mono-tabular whitespace-nowrap px-4 py-3 text-right font-semibold text-emerald-700 dark:text-emerald-400">
                      {trx.type === 'masuk' ? formatRupiah(trx.amount) : '—'}
                    </td>
                    <td className="font-mono-tabular whitespace-nowrap px-4 py-3 text-right font-semibold text-red-700 dark:text-red-400">
                      {trx.type === 'keluar' ? formatRupiah(trx.amount) : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
