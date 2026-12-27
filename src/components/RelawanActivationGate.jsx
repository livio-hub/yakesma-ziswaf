import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Edit3,
  HeartHandshake,
  LogOut,
  Send,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { SALIMAH_PD_LIST, STATUS_META, fmtDate, fmtDateTime, rp } from '../lib/constants';
import { normalizeRelawanId } from '../lib/relawanImport';
import { submitRelawanIdRequest } from '../lib/dataService';

export default function RelawanActivationGate({
  profile,
  settings,
  personalDonorDonations = [],
  onOpenDetail,
  onLogout,
  showToast,
}) {
  const isPending = profile.idStatus === 'pending_approval';
  const [editingPending, setEditingPending] = useState(false);

  const [hasExistingId, setHasExistingId] = useState(
    profile.requestedAmilId ? true : !profile.requestNote?.includes('Relawan baru')
  );
  const [name, setName] = useState(profile.name || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [manualId, setManualId] = useState(profile.requestedAmilId || '');
  const [proda, setProda] = useState(
    profile.requestedProda || settings?.prodaList?.[0]?.name || 'Pangkalpinang'
  );
  const [cluster, setCluster] = useState(profile.requestedCluster || profile.cluster || 'Umum');
  const [salimahPd, setSalimahPd] = useState(
    profile.requestedSalimahPd || profile.salimahPd || SALIMAH_PD_LIST[0]
  );
  const [note, setNote] = useState(
    profile.requestNote && !profile.requestNote.startsWith('Ditolak Admin:')
      ? profile.requestNote
      : ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const rejectionBanner =
    profile.idStatus === 'unclaimed' && profile.requestNote?.startsWith('Ditolak Admin:')
      ? profile.requestNote
      : '';

  const showForm = !isPending || editingPending;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const cleanedId = hasExistingId ? normalizeRelawanId(manualId) : '';
    if (hasExistingId && cleanedId.length < 2) {
      setError('Ketik ID Relawan Anda (minimal 2 karakter, contoh: AAS01), atau pilih opsi "Relawan baru / belum punya ID".');
      return;
    }

    setSubmitting(true);
    try {
      const finalNote = hasExistingId
        ? note.trim()
        : (note.trim() || 'Relawan baru — belum memiliki ID di daftar Excel');
      await submitRelawanIdRequest(profile.uid, {
        name,
        phone,
        requestedAmilId: cleanedId,
        requestedProda: proda,
        requestedCluster: cluster,
        requestedSalimahPd: cluster === 'Salimah' ? salimahPd : '',
        requestNote: finalNote,
      });
      setEditingPending(false);
      showToast('Pengajuan aktivasi ID Relawan terkirim ke Admin.');
    } catch (err) {
      setError(err.message || 'Gagal mengirim pengajuan aktivasi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-bold grid place-items-center text-sm shrink-0">
              P
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm text-slate-900 truncate">Panziswil Babel</div>
              <div className="text-[11px] text-slate-500 truncate">{profile.email}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            <LogOut className="w-3.5 h-3.5" /> Keluar
          </button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-5">
        {/* Main Activation Card */}
        <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-11 h-11 rounded-2xl grid place-items-center shrink-0 ${
                isPending && !editingPending
                  ? 'bg-amber-50 text-amber-600 border border-amber-200'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              }`}
            >
              {isPending && !editingPending ? (
                <Clock className="w-5 h-5" />
              ) : (
                <UserCheck className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-lg text-slate-900">
                {isPending && !editingPending
                  ? 'Menunggu Persetujuan Admin'
                  : 'Aktivasi Akun Relawan Zakat'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">
                {isPending && !editingPending
                  ? 'Pengajuan tautan ID Relawan Anda sudah masuk ke Admin Panziswil Babel. Begitu disetujui, halaman laporan langsung aktif otomatis.'
                  : 'Tautkan akun Google Anda dengan ID Relawan cukup 1 kali saja. Untuk login berikutnya sistem akan otomatis mengenali ID Anda.'}
              </p>
            </div>
          </div>

          {rejectionBanner && (
            <div
              role="alert"
              className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <div>
                <div className="font-bold">Pengajuan Sebelumnya Ditolak</div>
                <div className="mt-0.5">{rejectionBanner}</div>
              </div>
            </div>
          )}

          {!showForm ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 space-y-2 text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Nama Lengkap</span>
                  <span className="font-bold text-slate-900">{profile.name}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Email Google</span>
                  <span className="font-medium text-slate-800 truncate">{profile.email}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">ID Relawan Diajukan</span>
                  <span className="font-mono font-bold text-amber-900">
                    {profile.requestedAmilId || 'Relawan baru (belum punya ID)'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Wilayah Tugas (Proda)</span>
                  <span className="font-semibold text-slate-900">{profile.requestedProda || '-'}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Klaster Relawan</span>
                  <span className="font-semibold text-slate-900">
                    {profile.requestedCluster === 'Salimah'
                      ? `Salimah (${profile.requestedSalimahPd || '-'})`
                      : 'Umum'}
                  </span>
                </div>
                {profile.requestNote && (
                  <div className="pt-1 border-t border-amber-200/70 text-xs text-amber-900">
                    Catatan: {profile.requestNote}
                  </div>
                )}
                {profile.requestedAt && (
                  <div className="text-[11px] text-slate-500">
                    Diajukan pada {fmtDateTime(profile.requestedAt)}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500 inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Halaman otomatis terbuka begitu Admin menyetujui.
                </span>
                <button
                  type="button"
                  onClick={() => setEditingPending(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Ubah Pengajuan
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Toggle: Punya ID vs Relawan Baru */}
              <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-2xl text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setHasExistingId(true);
                    setError('');
                  }}
                  className={`py-2.5 px-3 rounded-xl transition ${
                    hasExistingId
                      ? 'bg-white text-emerald-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  Sudah Punya ID Relawan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHasExistingId(false);
                    setError('');
                  }}
                  className={`py-2.5 px-3 rounded-xl transition ${
                    !hasExistingId
                      ? 'bg-white text-emerald-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  Relawan Baru / Belum Ada ID
                </button>
              </div>

              {hasExistingId ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ID Relawan <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={manualId}
                    onChange={(e) => setManualId(e.target.value.toUpperCase())}
                    placeholder="Ketik ID Relawan Anda, contoh: AAS01"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono font-semibold uppercase tracking-wide focus:outline-none focus:border-emerald-600"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Ketik manual sesuai kode ID Relawan yang dibagikan koordinator/pengurus (tanpa spasi).
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl bg-sky-50 border border-sky-200 p-3.5 text-xs text-sky-900">
                  Belum terdaftar di daftar ID sebelumnya? Tidak masalah — lengkapi nama dan wilayah Proda di bawah ini, lalu Admin akan membuatkan ID Relawan resmi untuk Anda saat menyetujui.
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Lengkap <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nama lengkap Anda"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Wilayah Tugas (Proda) <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={proda}
                    onChange={(e) => setProda(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-600"
                  >
                    {(settings?.prodaList || []).map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Klaster Relawan
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { val: 'Umum', title: 'Umum (Reguler)', desc: 'Rekening BSI Yakesma' },
                    { val: 'Salimah', title: 'Anggota Salimah', desc: 'Rekening BSI Yakesma Babel' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setCluster(opt.val)}
                      className={`p-2.5 rounded-xl border text-left transition ${
                        cluster === opt.val
                          ? opt.val === 'Salimah'
                            ? 'border-fuchsia-500 bg-fuchsia-50 text-fuchsia-900'
                            : 'border-emerald-600 bg-emerald-50 text-emerald-900'
                          : 'border-slate-200 bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="text-xs font-bold">{opt.title}</div>
                      <div className="text-[11px] opacity-80">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {cluster === 'Salimah' && (
                <div>
                  <label className="block text-xs font-semibold text-fuchsia-800 mb-1">
                    Salimah Bangka Belitung/PD <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={salimahPd}
                    onChange={(e) => setSalimahPd(e.target.value)}
                    className="w-full rounded-xl border border-fuchsia-300 bg-fuchsia-50/40 px-3 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:border-fuchsia-600"
                  >
                    {SALIMAH_PD_LIST.map((pd) => (
                      <option key={pd} value={pd}>
                        {pd}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    No. WhatsApp (opsional)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Catatan untuk Admin (opsional)
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={
                      hasExistingId
                        ? 'Misal: Relawan tim Pangkalpinang'
                        : 'Misal: Relawan baru utusan Koordinator Kab. Bangka'
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700"
                >
                  {error}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-xs disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  {submitting ? 'Mengirim Pengajuan...' : 'Kirim Pengajuan Aktivasi'}
                </button>
                {editingPending && (
                  <button
                    type="button"
                    onClick={() => setEditingPending(false)}
                    className="px-4 py-3 rounded-xl border border-slate-300 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>
          )}
        </section>

        {/* Personal Donor Receipts — Always Accessible for Donors */}
        <section className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 grid place-items-center shrink-0">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-sm text-slate-900">
                Masuk sebagai Donatur? Riwayat Donasi Anda ({personalDonorDonations.length})
              </h2>
              <p className="text-xs text-slate-500">
                Transaksi yang tercatat dengan email <b>{profile.email}</b> dapat langsung dipantau di sini tanpa perlu aktivasi Relawan.
              </p>
            </div>
          </div>

          {personalDonorDonations.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-4 text-xs text-slate-500 text-center">
              Belum ada donasi yang tertaut ke email {profile.email}.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
              {personalDonorDonations.map((d) => {
                const st = STATUS_META[d.status] || STATUS_META.pending;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onOpenDetail?.(d)}
                    className="w-full text-left px-4 py-3 hover:bg-slate-50 flex items-center justify-between gap-3 transition"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-slate-700">{d.regNo}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.badgeClass}`}>
                          {st.label}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {fmtDate(d.donationDate)} · {(d.items || []).map((i) => i.akad).join(', ')}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-sm text-slate-900 tabular-nums">{rp(d.totalAmount)}</div>
                      {d.status === 'verified' && (
                        <div className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> BSZ Siap
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
