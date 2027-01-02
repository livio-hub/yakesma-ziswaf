import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { isBootstrapAdminProfile } from '../lib/constants';
import { normalizeRelawanId, parseRelawanIdentityFile } from '../lib/relawanImport';
import {
  deleteRelawanIdentity,
  importRelawanIdentitiesBatch,
  setAdminRelawanNameAccess,
  upsertRelawanIdentity,
} from '../lib/dataService';

export default function AdminRelawanNamesSection({
  profile,
  users = [],
  relawanIdentities = [],
  showToast,
}) {
  const fileInputRef = useRef(null);
  const isOwner = isBootstrapAdminProfile(profile);

  const [expanded, setExpanded] = useState(true);
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(30);

  // Manual upsert form (Owner only)
  const [form, setForm] = useState({ relawanId: '', realName: '', note: '' });
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState('');

  // Excel import preview (Owner only)
  const [importPreview, setImportPreview] = useState(null);
  const [importing, setImporting] = useState(false);

  // Admin access toggle state (Owner only)
  const [togglingUid, setTogglingUid] = useState('');
  const [deletingId, setDeletingId] = useState('');

  const identityMap = useMemo(() => {
    const map = new Map();
    relawanIdentities.forEach((x) => map.set(x.relawanId, x));
    return map;
  }, [relawanIdentities]);

  const otherAdmins = useMemo(
    () =>
      users.filter(
        (u) =>
          u.role === 'admin' &&
          u.active !== false &&
          !isBootstrapAdminProfile(u)
      ),
    [users]
  );

  const authorizedAdminsCount = useMemo(
    () => otherAdmins.filter((u) => u.canViewRelawanNames === true).length,
    [otherAdmins]
  );

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return relawanIdentities;
    return relawanIdentities.filter(
      (x) =>
        String(x.relawanId || '').toLowerCase().includes(q) ||
        String(x.realName || '').toLowerCase().includes(q) ||
        String(x.note || '').toLowerCase().includes(q)
    );
  }, [relawanIdentities, search]);

  const handleToggleAdminAccess = async (adm) => {
    setTogglingUid(adm.uid);
    try {
      const next = await setAdminRelawanNameAccess(adm, !adm.canViewRelawanNames, profile);
      showToast(
        next
          ? `Akses lihat nama asli ID Relawan diberikan kepada ${adm.name || adm.email}.`
          : `Akses lihat nama asli ID Relawan dicabut dari ${adm.name || adm.email}.`
      );
    } catch (err) {
      showToast(`Gagal mengubah izin: ${err.message}`);
    } finally {
      setTogglingUid('');
    }
  };

  const handleSaveManual = async (e) => {
    e.preventDefault();
    setFormError('');
    setSavingForm(true);
    try {
      const res = await upsertRelawanIdentity(form, relawanIdentities, profile);
      showToast(
        res.updated
          ? `Nama asli untuk ID ${res.relawanId} berhasil diperbarui.`
          : `Nama asli untuk ID ${res.relawanId} berhasil ditambahkan.`
      );
      setForm({ relawanId: '', realName: '', note: '' });
    } catch (err) {
      setFormError(err.message || 'Gagal menyimpan nama asli ID Relawan.');
    } finally {
      setSavingForm(false);
    }
  };

  const handleFilePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError('');
    try {
      const parsed = await parseRelawanIdentityFile(file);
      if (!parsed.entries.length) {
        setFormError(
          'Tidak ditemukan pasangan kolom ID Relawan dan Nama di file tersebut. Pastikan ada kolom "ID" dan "Nama".'
        );
        setImportPreview(null);
      } else {
        const newCount = parsed.entries.filter((en) => !identityMap.has(en.relawanId)).length;
        setImportPreview({
          fileName: file.name,
          sheetName: parsed.sheetName,
          entries: parsed.entries,
          newCount,
          updateCount: parsed.entries.length - newCount,
          duplicateCount: parsed.duplicateCount,
          invalidCount: parsed.invalidCount,
          missingNameCount: parsed.missingNameCount,
        });
      }
    } catch (err) {
      setFormError(`Gagal membaca file Excel/CSV: ${err.message}`);
      setImportPreview(null);
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview?.entries?.length) return;
    setImporting(true);
    try {
      const res = await importRelawanIdentitiesBatch(
        importPreview.entries,
        relawanIdentities,
        profile
      );
      showToast(
        `Impor nama asli selesai: ${res.added} ID baru, ${res.updated} ID diperbarui.`
      );
      setImportPreview(null);
    } catch (err) {
      showToast(`Gagal mengimpor nama asli: ${err.message}`);
    } finally {
      setImporting(false);
    }
  };

  const handleDelete = async (relawanId) => {
    setDeletingId(relawanId);
    try {
      await deleteRelawanIdentity(relawanId, profile);
      showToast(`Nama asli untuk ID ${relawanId} dihapus.`);
    } catch (err) {
      showToast(`Gagal menghapus: ${err.message}`);
    } finally {
      setDeletingId('');
    }
  };

  return (
    <div className="bg-white border-2 border-indigo-200 rounded-2xl overflow-hidden shadow-xs">
      {/* Header */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 py-3.5 bg-indigo-50/80 border-b border-indigo-200 flex items-center justify-between gap-2 text-left hover:bg-indigo-50 transition"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white grid place-items-center shrink-0">
            <Lock className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-sm text-indigo-950">
                Direktori Nama Asli ID Relawan ({relawanIdentities.length})
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white">
                {isOwner ? 'Pemilik Utama · Kelola & Akses' : 'Akses Khusus Baca Saja'}
              </span>
            </div>
            <div className="text-[11px] text-indigo-800 truncate">
              Terlindungi di server — hanya terlihat oleh Admin Livio
              {authorizedAdminsCount > 0 ? ` + ${authorizedAdminsCount} Admin terpilih` : ' & Admin terpilih'}
            </div>
          </div>
        </div>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-indigo-700 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-indigo-700 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="p-4 space-y-4">
          {/* Owner-only: Admin Access Control Panel */}
          {isOwner && (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                <div>
                  <div className="font-bold text-xs text-slate-900">
                    Pengaturan Admin yang Diizinkan Melihat Nama Asli
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Admin lain yang tidak dicentang tidak dapat melihat daftar ini (diblokir langsung di Firestore Rules).
                  </div>
                </div>
              </div>

              {otherAdmins.length === 0 ? (
                <div className="text-xs text-slate-500 bg-white border border-dashed border-slate-200 rounded-xl p-3">
                  Belum ada akun Admin lain selain Anda. Jika nanti Anda mengangkat Admin baru, tombol izin lihat nama asli otomatis muncul di sini.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  {otherAdmins.map((adm) => {
                    const allowed = adm.canViewRelawanNames === true;
                    const busy = togglingUid === adm.uid;
                    return (
                      <div
                        key={adm.uid}
                        className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">{adm.name}</div>
                          <div className="text-[11px] text-slate-500 truncate">{adm.email}</div>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggleAdminAccess(adm)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold border transition disabled:opacity-50 ${
                            allowed
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                              : 'bg-slate-50 text-slate-600 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {allowed ? (
                            <>
                              <Eye className="w-3.5 h-3.5" /> Diizinkan Lihat Nama
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3.5 h-3.5" /> Tidak Diizinkan
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Owner-only: Excel Import + Manual Upsert */}
          {isOwner && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-800">
                  Tambah / Impor Nama Asli per ID Relawan
                </div>
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.csv,.txt"
                    onChange={handleFilePick}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-600 text-indigo-700 hover:bg-indigo-50 text-xs font-semibold transition"
                  >
                    <Upload className="w-3.5 h-3.5" /> Import Excel ID & Nama (.xlsx / .csv)
                  </button>
                </div>
              </div>

              {importPreview && (
                <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="w-4 h-4 text-indigo-700 shrink-0" />
                      <div>
                        <div className="font-bold text-indigo-950">
                          Siap Impor: {importPreview.fileName} (sheet: {importPreview.sheetName})
                        </div>
                        <div className="text-indigo-800 mt-0.5">
                          Terbaca <b>{importPreview.entries.length} pasangan ID & Nama</b> ·{' '}
                          <b>{importPreview.newCount} baru</b> ·{' '}
                          <b>{importPreview.updateCount} diperbarui</b>
                          {importPreview.missingNameCount > 0
                            ? ` · ${importPreview.missingNameCount} baris tanpa nama dilewati`
                            : ''}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setImportPreview(null)}
                      className="p-1 text-indigo-700 hover:bg-indigo-100 rounded-lg"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="max-h-36 overflow-y-auto bg-white rounded-xl border border-indigo-200 divide-y divide-slate-100">
                    {importPreview.entries.slice(0, 15).map((en) => (
                      <div key={en.relawanId} className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono font-bold text-indigo-900">{en.relawanId}</span>
                        <span className="text-slate-700 truncate">{en.realName}</span>
                      </div>
                    ))}
                    {importPreview.entries.length > 15 && (
                      <div className="px-3 py-1.5 text-[11px] text-indigo-700 font-semibold text-center">
                        +{importPreview.entries.length - 15} pasangan lainnya...
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={importing}
                      onClick={handleConfirmImport}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {importing
                        ? 'Menyimpan ke Server...'
                        : `Simpan ${importPreview.entries.length} Nama Asli`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportPreview(null)}
                      className="px-3 py-2 rounded-xl border border-indigo-300 text-indigo-800 font-semibold"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}

              <form onSubmit={handleSaveManual} className="grid sm:grid-cols-[130px_1fr_1fr_auto] gap-2 items-end">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-1">ID Relawan *</label>
                  <input
                    type="text"
                    value={form.relawanId}
                    onChange={(e) => setForm((p) => ({ ...p, relawanId: e.target.value.toUpperCase() }))}
                    placeholder="AAS01"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono uppercase focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-1">Nama Asli Relawan *</label>
                  <input
                    type="text"
                    value={form.realName}
                    onChange={(e) => setForm((p) => ({ ...p, realName: e.target.value }))}
                    placeholder="Nama lengkap sesuai data"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-1">Catatan (opsional)</label>
                  <input
                    type="text"
                    value={form.note}
                    onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))}
                    placeholder="Misal: Tim Pangkal Pinang"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingForm || !normalizeRelawanId(form.relawanId) || !form.realName.trim()}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {savingForm ? 'Menyimpan...' : identityMap.has(normalizeRelawanId(form.relawanId)) ? 'Perbarui' : 'Simpan'}
                </button>
              </form>

              {formError && (
                <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                  {formError}
                </div>
              )}
            </div>
          )}

          {/* Directory List (visible to Owner + Authorized Admins) */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setVisibleCount(30);
                }}
                placeholder="Cari kode ID atau nama asli relawan..."
                className="w-full rounded-xl border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-indigo-600"
              />
            </div>

            {filteredList.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-500">
                {relawanIdentities.length === 0
                  ? isOwner
                    ? 'Belum ada data nama asli ID Relawan. Unggah file Excel (.xlsx/.csv) atau tambah manual di atas.'
                    : 'Belum ada data nama asli ID Relawan yang diunggah oleh Pemilik Utama.'
                  : 'Tidak ada ID atau nama asli yang cocok dengan pencarian.'}
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                  {filteredList.slice(0, visibleCount).map((item) => (
                    <div
                      key={item.relawanId}
                      className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50"
                    >
                      <div className="min-w-0 flex items-center gap-2.5">
                        <span className="font-mono font-bold text-xs px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 shrink-0">
                          {item.relawanId}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {item.realName}
                          </div>
                          {item.note && (
                            <div className="text-[11px] text-slate-500 truncate">{item.note}</div>
                          )}
                        </div>
                      </div>
                      {isOwner && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setForm({
                                relawanId: item.relawanId,
                                realName: item.realName,
                                note: item.note || '',
                              })
                            }
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50"
                            title="Ubah nama"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === item.relawanId}
                            onClick={() => handleDelete(item.relawanId)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                            title="Hapus nama"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                {filteredList.length > visibleCount && (
                  <div className="p-2 border-t border-slate-100 text-center bg-slate-50">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((c) => c + 50)}
                      className="text-xs font-semibold text-indigo-700 hover:underline"
                    >
                      Tampilkan lebih banyak ({filteredList.length - visibleCount} tersisa)
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
