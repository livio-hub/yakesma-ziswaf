import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  Plus,
  Save,
  Shield,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  DEFAULT_AKAD_CATALOG,
  ROLE_META,
  SEGMENTS,
  evaluateTarget,
  fmtDateTime,
  rp,
} from '../lib/constants';
import { downloadCsvReport } from '../lib/csvParser';
import {
  deleteStaffInvite,
  saveAppSettings,
  updateUserByAdmin,
  upsertStaffInvite,
} from '../lib/dataService';
import BackupPanel from './BackupPanel';

export default function AdminPortal({
  activeTab,
  profile,
  settings,
  users,
  staffInvites = [],
  donors,
  donations,
  dbMutations,
  auditLogs,
  showToast,
}) {
  const [targetFilter, setTargetFilter] = useState('Semua');
  const [editingUser, setEditingUser] = useState(null);
  const [savingUser, setSavingUser] = useState(false);

  // Manual Add User / Invite state
  const [inviteForm, setInviteForm] = useState({
    email: '',
    name: '',
    role: 'keuangan',
    proda: 'Prowil',
    amilId: '',
  });
  const [savingInvite, setSavingInvite] = useState(false);
  const [inviteError, setInviteError] = useState('');

  // Master data state
  const [draft, setDraft] = useState(() => ({ ...settings }));
  const [newBank, setNewBank] = useState({ bank: '', accountNumber: '', accountHolder: 'YAKESMA Bangka Belitung' });
  const [newAkad, setNewAkad] = useState({ name: '', segment: 'Infak/Sedekah', defaultProgram: 'Umum' });
  const [savingSettings, setSavingSettings] = useState(false);

  const verifiedDonations = useMemo(
    () => donations.filter((d) => d.status === 'verified'),
    [donations]
  );

  const pendingCount = useMemo(
    () => donations.filter((d) => d.status === 'pending').length,
    [donations]
  );

  const totalVerified = useMemo(
    () => verifiedDonations.reduce((sum, d) => sum + (Number(d.totalAmount) || 0), 0),
    [verifiedDonations]
  );

  // Per Relawan Amil stats
  const amilStats = useMemo(() => {
    const relawanUsers = users.filter((u) => u.active !== false);
    return relawanUsers
      .map((u) => {
        const mine = verifiedDonations.filter((d) => d.amilUid === u.uid);
        const achieved = mine.reduce((s, d) => s + (Number(d.totalAmount) || 0), 0);
        const evalTarget = evaluateTarget(achieved, settings.targetAmount);
        return { user: u, achieved, txCount: mine.length, evalTarget };
      })
      .sort((a, b) => b.achieved - a.achieved);
  }, [users, verifiedDonations, settings.targetAmount]);

  // Per Proda (7 Kab/Kota + Prowil)
  const prodaStats = useMemo(() => {
    const list = (settings.prodaList || []).map((p) => {
      const sum = verifiedDonations
        .filter((d) => d.proda === p.name)
        .reduce((acc, d) => acc + (Number(d.totalAmount) || 0), 0);
      return { name: p.name, code: p.code, total: sum };
    });
    const max = Math.max(...list.map((x) => x.total), 1);
    return { list, max };
  }, [settings.prodaList, verifiedDonations]);

  // Per Segmen Akad
  const segmentStats = useMemo(() => {
    const keys = Object.keys(SEGMENTS);
    const list = keys.map((seg) => {
      const sum = verifiedDonations
        .flatMap((d) => d.items || [])
        .filter((it) => it.segment === seg)
        .reduce((acc, it) => acc + (Number(it.amount) || 0), 0);
      return { seg, total: sum };
    });
    const max = Math.max(...list.map((x) => x.total), 1);
    return { list, max };
  }, [verifiedDonations]);

  // Per Program
  const programStats = useMemo(() => {
    const list = (settings.programList || []).map((prog) => {
      const sum = verifiedDonations
        .flatMap((d) => d.items || [])
        .filter((it) => it.program === prog)
        .reduce((acc, it) => acc + (Number(it.amount) || 0), 0);
      return { program: prog, total: sum };
    });
    const max = Math.max(...list.map((x) => x.total), 1);
    return { list, max };
  }, [settings.programList, verifiedDonations]);

  const exportBySegment = () => {
    downloadCsvReport(
      'laporan_panziswil_babel_per_segmen_akad.csv',
      ['Segmen Akad', 'Total Terverifikasi (Rp)'],
      segmentStats.list.map((s) => [s.seg, s.total])
    );
    showToast('Laporan per Segmen Akad diunduh (CSV/Excel).');
  };

  const exportByProda = () => {
    downloadCsvReport(
      'laporan_panziswil_babel_per_kab_kota.csv',
      ['Wilayah / Proda', 'Kode', 'Total Terverifikasi (Rp)'],
      prodaStats.list.map((p) => [p.name, p.code, p.total])
    );
    showToast('Laporan per 7 Kab/Kota + Prowil diunduh.');
  };

  const exportByAmil = () => {
    downloadCsvReport(
      'laporan_panziswil_babel_target_relawan.csv',
      ['ID Amil', 'Nama Relawan', 'Proda', 'Jumlah Transaksi SAH', 'Perolehan (Rp)', 'Target (Rp)', 'Status Target', 'Keterangan'],
      amilStats.map((a) => [
        a.user.amilId,
        a.user.name,
        a.user.proda,
        a.txCount,
        a.achieved,
        settings.targetAmount,
        a.evalTarget.label,
        a.evalTarget.diffText,
      ])
    );
    showToast('Laporan Target Relawan Amil diunduh.');
  };

  const exportAllTransactions = () => {
    downloadCsvReport(
      'laporan_panziswil_babel_semua_transaksi.csv',
      [
        'No Registrasi',
        'No BSZ',
        'Tanggal',
        'Status',
        'Proda',
        'ID Amil',
        'Relawan',
        'Donatur',
        'Kategori',
        'No WA',
        'Metode',
        'Tujuan',
        'Rincian Akad',
        'Total (Rp)',
        'Verifikator',
      ],
      donations.map((d) => [
        d.regNo,
        d.bszNumber || '-',
        d.donationDate,
        d.status,
        d.proda,
        d.amilId,
        d.amilName,
        d.donorName,
        d.donorCategory,
        d.donorWa,
        d.paymentMethod,
        d.destinationAccount,
        (d.items || []).map((i) => `${i.akad}:${i.amount}`).join(' | '),
        d.totalAmount,
        d.verifiedByName || '-',
      ])
    );
    showToast('Seluruh data transaksi diunduh (CSV/Excel).');
  };

  const handleSaveUser = async () => {
    if (!editingUser) return;
    setSavingUser(true);
    try {
      await updateUserByAdmin(editingUser.raw, editingUser.form, profile);
      showToast(`Akun ${editingUser.raw.email} berhasil diperbarui.`);
      setEditingUser(null);
    } catch (err) {
      showToast(`Gagal mengubah akun: ${err.message}`);
    } finally {
      setSavingUser(false);
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      await saveAppSettings(draft, profile);
      showToast('Master Data berhasil disimpan.');
    } catch (err) {
      showToast(`Gagal menyimpan pengaturan: ${err.message}`);
    } finally {
      setSavingSettings(false);
    }
  };

  if (activeTab === 'dashboard') {
    const belumCnt = amilStats.filter((a) => a.evalTarget.key === 'belum').length;
    const capaiCnt = amilStats.filter((a) => a.evalTarget.key === 'capai').length;
    const lewatCnt = amilStats.filter((a) => a.evalTarget.key === 'lewat').length;

    return (
      <div className="space-y-4">
        <div className="rounded-3xl bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-700 text-white p-5 shadow-sm">
          <div className="text-xs text-indigo-100">Total Dana Terverifikasi (SAH) · {settings.periodLabel}</div>
          <div className="text-3xl font-bold tabular-nums mt-1">{rp(totalVerified)}</div>
          <div className="text-xs text-indigo-100 mt-2 flex flex-wrap gap-x-4 gap-y-1">
            <span>{verifiedDonations.length} transaksi SAH</span>
            <span>{pendingCount} menunggu verifikasi</span>
            <span>Target minimal: {rp(settings.targetAmount)} / relawan</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3">
            <div className="text-2xl font-bold text-rose-700">{belumCnt}</div>
            <div className="text-[11px] font-semibold text-rose-700">Belum Target</div>
          </div>
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
            <div className="text-2xl font-bold text-emerald-700">{capaiCnt}</div>
            <div className="text-[11px] font-semibold text-emerald-700">Capai Target</div>
          </div>
          <div className="rounded-2xl bg-sky-50 border border-sky-200 p-3">
            <div className="text-2xl font-bold text-sky-700">{lewatCnt}</div>
            <div className="text-[11px] font-semibold text-sky-700">Lewat Target</div>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {/* 7 Kab/Kota + Prowil */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
            <div className="font-bold text-sm text-slate-900">Perolehan 7 Kab/Kota Babel + Prowil</div>
            <div className="space-y-2.5">
              {prodaStats.list.map((p) => (
                <div key={p.name}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700">{p.name}</span>
                    <span className="font-bold tabular-nums text-slate-900">{rp(p.total)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all"
                      style={{ width: `${Math.round((p.total / prodaStats.max) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Per Segmen Akad & Program */}
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
              <div className="font-bold text-sm text-slate-900">Rekap Per Segmen Akad</div>
              <div className="space-y-2.5">
                {segmentStats.list.map((s) => (
                  <div key={s.seg}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-slate-700">{s.seg}</span>
                      <span className="font-bold tabular-nums text-slate-900">{rp(s.total)}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${SEGMENTS[s.seg].barClass} transition-all`}
                        style={{ width: `${Math.round((s.total / segmentStats.max) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5 shadow-xs">
              <div className="font-bold text-sm text-slate-900">Rekap Per Program</div>
              {programStats.list.map((pr) => (
                <div key={pr.program} className="flex justify-between text-xs py-1 border-b border-slate-100 last:border-0">
                  <span className="text-slate-600">{pr.program}</span>
                  <span className="font-semibold tabular-nums text-slate-900">{rp(pr.total)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'target') {
    const filtered = amilStats.filter((a) => {
      if (targetFilter === 'Belum') return a.evalTarget.key === 'belum';
      if (targetFilter === 'Capai') return a.evalTarget.key === 'capai';
      if (targetFilter === 'Lewat') return a.evalTarget.key === 'lewat';
      return true;
    });

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex gap-1.5">
            {['Semua', 'Belum', 'Capai', 'Lewat'].map((f) => (
              <button
                key={f}
                onClick={() => setTargetFilter(f)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                  targetFilter === f
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-500">
            Target minimal: <b className="text-slate-800">{rp(settings.targetAmount)}</b> / relawan
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden shadow-xs">
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">Tidak ada relawan pada kategori ini.</div>
          ) : (
            filtered.map(({ user, achieved, txCount, evalTarget }) => (
              <div key={user.uid} className="p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900 truncate">{user.name}</div>
                    <div className="text-xs text-slate-500 truncate">
                      {user.amilId} · Proda {user.proda} · {txCount} transaksi SAH
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-sm tabular-nums text-slate-900">{rp(achieved)}</div>
                    <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${evalTarget.badgeClass}`}>
                      {evalTarget.diffText}
                    </span>
                  </div>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div className={`h-full rounded-full ${evalTarget.barClass}`} style={{ width: `${evalTarget.pct}%` }} />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (activeTab === 'pengguna') {
    const registeredEmails = new Set(users.map((u) => String(u.email || '').toLowerCase()));
    const pendingInvites = staffInvites.filter(
      (inv) => !registeredEmails.has(String(inv.email || '').toLowerCase())
    );

    const handleAddStaff = async (e) => {
      e.preventDefault();
      setInviteError('');
      if (!inviteForm.email.trim()) {
        setInviteError('Email Google wajib diisi.');
        return;
      }
      setSavingInvite(true);
      try {
        const res = await upsertStaffInvite(inviteForm, users, profile, settings.prodaList);
        showToast(
          res.mode === 'updated_existing'
            ? `Akun ${res.email} sudah terdaftar dan langsung diperbarui menjadi ${ROLE_META[res.role]?.label || res.role}.`
            : `Berhasil mendaftarkan ${res.email} sebagai ${ROLE_META[res.role]?.label || res.role}. Saat login Google, peran langsung aktif otomatis.`
        );
        setInviteForm({ email: '', name: '', role: 'keuangan', proda: 'Prowil', amilId: '' });
      } catch (err) {
        setInviteError(err.message || 'Gagal menambahkan pengguna.');
      } finally {
        setSavingInvite(false);
      }
    };

    const handleDeleteInvite = async (inv) => {
      try {
        await deleteStaffInvite(inv, profile);
        showToast(`Pra-registrasi ${inv.email} dihapus.`);
      } catch (err) {
        showToast(`Gagal menghapus pra-registrasi: ${err.message}`);
      }
    };

    return (
      <div className="space-y-4">
        {/* Manual Add Operator / Admin / Relawan Form */}
        <form
          onSubmit={handleAddStaff}
          className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-xs"
        >
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm text-slate-900">
                Tambah Admin / Operator / Relawan Secara Manual
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Daftarkan email Google mereka lebih dulu. Saat mereka klik <b>Masuk dengan Google</b>, peran & wilayah Proda langsung aktif otomatis.
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Email Google <span className="text-rose-500">*</span>
              </label>
              <input
                type="email"
                required
                value={inviteForm.email}
                onChange={(e) => setInviteForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="contoh: operator.babel@gmail.com"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Nama Lengkap
              </label>
              <input
                type="text"
                value={inviteForm.name}
                onChange={(e) => setInviteForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Nama staf / relawan"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Peran <span className="text-rose-500">*</span>
              </label>
              <select
                value={inviteForm.role}
                onChange={(e) => setInviteForm((p) => ({ ...p, role: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:border-emerald-600"
              >
                <option value="keuangan">Operator Keuangan</option>
                <option value="admin">Admin / Pimpinan</option>
                <option value="relawan">Relawan Amil</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Wilayah Tugas (Proda)
              </label>
              <select
                value={inviteForm.proda}
                onChange={(e) => setInviteForm((p) => ({ ...p, proda: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:border-emerald-600"
              >
                {(settings.prodaList || []).map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-[1fr_auto] gap-2.5 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                ID Amil (opsional — kosongkan untuk dibuat otomatis)
              </label>
              <input
                type="text"
                value={inviteForm.amilId}
                onChange={(e) => setInviteForm((p) => ({ ...p, amilId: e.target.value }))}
                placeholder="Contoh: AMIL-PKP-001"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono focus:outline-none focus:border-emerald-600"
              />
            </div>
            <button
              type="submit"
              disabled={savingInvite}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              {savingInvite ? 'Menyimpan...' : 'Tambahkan Pengguna'}
            </button>
          </div>

          {inviteError && (
            <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
              {inviteError}
            </div>
          )}
        </form>

        {/* Pending Pre-Registered Invites */}
        {pendingInvites.length > 0 && (
          <div className="bg-white border border-amber-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-4 py-3 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-2">
              <div className="font-bold text-xs text-amber-900">
                Menunggu Login Pertama ({pendingInvites.length})
              </div>
              <span className="text-[11px] text-amber-700">Otomatis aktif saat login Google</span>
            </div>
            <div className="divide-y divide-slate-100">
              {pendingInvites.map((inv) => {
                const rMeta = ROLE_META[inv.role] || ROLE_META.relawan;
                return (
                  <div key={inv.email} className="p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-slate-900">{inv.name}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${rMeta.badgeClass}`}>
                          {rMeta.label}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {inv.email} · {inv.amilId} · Proda {inv.proda}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteInvite(inv)}
                      className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 shrink-0"
                      title="Hapus pra-registrasi"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-3.5 text-xs text-indigo-800 flex items-start gap-2">
          <Shield className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Pengguna yang login Google <b>tanpa didaftarkan dulu</b> otomatis masuk sebagai <b>Relawan Amil</b> dan muncul di daftar aktif di bawah ini (bisa Anda ubah perannya kapan saja).
          </span>
        </div>

        {/* Active / Registered Users */}
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden shadow-xs">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 font-bold text-xs text-slate-700">
            Pengguna Sudah Login ({users.length})
          </div>
          {users.map((u) => {
            const rMeta = ROLE_META[u.role] || ROLE_META.relawan;
            const isEdit = editingUser?.raw.uid === u.uid;
            const isPrimaryOwner =
              String(u.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
            const lockRoleOrActive = u.uid === profile.uid || isPrimaryOwner;
            return (
              <div key={u.uid} className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-slate-900">{u.name}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${rMeta.badgeClass}`}>
                        {rMeta.label}
                      </span>
                      {isPrimaryOwner && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white">
                          Pemilik Utama
                        </span>
                      )}
                      {u.active === false && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-600">
                          Nonaktif
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {u.email} · {u.amilId} · Proda {u.proda}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingUser(
                        isEdit
                          ? null
                          : {
                              raw: u,
                              form: {
                                name: u.name,
                                role: u.role,
                                proda: u.proda,
                                amilId: u.amilId,
                                active: u.active !== false,
                              },
                            }
                      )
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50 shrink-0"
                  >
                    {isEdit ? 'Tutup' : 'Atur'}
                  </button>
                </div>

                {isEdit && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-3">
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nama</label>
                        <input
                          type="text"
                          value={editingUser.form.name}
                          onChange={(e) =>
                            setEditingUser((p) => ({ ...p, form: { ...p.form, name: e.target.value } }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">ID Amil</label>
                        <input
                          type="text"
                          value={editingUser.form.amilId}
                          onChange={(e) =>
                            setEditingUser((p) => ({ ...p, form: { ...p.form, amilId: e.target.value } }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Peran</label>
                        <select
                          value={editingUser.form.role}
                          disabled={lockRoleOrActive}
                          onChange={(e) =>
                            setEditingUser((p) => ({ ...p, form: { ...p.form, role: e.target.value } }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs disabled:bg-slate-100"
                        >
                          <option value="relawan">Relawan Amil</option>
                          <option value="keuangan">Operator Keuangan</option>
                          <option value="admin">Admin / Pimpinan</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Wilayah Tugas (Proda)
                        </label>
                        <select
                          value={editingUser.form.proda}
                          onChange={(e) =>
                            setEditingUser((p) => ({ ...p, form: { ...p.form, proda: e.target.value } }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                        >
                          {(settings.prodaList || []).map((p) => (
                            <option key={p.name} value={p.name}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          disabled={lockRoleOrActive}
                          checked={editingUser.form.active}
                          onChange={(e) =>
                            setEditingUser((p) => ({ ...p, form: { ...p.form, active: e.target.checked } }))
                          }
                          className="accent-emerald-600"
                        />
                        Akun aktif
                      </label>
                      <button
                        type="button"
                        disabled={savingUser}
                        onClick={handleSaveUser}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-60"
                      >
                        <Check className="w-3.5 h-3.5" /> {savingUser ? 'Menyimpan...' : 'Simpan Perubahan'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (activeTab === 'laporan') {
    return (
      <div className="space-y-4">
        <BackupPanel
          roleScope="admin"
          profile={profile}
          settings={settings}
          users={users}
          donors={donors}
          donations={donations}
          dbMutations={dbMutations}
          auditLogs={auditLogs}
          showToast={showToast}
        />

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
          <div className="font-bold text-sm text-slate-900">Ekspor Laporan Keuangan (CSV / Excel)</div>
          <div className="grid sm:grid-cols-2 gap-2.5">
            {[
              ['Per Segmen Akad', exportBySegment],
              ['Per 7 Kab/Kota + Prowil', exportByProda],
              ['Evaluasi Target Relawan', exportByAmil],
              ['Seluruh Transaksi Lengkap', exportAllTransactions],
            ].map(([label, fn]) => (
              <button
                key={label}
                type="button"
                onClick={fn}
                className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/40 text-left transition"
              >
                <span className="text-xs sm:text-sm font-semibold text-slate-800">{label}</span>
                <Download className="w-4 h-4 text-emerald-600 shrink-0" />
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
            Audit Log Permanen ({auditLogs.length})
          </div>
          <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
            {auditLogs.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">Belum ada catatan aktivitas.</div>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="px-4 py-3 text-xs space-y-0.5">
                  <div className="font-medium text-slate-900">{log.summary}</div>
                  <div className="text-slate-500">
                    {log.actorName} ({log.actorRole}) · {fmtDateTime(log.createdAt)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  // Tab Master Data
  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
        <div className="font-bold text-sm text-slate-900">Target & Parameter Zakat</div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Target Minimal Relawan (Rp)
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={draft.targetAmount}
              onChange={(e) => setDraft((p) => ({ ...p, targetAmount: Number(e.target.value.replace(/\D/g, '')) || 0 }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Label Periode Aktif</label>
            <input
              type="text"
              value={draft.periodLabel}
              onChange={(e) => setDraft((p) => ({ ...p, periodLabel: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Zakat Fitrah / Jiwa (Rp)</label>
            <input
              type="text"
              inputMode="numeric"
              value={draft.zakatFitrahPerJiwa}
              onChange={(e) =>
                setDraft((p) => ({ ...p, zakatFitrahPerJiwa: Number(e.target.value.replace(/\D/g, '')) || 0 }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Nisab Emas 85 gr (Rp)</label>
            <input
              type="text"
              inputMode="numeric"
              value={draft.nisabEmas}
              onChange={(e) => setDraft((p) => ({ ...p, nisabEmas: Number(e.target.value.replace(/\D/g, '')) || 0 }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Bank Accounts */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
        <div className="font-bold text-sm text-slate-900">Rekening Penerimaan Lembaga</div>
        <div className="space-y-2">
          {(draft.bankAccounts || []).map((acc, idx) => (
            <div key={idx} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <b>{acc.bank}</b> · <span className="font-mono">{acc.accountNumber}</span> ({acc.accountHolder})
              </div>
              <button
                type="button"
                onClick={() =>
                  setDraft((p) => ({ ...p, bankAccounts: p.bankAccounts.filter((_, i) => i !== idx) }))
                }
                className="text-rose-600 hover:text-rose-700 p-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
        <div className="grid sm:grid-cols-3 gap-2">
          <input
            type="text"
            placeholder="Nama Bank (mis. BSI)"
            value={newBank.bank}
            onChange={(e) => setNewBank((p) => ({ ...p, bank: e.target.value }))}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="text"
            placeholder="No. Rekening"
            value={newBank.accountNumber}
            onChange={(e) => setNewBank((p) => ({ ...p, accountNumber: e.target.value }))}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <button
            type="button"
            onClick={() => {
              if (!newBank.bank.trim() || !newBank.accountNumber.trim()) return;
              setDraft((p) => ({ ...p, bankAccounts: [...(p.bankAccounts || []), { ...newBank }] }));
              setNewBank({ bank: '', accountNumber: '', accountHolder: 'YAKESMA Bangka Belitung' });
            }}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-600 text-emerald-700 font-semibold text-xs py-2"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Rekening
          </button>
        </div>
      </div>

      {/* Akad Catalog */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-sm text-slate-900">Katalog Jenis Akad</div>
          <button
            type="button"
            onClick={() =>
              setDraft((p) => ({
                ...p,
                akadCatalog: DEFAULT_AKAD_CATALOG.map((a) => ({ ...a })),
              }))
            }
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 underline"
          >
            Sinkronkan ke 16 Akad Resmi
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(draft.akadCatalog || []).map((a, idx) => (
            <button
              key={a.name + idx}
              type="button"
              onClick={() =>
                setDraft((p) => ({
                  ...p,
                  akadCatalog: p.akadCatalog.map((item, i) =>
                    i === idx ? { ...item, active: item.active === false } : item
                  ),
                }))
              }
              className={`px-2.5 py-1 rounded-full text-xs border transition ${
                a.active !== false
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-slate-100 border-slate-200 text-slate-400 line-through'
              }`}
            >
              {a.name} ({a.segment})
            </button>
          ))}
        </div>
        <div className="grid sm:grid-cols-3 gap-2">
          <input
            type="text"
            placeholder="Nama Akad baru"
            value={newAkad.name}
            onChange={(e) => setNewAkad((p) => ({ ...p, name: e.target.value }))}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <select
            value={newAkad.segment}
            onChange={(e) => setNewAkad((p) => ({ ...p, segment: e.target.value }))}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
          >
            {Object.keys(SEGMENTS).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              if (!newAkad.name.trim()) return;
              setDraft((p) => ({
                ...p,
                akadCatalog: [...(p.akadCatalog || []), { ...newAkad, active: true }],
              }));
              setNewAkad({ name: '', segment: 'Infak/Sedekah', defaultProgram: 'Umum' });
            }}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-600 text-emerald-700 font-semibold text-xs py-2"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Akad
          </button>
        </div>
      </div>

      <button
        type="button"
        disabled={savingSettings}
        onClick={handleSaveSettings}
        className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
      >
        <Save className="w-4 h-4" /> {savingSettings ? 'Menyimpan...' : 'Simpan Semua Master Data'}
      </button>
    </div>
  );
}
