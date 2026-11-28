import React, { useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import { AppSettings, Member, MonthlyDuePayment } from '../types/kas';
import { MONTHS_ID } from '../data/initialData';
import {
  formatRupiah,
  formatTanggalIndonesia,
  terbilangRupiah,
} from '../utils/formatters';

interface ReceiptModalProps {
  open: boolean;
  payment: MonthlyDuePayment | null;
  member: Member | null;
  settings: AppSettings;
  onClose: () => void;
}

export const RedLunasStampSvg: React.FC<{ dateLabel: string }> = ({ dateLabel }) => {
  return (
    <svg
      viewBox="0 0 220 220"
      className="h-36 w-36 select-none sm:h-40 sm:w-40"
      style={{ transform: 'rotate(-11deg)' }}
      aria-label="Cap Stempel Lingkaran Merah SRS Siliwangi Riders Squad Lunas"
    >
      <defs>
        <path
          id="srsTopArc"
          d="M 32,110 A 78,78 0 1,1 188,110"
          fill="none"
        />
        <path
          id="srsBottomArc"
          d="M 188,110 A 78,78 0 1,1 32,110"
          fill="none"
        />
      </defs>

      {/* Outer concentric red stamp rings */}
      <circle
        cx="110"
        cy="110"
        r="102"
        fill="rgba(220, 38, 38, 0.04)"
        stroke="#dc2626"
        strokeWidth="4.5"
      />
      <circle
        cx="110"
        cy="110"
        r="94"
        fill="none"
        stroke="#dc2626"
        strokeWidth="1.5"
      />
      <circle
        cx="110"
        cy="110"
        r="60"
        fill="none"
        stroke="#dc2626"
        strokeWidth="2"
      />

      {/* Curved outer ring text */}
      <text
        fill="#dc2626"
        fontSize="12.2"
        fontWeight="800"
        letterSpacing="1.6"
        fontFamily="Barlow Condensed, Plus Jakarta Sans, sans-serif"
      >
        <textPath href="#srsTopArc" startOffset="50%" textAnchor="middle">
          ★ SRS SILIWANGI RIDERS SQUAD ★
        </textPath>
      </text>

      <text
        fill="#dc2626"
        fontSize="11.5"
        fontWeight="700"
        letterSpacing="2.2"
        fontFamily="Barlow Condensed, Plus Jakarta Sans, sans-serif"
      >
        <textPath href="#srsBottomArc" startOffset="50%" textAnchor="middle">
          KAS RESMI KOMUNITAS · LUNAS
        </textPath>
      </text>

      {/* Center LUNAS banner */}
      <rect
        x="24"
        y="85"
        width="172"
        height="48"
        rx="6"
        fill="#ffffff"
        fillOpacity="0.92"
        stroke="#dc2626"
        strokeWidth="3"
      />
      <text
        x="110"
        y="112"
        textAnchor="middle"
        fill="#dc2626"
        fontSize="29"
        fontWeight="900"
        letterSpacing="4"
        fontFamily="Barlow Condensed, Plus Jakarta Sans, sans-serif"
      >
        LUNAS
      </text>
      <text
        x="110"
        y="127"
        textAnchor="middle"
        fill="#dc2626"
        fontSize="9.5"
        fontWeight="700"
        letterSpacing="1"
        fontFamily="JetBrains Mono, monospace"
      >
        {dateLabel}
      </text>
    </svg>
  );
};

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  open,
  payment,
  member,
  settings,
  onClose,
}) => {
  const [downloading, setDownloading] = useState(false);

  if (!open || !payment || !member) return null;

  const monthName = MONTHS_ID[payment.month - 1] || `Bulan ${payment.month}`;
  const paidDateText = formatTanggalIndonesia(payment.paidAt);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPng = async () => {
    setDownloading(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1000;
      canvas.height = 680;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // White receipt card background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Outer border
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3;
      ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

      // Header accent bar
      ctx.fillStyle = settings.customAccentHex || '#b91c1c';
      ctx.fillRect(24, 24, canvas.width - 48, 12);

      // Header text
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText(settings.communityName || 'UANG KAS SRS', 60, 92);

      ctx.fillStyle = '#475569';
      ctx.font = '600 17px sans-serif';
      ctx.fillText(settings.communityTagline || 'Siliwangi Riders Squad', 60, 120);

      // Right receipt label
      ctx.textAlign = 'right';
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('KUITANSI PEMBAYARAN KAS', 940, 88);
      ctx.fillStyle = '#475569';
      ctx.font = '600 16px monospace';
      ctx.fillText(`No: ${payment.receiptNo}`, 940, 118);
      ctx.textAlign = 'left';

      // Divider
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(60, 146);
      ctx.lineTo(940, 146);
      ctx.stroke();

      // Rows
      const rows = [
        ['Telah Terima Dari', member.name],
        ['Alamat / Jabatan', `${member.address || '-'} (${member.role || 'Anggota'})`],
        ['Untuk Pembayaran', `Iuran Kas Bulan ${monthName} ${payment.year}`],
        ['Metode Pembayaran', payment.paymentMethod],
        ['Tanggal Pembayaran', `${paidDateText} (${payment.paidAt.split(' ')[1] || 'WIB'})`],
        ['Terbilang', terbilangRupiah(payment.amount)],
      ];

      let y = 196;
      rows.forEach(([label, val]) => {
        ctx.fillStyle = '#64748b';
        ctx.font = '600 16px sans-serif';
        ctx.fillText(label, 60, y);

        ctx.fillStyle = '#0f172a';
        ctx.font = '600 18px sans-serif';
        ctx.fillText(`:  ${val}`, 270, y);
        y += 44;
      });

      // Amount box
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.fillRect(60, 470, 420, 86);
      ctx.strokeRect(60, 470, 420, 86);

      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('NOMINAL DIBAYARKAN', 82, 500);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 34px monospace';
      ctx.fillText(formatRupiah(payment.amount), 82, 538);

      // Draw circular red stamp on canvas
      ctx.save();
      ctx.translate(760, 485);
      ctx.rotate((-11 * Math.PI) / 180);

      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 108, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 98, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 62, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#dc2626';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SRS SILIWANGI RIDERS SQUAD', 0, -72);
      ctx.fillText('KAS KOMUNITAS RESMI', 0, 82);

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-94, -26, 188, 52);
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(-94, -26, 188, 52);

      ctx.fillStyle = '#dc2626';
      ctx.font = 'bold 32px sans-serif';
      ctx.fillText('LUNAS', 0, 8);
      ctx.font = 'bold 11px monospace';
      ctx.fillText(payment.paidAt.split(' ')[0], 0, 22);
      ctx.restore();

      // Footer
      ctx.fillStyle = '#64748b';
      ctx.font = '13px sans-serif';
      ctx.fillText(
        `Dicetak otomatis oleh ${settings.communityName} · Bukti pembayaran sah komunitas`,
        60,
        626
      );

      const link = document.createElement('a');
      link.download = `Struk-${payment.receiptNo}-${member.name.replace(/\s+/g, '_')}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Top Modal Controls (hidden on print) */}
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h3
              id="receipt-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Struk / Kuitansi Pembayaran Resmi
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {payment.receiptNo} · {member.name}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" />
              {downloading ? 'Menyimpan...' : 'Unduh PNG'}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              style={{ backgroundColor: 'var(--accent-color)' }}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
            >
              <Printer className="h-4 w-4" />
              Cetak Struk
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label="Tutup struk"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Kuitansi Document */}
        <div className="p-6">
          <div
            id="printable-receipt"
            className="relative overflow-hidden rounded-lg border border-slate-300 bg-white p-6 text-slate-900 shadow-xs sm:p-8"
          >
            {/* Top accent bar */}
            <div
              className="absolute inset-x-0 top-0 h-2"
              style={{ backgroundColor: 'var(--accent-color)' }}
            />

            {/* Header */}
            <div className="mt-1 flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3.5">
                <img
                  src={settings.logoUrl}
                  alt={settings.communityName}
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 rounded-lg border border-slate-200 object-cover"
                />
                <div>
                  <h4 className="font-display text-2xl font-bold tracking-wide text-slate-900">
                    {settings.communityName}
                  </h4>
                  <p className="text-xs font-medium text-slate-600">
                    {settings.communityTagline}
                  </p>
                </div>
              </div>
              <div className="sm:text-right">
                <div className="text-xs font-bold tracking-wider text-slate-500">
                  KUITANSI PEMBAYARAN KAS
                </div>
                <div className="font-mono-tabular mt-0.5 text-sm font-semibold text-slate-900">
                  {payment.receiptNo}
                </div>
                <div className="mt-0.5 text-xs text-slate-500">
                  {paidDateText} · {payment.paidAt.split(' ')[1] || ''}
                </div>
              </div>
            </div>

            {/* Body details */}
            <div className="mt-5 space-y-3 text-sm">
              <div className="grid grid-cols-1 gap-1 sm:grid-cols-3">
                <span className="font-medium text-slate-500">Telah Terima Dari</span>
                <span className="font-semibold text-slate-900 sm:col-span-2">
                  : {member.name} ({member.role || 'Anggota'})
                </span>
              </div>
              <div className="grid grid-cols-1 gap-1 sm:grid-cols-3">
                <span className="font-medium text-slate-500">Alamat</span>
                <span className="text-slate-800 sm:col-span-2">: {member.address || '-'}</span>
              </div>
              <div className="grid grid-cols-1 gap-1 sm:grid-cols-3">
                <span className="font-medium text-slate-500">Untuk Pembayaran</span>
                <span className="font-semibold text-slate-900 sm:col-span-2">
                  : Iuran Uang Kas Bulan {monthName} {payment.year}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-1 sm:grid-cols-3">
                <span className="font-medium text-slate-500">Metode Bayar</span>
                <span className="text-slate-800 sm:col-span-2">: {payment.paymentMethod}</span>
              </div>
              <div className="grid grid-cols-1 gap-1 sm:grid-cols-3">
                <span className="font-medium text-slate-500">Terbilang</span>
                <span className="italic text-slate-700 sm:col-span-2">
                  : {terbilangRupiah(payment.amount)}
                </span>
              </div>
              {payment.notes && (
                <div className="grid grid-cols-1 gap-1 sm:grid-cols-3">
                  <span className="font-medium text-slate-500">Catatan</span>
                  <span className="text-slate-700 sm:col-span-2">: {payment.notes}</span>
                </div>
              )}
            </div>

            {/* Bottom section: Nominal Box + Red Circular Stamp */}
            <div className="mt-7 flex flex-col items-start justify-between gap-6 border-t border-dashed border-slate-300 pt-6 sm:flex-row sm:items-center">
              <div className="w-full rounded-lg border border-slate-300 bg-slate-50 px-5 py-4 sm:w-auto sm:min-w-64">
                <div className="text-xs font-semibold text-slate-500">Jumlah Pembayaran</div>
                <div className="font-mono-tabular mt-1 text-2xl font-bold text-slate-900">
                  {formatRupiah(payment.amount)}
                </div>
              </div>

              <div className="flex w-full items-center justify-between gap-4 sm:w-auto sm:justify-end">
                <div className="text-left sm:text-right">
                  <div className="text-xs text-slate-500">Disahkan oleh Bendahara</div>
                  <div className="mt-1 text-sm font-semibold text-slate-900">
                    {settings.communityTagline}
                  </div>
                </div>
                <RedLunasStampSvg dateLabel={payment.paidAt.split(' ')[0]} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
