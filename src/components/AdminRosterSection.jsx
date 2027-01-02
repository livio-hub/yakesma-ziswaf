import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Database,
  FileSpreadsheet,
  Lock,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  ROLE_META,
  SALIMAH_PD_LIST,
  SALIMAH_PD_TO_DOMISILI,
  fmtDateTime,
  formatSalimahPdLabel,
  generateAmilId,
  isBootstrapAdminProfile,
  isTargetExemptRelawan,
  normalizeDomisiliName,
} from '../lib/constants';
import { SEED_RELAWAN_IDS } from '../lib/relawanSeed';
import { normalizeRelawanId, parseRelawanFile } from '../lib/relawanImport';
import {
  approveRelawanIdRequest,
  deleteRelawanRosterItem,
  deleteUnclaimedOrPendingUser,
  dismissUnclaimedUser,
  ensureRelawanRosterSeeded,
  importRelawanRosterBatch,
  rejectRelawanIdRequest,
  toggleRelawanRosterCluster,
  updateRelawanRosterSalimahPd,
  upsertRelawanRosterItem,
  upsertStaffInvite,
} from '../lib/dataService';

export default function AdminRosterSection({
  profile,
  settings,
  users,
  relawanRoster = [],
  identityMap = null,
  canViewRelawanNames = false,
  showToast,
}) {
  const fileInputRef = useRef(null);
  const isBootstrapOwner = isBootstrapAdminProfile(profile);

  // Approval drafts per pending user uid
  const [approvalDrafts, setApprovalDrafts] = useState({});
  const [rejectingUid, setRejectingUid] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [confirmDeleteUid, setConfirmDeleteUid] = useState('');
  const [busyUid, setBusyUid] = useState('');
  const [togglingId, setTogglingId] = useState('');
  const [showUnclaimed, setShowUnclaimed] = useState(false);
  const [unclaimedEditUid, setUnclaimedEditUid] = useState(null);

  // Unified Add User / Relawan ID form
  const [addForm, setAddForm] = useState({
    relawanId: '',
    email: '',
    name: '',
    role: 'relawan',
    proda: normalizeDomisiliName(settings?.prodaList?.[0]?.name || 'Kota Pangkal Pinang'),
    cluster: 'Umum',
    salimahPd: SALIMAH_PD_LIST[0],
  });
  const [savingAdd, setSavingAdd] = useState(false);
  const [addError, setAddError] = useState('');

  // Excel / CSV import state
  const [importPreview, setImportPreview] = useState(null);
  const [importing, setImporting] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Roster list search / filter / pagination
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterFilter, setRosterFilter] = useState('all'); // all | available | linked | salimah
  const [visibleCount, setVisibleCount] = useState(30);

  const rosterMap = useMemo(() => {
    const map = new Map();
    relawanRoster.forEach((r) => map.set(r.relawanId, r));
    return map;
  }, [relawanRoster]);

  const pendingRequests = useMemo(
    () =>
      users
        .filter((u) => u.idStatus === 'pending_approval' && u.active !== false)
        .sort((a, b) => String(b.requestedAt || b.updatedAt || '').localeCompare(String(a.requestedAt || a.updatedAt || ''))),
    [users]
  );

  const unclaimedUsers = useMemo(
    () => users.filter((u) => u.idStatus === 'unclaimed' && u.active !== false),
    [users]
  );

  const rosterStats = useMemo(() => {
    let linked = 0;
    let available = 0;
    let salimah = 0;
    relawanRoster.forEach((r) => {
      if (r.status === 'linked') linked++;
      else available++;
      if (r.cluster === 'Salimah') salimah++;
    });
    const missingSeedCount = SEED_RELAWAN_IDS.filter((id) => !rosterMap.has(id)).length;
    return { total: relawanRoster.length, linked, available, salimah, missingSeedCount };
  }, [relawanRoster, rosterMap]);

  const filteredRoster = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return relawanRoster.filter((r) => {
      if (rosterFilter === 'available' && r.status !== 'available') return false;
      if (rosterFilter === 'linked' && r.status !== 'linked') return false;
      if (rosterFilter === 'salimah' && r.cluster !== 'Salimah') return false;
      if (!q) return true;
      const realName = canViewRelawanNames && identityMap ? (identityMap.get(r.relawanId)?.realName || '') : '';
      return (
        r.relawanId.toLowerCase().includes(q) ||
        realName.toLowerCase().includes(q) ||
        (r.label || '').toLowerCase().includes(q) ||
        (r.linkedEmail || '').toLowerCase().includes(q) ||
        (r.linkedName || '').toLowerCase().includes(q) ||
        (r.proda || '').toLowerCase().includes(q) ||
        (r.cluster || '').toLowerCase().includes(q) ||
        (r.salimahPd || '').toLowerCase().includes(q)
      );
    });
  }, [relawanRoster, rosterFilter, rosterSearch, canViewRelawanNames, identityMap]);

  const getDraftForUser = (u) => {
    const existing = approvalDrafts[u.uid];
    if (existing) return existing;
    const matchedRoster = u.requestedAmilId ? rosterMap.get(normalizeRelawanId(u.requestedAmilId)) : null;
    const defaultCluster =
      matchedRoster?.cluster === 'Salimah' || u.requestedCluster === 'Salimah' || u.cluster === 'Salimah'
        ? 'Salimah'
        : 'Umum';
    const defaultPd =
      matchedRoster?.salimahPd || u.requestedSalimahPd || u.salimahPd || SALIMAH_PD_LIST[0];
    return {
      amilId: u.requestedAmilId || '',
      proda: normalizeDomisiliName(u.requestedProda || u.proda || settings?.prodaList?.[0]?.name || 'Kota Pangkal Pinang'),
      role: u.role || 'relawan',
      cluster: defaultCluster,
      salimahPd: defaultCluster === 'Salimah' ? defaultPd : '',
      name: u.name || '',
    };
  };

  const handleToggleCluster = async (item) => {
    setTogglingId(item.relawanId);
    try {
      const res = await toggleRelawanRosterCluster(item, profile);
      showToast(
        res.cluster === 'Salimah'
          ? `ID ${item.relawanId} ditandai Salimah (${formatSalimahPdLabel(res.salimahPd)}). Pilih PD-nya jika perlu.`
          : `ID ${item.relawanId} diubah ke Klaster Umum.`
      );
    } catch (err) {
      showToast(`Gagal mengubah klaster: ${err.message}`);
    } finally {
      setTogglingId('');
    }
  };

  const handleChangeSalimahPd = async (item, nextPd) => {
    setTogglingId(item.relawanId);
    try {
      await updateRelawanRosterSalimahPd(item, nextPd, profile);
      showToast(`Salimah PD untuk ${item.relawanId} disimpan: ${formatSalimahPdLabel(nextPd)}.`);
    } catch (err) {
      showToast(`Gagal mengubah Salimah PD: ${err.message}`);
    } finally {
      setTogglingId('');
    }
  };

  const setDraftField = (uid, u, patch) => {
    setApprovalDrafts((prev) => ({
      ...prev,
      [uid]: { ...getDraftForUser(u), ...patch },
    }));
  };

  const handleApprove = async (u) => {
    const draft = getDraftForUser(u);
    const finalDraft =
      draft.cluster === 'Salimah' && draft.salimahPd
        ? { ...draft, proda: SALIMAH_PD_TO_DOMISILI[draft.salimahPd] || draft.proda }
        : draft;
    setBusyUid(u.uid);
    try {
      const res = await approveRelawanIdRequest(u, finalDraft, relawanRoster, profile);
      showToast(
        res.isTargetExempt
          ? `Disetujui! ${u.email} aktif dengan kode ${res.finalId} (tanpa target Rp 6 jt).`
          : res.createdNewRoster
          ? `Disetujui! ${u.email} resmi aktif dengan ID baru ${res.finalId} (otomatis masuk Master ID).`
          : `Disetujui! ${u.email} resmi tertaut ke ID ${res.finalId}.`
      );
      setApprovalDrafts((p) => {
        const next = { ...p };
        delete next[u.uid];
        return next;
      });
      if (unclaimedEditUid === u.uid) {
        setUnclaimedEditUid(null);
      }
    } catch (err) {
      showToast(`Gagal menyetujui: ${err.message}`);
    } finally {
      setBusyUid('');
    }
  };

  const handleReject = async (u) => {
    if (!rejectReason.trim()) {
      showToast('Isi alasan penolakan terlebih dahulu.');
      return;
    }
    setBusyUid(u.uid);
    try {
      await rejectRelawanIdRequest(u, rejectReason, profile);
      showToast(`Pengajuan ${u.email} ditolak. Relawan dapat mengajukan ulang.`);
      setRejectingUid('');
      setRejectReason('');
    } catch (err) {
      showToast(`Gagal menolak: ${err.message}`);
    } finally {
      setBusyUid('');
    }
  };

  const handleDismissUnclaimed = async (u) => {
    setBusyUid(u.uid);
    try {
      await dismissUnclaimedUser(u, profile);
      showToast(`Akun ${u.email} dinonaktifkan & dikeluarkan dari daftar aktivasi.`);
      if (unclaimedEditUid === u.uid) setUnclaimedEditUid(null);
      if (confirmDeleteUid === u.uid) setConfirmDeleteUid('');
    } catch (err) {
      showToast(`Gagal menonaktifkan: ${err.message}`);
    } finally {
      setBusyUid('');
    }
  };

  const handleDeletePendingOrUnclaimed = async (u) => {
    setBusyUid(u.uid);
    try {
      await deleteUnclaimedOrPendingUser(u, profile);
      showToast(`Permintaan / akun ${u.email} berhasil dihapus.`);
      setConfirmDeleteUid('');
      if (unclaimedEditUid === u.uid) setUnclaimedEditUid(null);
      setApprovalDrafts((p) => {
        const next = { ...p };
        delete next[u.uid];
        return next;
      });
    } catch (err) {
      showToast(`Gagal menghapus: ${err.message}`);
    } finally {
      setBusyUid('');
    }
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    setAddError('');
    const cleanId = normalizeRelawanId(addForm.relawanId);
    const cleanEmail = addForm.email.trim().toLowerCase();

    if (!cleanId && !cleanEmail) {
      setAddError('Isi minimal ID Relawan (jika Gmail belum diketahui) atau Email Google (untuk pra-registrasi Operator/Admin).');
      return;
    }

    setSavingAdd(true);
    try {
      if (cleanId) {
        const res = await upsertRelawanRosterItem(
          {
            relawanId: cleanId,
            label: addForm.name,
            proda: addForm.proda,
            email: cleanEmail,
            role: addForm.role,
            cluster: addForm.cluster,
            salimahPd: addForm.cluster === 'Salimah' ? addForm.salimahPd : '',
          },
          relawanRoster,
          users,
          profile,
          settings.prodaList
        );
        showToast(
          res.linked
            ? `ID ${res.relawanId} berhasil ditambahkan dan ditautkan ke ${cleanEmail}.`
            : `ID ${res.relawanId} (${addForm.cluster}${addForm.cluster === 'Salimah' ? ` · ${addForm.salimahPd}` : ''}) ditambahkan ke Master Roster.`
        );
      } else {
        const res = await upsertStaffInvite(
          {
            email: cleanEmail,
            name: addForm.name,
            role: addForm.role,
            proda: addForm.proda,
            cluster: addForm.cluster,
            salimahPd: addForm.cluster === 'Salimah' ? addForm.salimahPd : '',
            amilId: '',
          },
          users,
          profile,
          settings.prodaList
        );
        showToast(
          res.mode === 'updated_existing'
            ? `Akun ${res.email} diperbarui sebagai ${ROLE_META[res.role]?.label || res.role}.`
            : `${res.email} didaftarkan sebagai ${ROLE_META[res.role]?.label || res.role}.`
        );
      }

      setAddForm((p) => ({
        ...p,
        relawanId: '',
        email: '',
        name: '',
      }));
    } catch (err) {
      setAddError(err.message || 'Gagal menambahkan data.');
    } finally {
      setSavingAdd(false);
    }
  };

  const handleFilePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAddError('');
    try {
      const parsed = await parseRelawanFile(file);
      if (!parsed.entries.length) {
        setAddError('Tidak ditemukan kolom ID Relawan yang valid pada file tersebut. Pastikan ada kolom "ID".');
        setImportPreview(null);
      } else {
        const freshCount = parsed.entries.filter((en) => !rosterMap.has(en.relawanId)).length;
        setImportPreview({
          fileName: file.name,
          sheetName: parsed.sheetName,
          entries: parsed.entries,
          freshCount,
          existingCount: parsed.entries.length - freshCount,
          duplicateCount: parsed.duplicateCount,
          invalidCount: parsed.invalidCount,
        });
      }
    } catch (err) {
      setAddError(`Gagal membaca file: ${err.message}`);
      setImportPreview(null);
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview?.entries?.length) return;
    setImporting(true);
    try {
      const res = await importRelawanRosterBatch(importPreview.entries, relawanRoster, profile);
      showToast(`Impor selesai: ${res.added} ID baru masuk database (${res.skipped} sudah ada dilewati).`);
      setImportPreview(null);
    } catch (err) {
      showToast(`Gagal impor: ${err.message}`);
    } finally {
      setImporting(false);
    }
  };

  const handleSyncSeedExcel = async () => {
    setSeeding(true);
    try {
      const res = await ensureRelawanRosterSeeded(profile, true);
      showToast(
        res.seeded > 0
          ? `${res.seeded} ID Relawan dari NPT_Abang_Seperadik.xlsx berhasil di-inject ke database.`
          : 'Seluruh 256 ID Relawan dari NPT_Abang_Seperadik.xlsx sudah ada di database.'
      );
    } catch (err) {
      showToast(`Gagal sinkronisasi 256 ID: ${err.message}`);
    } finally {
      setSeeding(false);
    }
  };

  const handleDeleteRoster = async (item) => {
    try {
      await deleteRelawanRosterItem(item, profile);
      showToast(`ID ${item.relawanId} dihapus dari Master Roster.`);
    } catch (err) {
      showToast(`Gagal menghapus: ${err.message}`);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Pending Relawan Activation Requests */}
      {(pendingRequests.length > 0 || unclaimedUsers.length > 0) && (
        <div className="bg-white border-2 border-amber-300 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-700" />
              <span className="font-bold text-sm text-amber-950">
                Permintaan Aktivasi ID Relawan ({pendingRequests.length})
              </span>
            </div>
            <span className="text-[11px] font-semibold text-amber-800">
              1 klik Setujui untuk mengunci ID
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {pendingRequests.map((u) => {
              const draft = getDraftForUser(u);
              const normDraftId = normalizeRelawanId(draft.amilId);
              const matchedRoster = normDraftId ? rosterMap.get(normDraftId) : null;
              const isConflict =
                matchedRoster &&
                matchedRoster.status === 'linked' &&
                matchedRoster.linkedUid &&
                matchedRoster.linkedUid !== u.uid;
              const isExactAvailable = matchedRoster && matchedRoster.status === 'available';
              const isAmilExempt = isTargetExemptRelawan(normDraftId);
              const isNewId = Boolean(normDraftId) && !matchedRoster && !isAmilExempt;
              const isBusy = busyUid === u.uid;

              return (
                <div key={u.uid} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-slate-900">{u.name}</span>
                        {u.requestedAmilId ? (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                            Ajukan: {u.requestedAmilId}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                            Relawan Baru (Belum Punya ID)
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {u.email} {u.phone ? `· WA ${u.phone}` : ''} · Domisili: <b>{normalizeDomisiliName(u.requestedProda) || '-'}</b>
                      </div>
                      {canViewRelawanNames && normDraftId && identityMap?.get(normDraftId)?.realName && (
                        <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 border border-indigo-200 text-[11px] font-semibold text-indigo-800">
                          <Lock className="w-3 h-3" /> Nama Asli ({normDraftId}): {identityMap.get(normDraftId).realName}
                        </div>
                      )}
                      {u.requestNote && (
                        <div className="text-xs text-slate-600 mt-1 italic">"{u.requestNote}"</div>
                      )}
                      {u.requestedAt && (
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Diajukan {fmtDateTime(u.requestedAt)}
                        </div>
                      )}
                    </div>

                    {/* Cross-check badge */}
                    <div className="shrink-0">
                      {isConflict ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Bentrok: dipakai {matchedRoster.linkedName || matchedRoster.linkedEmail}
                        </span>
                      ) : isAmilExempt ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-fuchsia-50 text-fuchsia-800 border border-fuchsia-200">
                          <Sparkles className="w-3.5 h-3.5" />
                          Kode AMIL- (Tanpa Target Rp 6 jt)
                        </span>
                      ) : isExactAvailable ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Cocok di Master Excel (Tersedia)
                        </span>
                      ) : isNewId ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          <Sparkles className="w-3.5 h-3.5" />
                          ID baru (belum ada di Excel)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                          Isi ID untuk disetujui
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Inline approval fields */}
                  <div className="grid sm:grid-cols-5 gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                        ID Relawan Final *
                      </label>
                      <input
                        type="text"
                        value={draft.amilId}
                        onChange={(e) =>
                          setDraftField(u.uid, u, { amilId: e.target.value.toUpperCase() })
                        }
                        placeholder="Misal: AAS01 / AMIL-..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-semibold uppercase"
                      />
                      {!isAmilExempt && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftField(u.uid, u, {
                              amilId: isTargetExemptRelawan(u.amilId)
                                ? u.amilId
                                : generateAmilId(draft.proda, settings.prodaList),
                            })
                          }
                          className="mt-1 text-[10px] font-semibold text-fuchsia-700 hover:underline"
                        >
                          Pakai kode AMIL- (tanpa target)
                        </button>
                      )}
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                        Nama
                      </label>
                      <input
                        type="text"
                        value={draft.name}
                        onChange={(e) => setDraftField(u.uid, u, { name: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                        Asal Domisili
                      </label>
                      <select
                        value={draft.proda}
                        onChange={(e) => setDraftField(u.uid, u, { proda: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        {(settings.prodaList || []).map((p) => (
                          <option key={p.name} value={p.name}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                        Klaster
                      </label>
                      <select
                        value={draft.cluster || 'Umum'}
                        onChange={(e) => {
                          const nextC = e.target.value;
                          setDraftField(u.uid, u, {
                            cluster: nextC,
                            salimahPd: nextC === 'Salimah' ? (draft.salimahPd || SALIMAH_PD_LIST[0]) : '',
                          });
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="Umum">Umum</option>
                        <option value="Salimah">Salimah</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                        Peran
                      </label>
                      <select
                        value={draft.role}
                        onChange={(e) => setDraftField(u.uid, u, { role: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="relawan">Relawan Zakat</option>
                        <option value="keuangan">Operator Keuangan</option>
                        <option value="admin">Admin / Pimpinan</option>
                      </select>
                    </div>
                    {draft.cluster === 'Salimah' && (
                      <div className="sm:col-span-5">
                        <label className="block text-[10px] font-semibold text-fuchsia-700 mb-1">
                          Salimah Bangka Belitung/PD
                        </label>
                        <select
                          value={draft.salimahPd || SALIMAH_PD_LIST[0]}
                          onChange={(e) => setDraftField(u.uid, u, { salimahPd: e.target.value })}
                          className="w-full rounded-lg border border-fuchsia-300 bg-fuchsia-50/40 px-2.5 py-1.5 text-xs font-medium"
                        >
                          {SALIMAH_PD_LIST.map((pd) => (
                            <option key={pd} value={pd}>
                              {pd}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {rejectingUid === u.uid ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Alasan penolakan (misal: ID salah ketik / bukan relawan terdaftar)"
                        className="flex-1 min-w-[200px] rounded-xl border border-rose-300 px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReject(u)}
                        className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold disabled:opacity-60"
                      >
                        Konfirmasi Tolak
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingUid('');
                          setRejectReason('');
                        }}
                        className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-600"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy || !normDraftId || isConflict}
                        onClick={() => handleApprove(u)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {isBusy
                          ? 'Memproses...'
                          : isAmilExempt
                          ? `Setujui Tanpa Target (${normDraftId})`
                          : isNewId
                          ? `Setujui & Buat ID ${normDraftId}`
                          : `Setujui & Tautkan ${normDraftId || ''}`}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setRejectingUid(u.uid);
                          setRejectReason('');
                          setConfirmDeleteUid('');
                        }}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-semibold"
                      >
                        <X className="w-3.5 h-3.5" /> Tolak
                      </button>
                      {isBootstrapOwner && u.role !== 'admin' && (
                        confirmDeleteUid === u.uid ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeletePendingOrUnclaimed(u)}
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUid('')}
                              className="px-2.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-600"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteUid(u.uid)}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 text-slate-600 hover:border-rose-300 hover:text-rose-700 hover:bg-rose-50 text-xs font-semibold"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Hapus
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {unclaimedUsers.length > 0 && (
              <div className="bg-slate-50/70 text-xs text-slate-700">
                <button
                  type="button"
                  onClick={() => setShowUnclaimed((v) => !v)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-amber-50/60 transition"
                >
                  <span>
                    <b>{unclaimedUsers.length} pengguna Google</b> baru login namun belum mengirim pengajuan ID.{' '}
                    <span className="text-amber-800 font-semibold underline">
                      {showUnclaimed ? 'Sembunyikan daftar' : 'Klik untuk lihat daftar & atur ID langsung'}
                    </span>
                  </span>
                  {showUnclaimed ? (
                    <ChevronUp className="w-4 h-4 text-amber-700 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-amber-700 shrink-0" />
                  )}
                </button>

                {showUnclaimed && (
                  <div className="divide-y divide-slate-200 border-t border-amber-200/70 bg-white">
                    {unclaimedUsers.map((u) => {
                      const draft = getDraftForUser(u);
                      const isExpanded = unclaimedEditUid === u.uid;
                      return (
                        <div key={u.uid} className="px-4 py-3 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate">{u.name || '-'}</div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {u.email}
                                {u.createdAt ? ` · Login ${fmtDateTime(u.createdAt)}` : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setUnclaimedEditUid(isExpanded ? null : u.uid)}
                              className="px-3 py-1.5 rounded-xl border border-emerald-600 text-emerald-700 hover:bg-emerald-50 text-[11px] font-semibold shrink-0"
                            >
                              {isExpanded ? 'Tutup' : 'Atur ID & Aktifkan'}
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="space-y-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
                              <div className="grid sm:grid-cols-4 gap-2">
                                <div>
                                  <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                                    ID Relawan Final *
                                  </label>
                                  <input
                                    type="text"
                                    value={draft.amilId}
                                    onChange={(e) =>
                                      setDraftField(u.uid, u, { amilId: e.target.value.toUpperCase() })
                                    }
                                    placeholder="Misal: OKE01 / AMIL-..."
                                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-semibold uppercase"
                                  />
                                  {!isTargetExemptRelawan(draft.amilId) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDraftField(u.uid, u, {
                                          amilId: isTargetExemptRelawan(u.amilId)
                                            ? u.amilId
                                            : generateAmilId(draft.proda, settings.prodaList),
                                        })
                                      }
                                      className="mt-1 text-[10px] font-semibold text-fuchsia-700 hover:underline"
                                    >
                                      Pakai kode AMIL- (tanpa target)
                                    </button>
                                  )}
                                </div>
                                <div>
                                  <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                                    Klaster
                                  </label>
                                  <select
                                    value={draft.cluster || 'Umum'}
                                    onChange={(e) => {
                                      const nextC = e.target.value;
                                      setDraftField(u.uid, u, {
                                        cluster: nextC,
                                        salimahPd:
                                          nextC === 'Salimah'
                                            ? (draft.salimahPd || SALIMAH_PD_LIST[0])
                                            : '',
                                      });
                                    }}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                  >
                                    <option value="Umum">Umum</option>
                                    <option value="Salimah">Salimah</option>
                                  </select>
                                </div>
                                {draft.cluster === 'Salimah' ? (
                                  <div>
                                    <label className="block text-[10px] font-semibold text-fuchsia-700 mb-1">
                                      Salimah PW/PD
                                    </label>
                                    <select
                                      value={draft.salimahPd || SALIMAH_PD_LIST[0]}
                                      onChange={(e) =>
                                        setDraftField(u.uid, u, { salimahPd: e.target.value })
                                      }
                                      className="w-full rounded-lg border border-fuchsia-300 bg-white px-2.5 py-1.5 text-xs"
                                    >
                                      {SALIMAH_PD_LIST.map((pd) => (
                                        <option key={pd} value={pd}>
                                          {pd === 'PD Pangkalpinang' ? 'PD Pangkal Pinang' : pd}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                ) : (
                                  <div>
                                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                                      Asal Domisili
                                    </label>
                                    <select
                                      value={draft.proda}
                                      onChange={(e) =>
                                        setDraftField(u.uid, u, { proda: e.target.value })
                                      }
                                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                    >
                                      {(settings.prodaList || []).map((p) => (
                                        <option key={p.name} value={p.name}>
                                          {p.name}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                                <div>
                                  <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                                    Peran
                                  </label>
                                  <select
                                    value={draft.role}
                                    onChange={(e) =>
                                      setDraftField(u.uid, u, { role: e.target.value })
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                  >
                                    <option value="relawan">Relawan Zakat</option>
                                    <option value="keuangan">Operator Keuangan</option>
                                    <option value="admin">Admin / Pimpinan</option>
                                  </select>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={busyUid === u.uid}
                                    onClick={() => handleDismissUnclaimed(u)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-amber-300 bg-white text-amber-800 hover:bg-amber-50 text-xs font-semibold disabled:opacity-50"
                                  >
                                    <X className="w-3.5 h-3.5" /> Tolak / Nonaktifkan
                                  </button>
                                  {isBootstrapOwner && u.role !== 'admin' && (
                                    confirmDeleteUid === u.uid ? (
                                      <div className="inline-flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          disabled={busyUid === u.uid}
                                          onClick={() => handleDeletePendingOrUnclaimed(u)}
                                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" /> Ya, Hapus
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteUid('')}
                                          className="px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-600"
                                        >
                                          Batal
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={busyUid === u.uid}
                                        onClick={() => setConfirmDeleteUid(u.uid)}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-300 bg-white text-rose-700 hover:bg-rose-50 text-xs font-semibold disabled:opacity-50"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" /> Hapus
                                      </button>
                                    )
                                  )}
                                </div>
                                <button
                                  type="button"
                                  disabled={busyUid === u.uid || !draft.amilId.trim()}
                                  onClick={() => handleApprove(u)}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  {busyUid === u.uid ? 'Menyimpan...' : 'Tetapkan ID & Aktifkan'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. Tambah Pengguna / ID Relawan + Import Excel */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center shrink-0">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-sm text-slate-900">
                Tambah Pengguna / ID Relawan & Import Excel
              </div>
              <div className="text-xs text-slate-500">
                Isi <b>ID Relawan saja</b> jika Gmail belum diketahui, atau lengkapi <b>Email Google</b> jika sudah tahu untuk aktivasi otomatis.
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-600 text-emerald-700 hover:bg-emerald-50 text-xs font-semibold"
            >
              <Upload className="w-3.5 h-3.5" /> Import Excel (.xlsx / .csv)
            </button>
            {rosterStats.missingSeedCount > 0 && (
              <button
                type="button"
                disabled={seeding}
                onClick={handleSyncSeedExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                <Database className="w-3.5 h-3.5" />
                {seeding
                  ? 'Meng-inject...'
                  : `Inject ${rosterStats.missingSeedCount} ID Excel Bawaan`}
              </button>
            )}
          </div>
        </div>

        {/* Excel Import Preview */}
        {importPreview && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-2.5 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
                <div>
                  <div className="font-bold text-emerald-950">
                    Siap Impor: {importPreview.fileName} (sheet: {importPreview.sheetName})
                  </div>
                  <div className="text-emerald-800 mt-0.5">
                    Terbaca <b>{importPreview.entries.length} ID unik</b> ·{' '}
                    <b>{importPreview.freshCount} ID baru</b> akan ditambahkan ·{' '}
                    {importPreview.existingCount} sudah ada di database
                    {importPreview.duplicateCount > 0
                      ? ` · ${importPreview.duplicateCount} duplikat di file diabaikan`
                      : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setImportPreview(null)}
                className="p-1 text-emerald-700 hover:bg-emerald-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {importPreview.entries.slice(0, 12).map((en) => (
                <span
                  key={en.relawanId}
                  className="px-2 py-0.5 rounded-md bg-white border border-emerald-200 font-mono text-[11px] text-emerald-900"
                >
                  {en.relawanId}
                </span>
              ))}
              {importPreview.entries.length > 12 && (
                <span className="px-2 py-0.5 text-[11px] text-emerald-700 font-semibold">
                  +{importPreview.entries.length - 12} lainnya
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={importing || importPreview.freshCount === 0}
                onClick={handleConfirmImport}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50"
              >
                {importing
                  ? 'Mengimpor ke Database...'
                  : `Inject ${importPreview.freshCount} ID Baru ke Database`}
              </button>
              <button
                type="button"
                onClick={() => setImportPreview(null)}
                className="px-3 py-2 rounded-xl border border-emerald-300 text-emerald-800 font-semibold"
              >
                Batal
              </button>
            </div>
          </div>
        )}

        {/* Single Add Form */}
        <form onSubmit={handleAddSubmit} className="space-y-3">
          <div className="grid sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                ID Relawan / Kode Amil
              </label>
              <input
                type="text"
                value={addForm.relawanId}
                onChange={(e) => setAddForm((p) => ({ ...p, relawanId: e.target.value.toUpperCase() }))}
                placeholder="Contoh: MIL01 atau AAS01"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono uppercase focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Email Google (opsional)
              </label>
              <input
                type="email"
                value={addForm.email}
                onChange={(e) => setAddForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="Kosongkan jika belum tahu Gmail"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Nama Lengkap (opsional)
              </label>
              <input
                type="text"
                value={addForm.name}
                onChange={(e) => setAddForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Nama relawan / operator"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-[1fr_1fr_1fr_auto] gap-2.5 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Peran</label>
              <select
                value={addForm.role}
                onChange={(e) => setAddForm((p) => ({ ...p, role: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:border-emerald-600"
              >
                <option value="relawan">Relawan Zakat</option>
                <option value="keuangan">Operator Keuangan</option>
                <option value="admin">Admin / Pimpinan</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Klaster Relawan
              </label>
              <select
                value={addForm.cluster}
                onChange={(e) => setAddForm((p) => ({ ...p, cluster: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:border-emerald-600"
              >
                <option value="Umum">Umum (BSI Yakesma)</option>
                <option value="Salimah">Salimah (Yakesma Babel)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Asal Domisili
              </label>
              <select
                value={addForm.proda}
                onChange={(e) => setAddForm((p) => ({ ...p, proda: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:border-emerald-600"
              >
                {(settings.prodaList || []).map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={savingAdd}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              {savingAdd
                ? 'Menyimpan...'
                : addForm.email.trim()
                ? 'Simpan & Pra-registrasi'
                : 'Tambahkan ID Relawan'}
            </button>
          </div>

          {addForm.cluster === 'Salimah' && (
            <div>
              <label className="block text-[11px] font-semibold text-fuchsia-800 mb-1">
                Salimah Bangka Belitung/PD
              </label>
              <select
                value={addForm.salimahPd || SALIMAH_PD_LIST[0]}
                onChange={(e) => setAddForm((p) => ({ ...p, salimahPd: e.target.value }))}
                className="w-full rounded-xl border border-fuchsia-300 bg-fuchsia-50/40 px-3 py-2 text-xs font-medium focus:outline-none focus:border-fuchsia-600"
              >
                {SALIMAH_PD_LIST.map((pd) => (
                  <option key={pd} value={pd}>
                    {pd}
                  </option>
                ))}
              </select>
            </div>
          )}

          {addError && (
            <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
              {addError}
            </div>
          )}
        </form>
      </div>

      {/* 3. Master Daftar ID Relawan (Admin-only, hidden from relawan) */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-bold text-sm text-slate-900 inline-flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-emerald-600" />
                Master Daftar ID Relawan ({rosterStats.total})
              </div>
              <div className="text-[11px] text-slate-500">
                Hanya terlihat oleh Admin. Klik tombol <b>Umum / Salimah</b> di tiap baris untuk menandai anggota klaster Salimah sekaligus memilih <b>PW/PD Salimah</b>-nya.
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                Tertaut: {rosterStats.linked}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                Tersedia: {rosterStats.available}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-fuchsia-50 text-fuchsia-700 border border-fuchsia-200">
                Salimah: {rosterStats.salimah}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={rosterSearch}
                onChange={(e) => {
                  setRosterSearch(e.target.value);
                  setVisibleCount(30);
                }}
                placeholder="Cari kode ID (misal AAS01), nama, email, atau PD Salimah..."
                className="w-full rounded-xl border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-semibold">
              {[
                ['all', 'Semua'],
                ['available', 'Tersedia'],
                ['linked', 'Tertaut'],
                ['salimah', 'Salimah'],
              ].map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setRosterFilter(k);
                    setVisibleCount(30);
                  }}
                  className={`px-2.5 py-1 rounded-lg transition ${
                    rosterFilter === k ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredRoster.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            {rosterStats.total === 0
              ? 'Belum ada ID Relawan di database. Klik "Inject 256 ID Excel Bawaan" di atas.'
              : 'Tidak ada ID yang cocok dengan filter pencarian.'}
          </div>
        ) : (
          <>
            <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
              {filteredRoster.slice(0, visibleCount).map((r) => {
                const isSalimah = r.cluster === 'Salimah';
                const realName = canViewRelawanNames && identityMap ? (identityMap.get(r.relawanId)?.realName || '') : '';
                return (
                  <div
                    key={r.relawanId}
                    className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50/60"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <span className="font-mono font-bold text-xs px-2 py-0.5 rounded-lg bg-slate-100 text-slate-900 border border-slate-200 shrink-0">
                        {r.relawanId}
                      </span>
                      <div className="min-w-0">
                        {realName && (
                          <div className="inline-flex items-center gap-1 text-xs font-bold text-indigo-800 truncate max-w-full">
                            <Lock className="w-3 h-3 shrink-0" />
                            <span className="truncate">{realName}</span>
                          </div>
                        )}
                        {r.status === 'linked' ? (
                          <>
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {r.linkedName || r.label || r.linkedEmail}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {r.linkedEmail} {r.proda ? `· ${normalizeDomisiliName(r.proda)}` : ''}
                            </div>
                          </>
                        ) : (
                          <div className="text-xs text-slate-500 truncate">
                            {r.label ? `${r.label} · ` : ''}Belum ditautkan ke Gmail
                            {r.proda ? ` · ${normalizeDomisiliName(r.proda)}` : ''}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {isSalimah && (
                        <select
                          aria-label={`Salimah PD untuk ${r.relawanId}`}
                          disabled={togglingId === r.relawanId}
                          value={r.salimahPd || SALIMAH_PD_LIST[0]}
                          onChange={(e) => handleChangeSalimahPd(r, e.target.value)}
                          className="rounded-lg border border-fuchsia-300 bg-fuchsia-50 px-2 py-0.5 text-[10px] font-semibold text-fuchsia-800 focus:outline-none disabled:opacity-50"
                        >
                          {SALIMAH_PD_LIST.map((pd) => (
                            <option key={pd} value={pd}>
                              {pd}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        disabled={togglingId === r.relawanId}
                        onClick={() => handleToggleCluster(r)}
                        title="Klik untuk ganti Klaster Umum / Salimah"
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition disabled:opacity-50 ${
                          isSalimah
                            ? 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-300 hover:bg-fuchsia-100'
                            : 'bg-white text-slate-500 border-slate-200 hover:border-fuchsia-300 hover:text-fuchsia-700'
                        }`}
                      >
                        {isSalimah ? 'Salimah' : 'Umum'}
                      </button>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          r.status === 'linked'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-50 text-slate-500 border-slate-200'
                        }`}
                      >
                        {r.status === 'linked' ? 'Tertaut' : 'Tersedia'}
                      </span>
                      {r.status === 'available' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteRoster(r)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          title={`Hapus ID ${r.relawanId}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {filteredRoster.length > visibleCount && (
              <div className="p-2.5 border-t border-slate-100 text-center bg-slate-50/50">
                <button
                  type="button"
                  onClick={() => setVisibleCount((c) => c + 50)}
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                >
                  Tampilkan lebih banyak ({filteredRoster.length - visibleCount} tersisa)
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
