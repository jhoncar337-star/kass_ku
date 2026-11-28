import React, { useState } from 'react';
import {
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { Member } from '../types/kas';
import { buildWhatsAppUrl, normalizeWhatsAppNumber } from '../utils/formatters';
import { MAX_PHOTO_FILE_BYTES, readFileAsDataUrl } from '../utils/idbStorage';
import { ConfirmDialog } from './ConfirmDialog';

interface MembersViewProps {
  members: Member[];
  communityName: string;
  onAddMember: (member: Omit<Member, 'id'>) => void;
  onUpdateMember: (member: Member) => void;
  onDeleteMember: (memberId: string) => void;
}

const DEFAULT_AVATAR = '/src/assets/images/avatar_member_1_1795864215344.jpg';

export const MembersView: React.FC<MembersViewProps> = ({
  members,
  communityName,
  onAddMember,
  onUpdateMember,
  onDeleteMember,
}) => {
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null);

  const [name, setName] = useState('');
  const [role, setRole] = useState('Anggota Aktif');
  const [address, setAddress] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [photoUrl, setPhotoUrl] = useState(DEFAULT_AVATAR);
  const [photoError, setPhotoError] = useState('');

  const filteredMembers = members.filter((m) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      m.name.toLowerCase().includes(q) ||
      m.address.toLowerCase().includes(q) ||
      m.whatsapp.toLowerCase().includes(q) ||
      m.role.toLowerCase().includes(q)
    );
  });

  const openCreateModal = () => {
    setEditingMember(null);
    setName('');
    setRole('Anggota Aktif');
    setAddress('');
    setWhatsapp('');
    setPhotoUrl(DEFAULT_AVATAR);
    setPhotoError('');
    setFormOpen(true);
  };

  const openEditModal = (m: Member) => {
    setEditingMember(m);
    setName(m.name);
    setRole(m.role || 'Anggota Aktif');
    setAddress(m.address);
    setWhatsapp(m.whatsapp);
    setPhotoUrl(m.photoUrl || DEFAULT_AVATAR);
    setPhotoError('');
    setFormOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError('');
    if (!file.type.startsWith('image/')) {
      setPhotoError('File harus berupa gambar (JPG, PNG, WEBP).');
      return;
    }
    if (file.size > MAX_PHOTO_FILE_BYTES) {
      setPhotoError('Ukuran foto maksimal 10 MB.');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setPhotoUrl(dataUrl);
    } catch {
      setPhotoError('Gagal membaca foto dari perangkat.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !whatsapp.trim()) return;

    if (editingMember) {
      onUpdateMember({
        ...editingMember,
        name: name.trim(),
        role: role.trim() || 'Anggota Aktif',
        address: address.trim(),
        whatsapp: whatsapp.trim(),
        photoUrl: photoUrl || DEFAULT_AVATAR,
      });
    } else {
      onAddMember({
        name: name.trim(),
        role: role.trim() || 'Anggota Aktif',
        address: address.trim(),
        whatsapp: whatsapp.trim(),
        photoUrl: photoUrl || DEFAULT_AVATAR,
        joinedAt: new Date().toISOString().slice(0, 10),
      });
    }
    setFormOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">
            Daftar Anggota
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Data nama, foto diri, alamat, dan nomor WhatsApp aktif yang bisa langsung diklik untuk menghubungi anggota.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          style={{ backgroundColor: 'var(--accent-color)' }}
          className="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
        >
          <UserPlus className="h-4 w-4" />
          Tambah Anggota
        </button>
      </div>

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama, alamat, jabatan, atau no WhatsApp..."
          className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
      </div>

      {/* Members Grid */}
      {filteredMembers.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
            {members.length === 0
              ? 'Belum ada data anggota. Klik "Tambah Anggota" untuk memulai.'
              : 'Tidak ada anggota yang cocok dengan pencarian Anda.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filteredMembers.map((member) => {
            const waUrl = buildWhatsAppUrl(
              member.whatsapp,
              `Halo ${member.name}, pesan dari pengurus ${communityName}.`
            );
            const normalizedWa = normalizeWhatsAppNumber(member.whatsapp);

            return (
              <div
                key={member.id}
                className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
              >
                <div className="p-5">
                  <div className="flex items-start gap-4">
                    <img
                      src={member.photoUrl || DEFAULT_AVATAR}
                      alt={`Foto diri ${member.name}`}
                      referrerPolicy="no-referrer"
                      className="h-20 w-20 shrink-0 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
                    />
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-lg font-bold text-slate-900 dark:text-slate-100">
                        {member.name}
                      </h2>
                      <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                        {member.role || 'Anggota Aktif'} · Bergabung {member.joinedAt}
                      </p>

                      <div className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{member.address || 'Alamat belum diisi'}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer Actions: Clickable WhatsApp + Edit/Delete */}
                <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/80 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/40">
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
                    title={`Buka WhatsApp ${member.whatsapp} (+${normalizedWa})`}
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>{member.whatsapp}</span>
                  </a>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(member)}
                      className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      title="Edit data anggota"
                      aria-label={`Edit ${member.name}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(member)}
                      className="rounded-lg border border-slate-200 bg-white p-2 text-red-600 transition-colors hover:bg-red-50 dark:border-slate-700 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950/50"
                      title="Hapus anggota"
                      aria-label={`Hapus ${member.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Member Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {editingMember ? 'Edit Data Anggota' : 'Tambah Anggota Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {/* Photo Upload Preview */}
              <div className="flex items-center gap-4">
                <img
                  src={photoUrl || DEFAULT_AVATAR}
                  alt="Preview foto diri"
                  referrerPolicy="no-referrer"
                  className="h-20 w-20 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
                />
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Foto Diri Anggota
                  </label>
                  <label className="mt-1.5 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <Upload className="h-3.5 w-3.5" />
                    Unggah Foto Diri
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="sr-only"
                    />
                  </label>
                  {photoError && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">{photoError}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Nama Lengkap *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Raka Pratama"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Jabatan / Status
                  </label>
                  <input
                    type="text"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="Anggota Aktif"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  No. WhatsApp *
                </label>
                <input
                  type="tel"
                  required
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="081234567890"
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Nomor otomatis terhubung ke link WhatsApp (wa.me).
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Alamat Lengkap
                </label>
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Jl. Siliwangi No. 45, Bandung"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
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
                  {editingMember ? 'Simpan Perubahan' : 'Simpan Anggota'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus anggota "${deleteTarget?.name || ''}"?`}
        description="Data profil anggota ini akan dihapus dari daftar anggota. Riwayat transaksi buku kas yang sudah tercatat tetap tersimpan."
        confirmLabel="Hapus Anggota"
        destructive
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteMember(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
