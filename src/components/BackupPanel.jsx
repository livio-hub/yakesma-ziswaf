import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  HardDrive,
  Images,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { BOOTSTRAP_ADMIN_EMAIL, normalizeDomisiliName, rp, todayIso } from '../lib/constants';
import { downloadCsvReport } from '../lib/csvParser';
import {
  fetchAllDonationProofs,
  getDonationProof,
  pruneVerifiedProofsBefore,
  resetTestData,
} from '../lib/dataService';
import {
  buildZipBlob,
  dataUrlToBytes,
  downloadBlobFile,
  sanitizeZipFileName,
} from '../lib/zipBuilder';

function timestampSlug() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
}

function downloadJsonFile(filename, data) {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function BackupPanel({
  roleScope = 'operator', // 'admin' | 'operator'
  profile,
  settings,
  users = [],
  relawanRoster = [],
  donors = [],
  donations = [],
  dbMutations = [],
  auditLogs = [],
  showToast,
}) {
  const [includeProofImages, setIncludeProofImages] = useState(false);
  const [exportingJson, setExportingJson] = useState(false);
  const [verifyResult, setVerifyResult] = useState(null);

  // Proof JPG ZIP export state (defaults from period start up to today)
  const [proofStartDate, setProofStartDate] = useState(() => {
    const today = todayIso();
    const pStart = settings?.periodStartDate || '2026-12-27';
    return pStart <= today ? pStart : today;
  });
  const [proofEndDate, setProofEndDate] = useState(() => todayIso());
  const [exportingZip, setExportingZip] = useState(false);

  // Archive photo cleanup state (Admin only)
  const [cutoffDate, setCutoffDate] = useState(() => todayIso());
  const [confirmBackedUp, setConfirmBackedUp] = useState(false);
  const [pruning, setPruning] = useState(false);
  const [pruneNotice, setPruneNotice] = useState('');

  // Reset test data state (Bootstrap Owner only)
  const [resetIncludeUsers, setResetIncludeUsers] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetNotice, setResetNotice] = useState('');

  const isAdminScope = roleScope === 'admin';
  const isBootstrapOwner =
    isAdminScope &&
    String(profile?.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
  const testUsersCount = useMemo(
    () =>
      users.filter((u) => {
        const em = String(u.email || '').toLowerCase();
        return (
          u.uid !== profile?.uid &&
          u.role !== 'admin' &&
          em !== BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
        );
      }).length,
    [users, profile?.uid]
  );
  const linkedRosterCount = useMemo(
    () => relawanRoster.filter((r) => r.status === 'linked').length,
    [relawanRoster]
  );
  const verifiedTotal = donations
    .filter((d) => d.status === 'verified')
    .reduce((sum, d) => sum + (Number(d.totalAmount) || 0), 0);

  // Estimate Firestore photo & text storage usage vs 1 GiB (1024 MB) free tier
  const storageStats = useMemo(() => {
    let proofBytes = 0;
    let proofCount = 0;
    for (const d of donations) {
      const sz = Number(d.proofSizeBytes) || (d.proofImageData ? d.proofImageData.length : 0);
      if (sz > 0) {
        proofBytes += sz;
        proofCount += 1;
      }
    }
    const textBytes = donations.length * 2500 + donors.length * 600 + dbMutations.length * 500 + auditLogs.length * 400;
    const totalMb = (proofBytes + textBytes) / (1024 * 1024);
    const pct = Math.min(100, Math.round((totalMb / 1024) * 1000) / 10);
    return {
      proofCount,
      proofMb: proofBytes / (1024 * 1024),
      totalMb,
      pct,
    };
  }, [donations, donors, dbMutations, auditLogs]);

  const eligiblePruneCount = useMemo(
    () =>
      donations.filter(
        (d) =>
          d.status === 'verified' &&
          d.hasProofDoc === true &&
          d.donationDate &&
          String(d.donationDate) <= String(cutoffDate)
      ).length,
    [donations, cutoffDate]
  );

  const handleJsonBackup = async () => {
    setExportingJson(true);
    try {
      const slug = timestampSlug();
      let proofsMap = {};
      if (includeProofImages && isAdminScope) {
        proofsMap = await fetchAllDonationProofs();
      }

      const cleanedDonations = donations.map((d) => {
        if (!includeProofImages) {
          const { proofImageData, ...rest } = d;
          return {
            ...rest,
            hasProofImage: Boolean(proofImageData || d.hasProofDoc),
          };
        }
        const attachedProof = d.proofImageData || proofsMap[d.id]?.imageData || '';
        return {
          ...d,
          proofImageData: attachedProof,
        };
      });

      const payload = {
        app: 'Panziswil Babel',
        backupVersion: '1.1',
        scope: roleScope,
        includeProofImages,
        exportedAt: new Date().toISOString(),
        exportedBy: {
          uid: profile.uid,
          name: profile.name,
          email: profile.email,
          role: profile.role,
        },
        summary: {
          periodLabel: settings.periodLabel,
          targetAmount: settings.targetAmount,
          donationsCount: cleanedDonations.length,
          verifiedTotalAmount: verifiedTotal,
          donorsCount: donors.length,
          bankMutationsCount: dbMutations.length,
          ...(isAdminScope ? { usersCount: users.length, auditLogsCount: auditLogs.length } : {}),
        },
        data: {
          donations: cleanedDonations,
          donors,
          bank_mutations: dbMutations,
          ...(isAdminScope
            ? {
                app_settings: settings,
                users,
                audit_logs: auditLogs,
              }
            : {}),
        },
      };

      const suffix = includeProofImages ? 'lengkap' : 'ringkas';
      downloadJsonFile(`backup_panziswil_babel_${roleScope}_${suffix}_${slug}.json`, payload);
      showToast(`Backup JSON (${suffix}) berhasil diunduh.`);
    } catch (err) {
      showToast(`Gagal membuat backup JSON: ${err.message}`);
    } finally {
      setExportingJson(false);
    }
  };

  const filteredProofDonations = useMemo(() => {
    const from = String(proofStartDate || '');
    const to = String(proofEndDate || '');
    return donations.filter((d) => {
      const hasPhoto = Boolean(d.hasProofDoc || d.proofImageData);
      if (!hasPhoto) return false;
      const dt = String(d.donationDate || '').slice(0, 10);
      if (from && dt && dt < from) return false;
      if (to && dt && dt > to) return false;
      return true;
    });
  }, [donations, proofStartDate, proofEndDate]);

  const handleDownloadProofsZip = async () => {
    if (filteredProofDonations.length === 0) {
      showToast('Tidak ada foto bukti pada rentang tanggal tersebut.');
      return;
    }
    setExportingZip(true);
    try {
      let proofsMap = {};
      if (isAdminScope) {
        proofsMap = await fetchAllDonationProofs();
      } else {
        const toFetch = filteredProofDonations.filter((d) => !d.proofImageData && d.hasProofDoc);
        for (let i = 0; i < toFetch.length; i += 8) {
          const chunk = toFetch.slice(i, i + 8);
          const results = await Promise.all(chunk.map((d) => getDonationProof(d.id).catch(() => null)));
          results.forEach((docData, idx) => {
            if (docData?.imageData) {
              proofsMap[chunk[idx].id] = docData;
            }
          });
        }
      }

      const usedNames = new Set();
      const entries = [];
      for (const d of filteredProofDonations) {
        const dataUrl = d.proofImageData || proofsMap[d.id]?.imageData || '';
        const decoded = dataUrlToBytes(dataUrl);
        if (!decoded) continue;

        const dt = String(d.donationDate || 'tanpa-tanggal').slice(0, 10);
        const reg = sanitizeZipFileName(d.regNo || d.id);
        const donor = sanitizeZipFileName(d.donorName || 'donatur').slice(0, 45);
        let fileName = `${dt}_${reg}_${donor}.${decoded.ext}`;
        let seq = 2;
        while (usedNames.has(fileName.toLowerCase())) {
          fileName = `${dt}_${reg}_${donor}_${seq}.${decoded.ext}`;
          seq += 1;
        }
        usedNames.add(fileName.toLowerCase());
        entries.push({
          name: fileName,
          bytes: decoded.bytes,
          date: d.createdAt ? new Date(d.createdAt) : new Date(),
        });
      }

      if (entries.length === 0) {
        showToast('Foto bukti pada periode ini sudah dibersihkan dari arsip server atau kosong.');
        return;
      }

      const zipBlob = buildZipBlob(entries);
      const rangeSlug = `${proofStartDate || 'awal'}_sd_${proofEndDate || todayIso()}`;
      downloadBlobFile(`bukti_transfer_panziswil_babel_${rangeSlug}.zip`, zipBlob);
      showToast(`Berhasil mengunduh ${entries.length} foto bukti asli (.ZIP).`);
    } catch (err) {
      showToast(`Gagal menyiapkan ZIP foto bukti: ${err.message}`);
    } finally {
      setExportingZip(false);
    }
  };

  const handlePruneProofs = async () => {
    if (!confirmBackedUp) return;
    setPruning(true);
    setPruneNotice('');
    try {
      const res = await pruneVerifiedProofsBefore(cutoffDate, donations, profile);
      if (res.deletedCount === 0) {
        setPruneNotice('Tidak ada foto bukti terpisah pada periode tersebut yang masih tersimpan.');
      } else {
        const freedMb = (res.freedBytes / (1024 * 1024)).toFixed(2);
        setPruneNotice(
          `Berhasil membersihkan ${res.deletedCount} foto bukti arsip (~${freedMb} MB dibebaskan). Seluruh data teks transaksi & BSZ tetap utuh.`
        );
        showToast(`${res.deletedCount} foto arsip berhasil dibersihkan.`);
      }
      setConfirmBackedUp(false);
    } catch (err) {
      setPruneNotice(`Gagal membersihkan foto: ${err.message}`);
    } finally {
      setPruning(false);
    }
  };

  const handleResetTestData = async () => {
    if (!isBootstrapOwner) return;
    if (resetConfirmText.trim().toUpperCase() !== 'RESET UJI COBA') return;
    setResetting(true);
    setResetNotice('');
    try {
      const counts = await resetTestData({ includeTestUsers: resetIncludeUsers }, profile);
      const summary = `Reset berhasil! Dihapus: ${counts.donations} transaksi, ${counts.proofs} foto bukti, ${counts.donors} data donatur, ${counts.mutations} mutasi bank${
        resetIncludeUsers
          ? `, ${counts.users} akun non-admin (${counts.unlinkedRoster} ID Relawan dikembalikan ke Tersedia)`
          : ''
      }. Data Master (256 ID, 2 Rekening BSI, 24 Akad & Admin) tetap utuh.`;
      setResetNotice(summary);
      setResetConfirmText('');
      setResetIncludeUsers(false);
      showToast('Data uji coba berhasil dibersihkan.');
    } catch (err) {
      setResetNotice(`Gagal mereset data uji coba: ${err.message}`);
    } finally {
      setResetting(false);
    }
  };

  const handleCsvDonations = () => {
    const slug = timestampSlug();
    downloadCsvReport(
      `backup_transaksi_panziswil_babel_${slug}.csv`,
      [
        'No Registrasi',
        'No BSZ',
        'Tanggal',
        'Jam',
        'Status',
        'Revisi Ke',
        'Asal Domisili',
        'ID Amil',
        'Relawan',
        'Donatur',
        'Kategori',
        'No WA',
        'Email',
        'Rek Pengirim',
        'Metode',
        'Rekening Tujuan',
        'Rincian Akad',
        'Total (Rp)',
        'Verifikator',
        'Waktu Verifikasi',
        'Alasan Tolak',
      ],
      donations.map((d) => [
        d.regNo,
        d.bszNumber || '',
        d.donationDate,
        d.transferTime || '',
        d.status,
        d.revisionCount || 0,
        normalizeDomisiliName(d.proda),
        d.amilId,
        d.amilName,
        d.donorName,
        d.donorCategory,
        d.donorWa,
        d.donorEmail || '',
        d.senderAccountName || '',
        d.paymentMethod,
        d.destinationAccount,
        (d.items || []).map((i) => `${i.akad}: ${i.amount}`).join(' | '),
        d.totalAmount,
        d.verifiedByName || '',
        d.verifiedAt || '',
        d.rejectionReason || '',
      ])
    );
    showToast('Backup CSV Transaksi berhasil diunduh.');
  };

  const handleCsvDonors = () => {
    const slug = timestampSlug();
    downloadCsvReport(
      `backup_donatur_panziswil_babel_${slug}.csv`,
      ['Nama Donatur', 'Kategori', 'No WA', 'Email', 'Alamat', 'Asal Domisili'],
      donors.map((d) => [
        d.name,
        d.category,
        d.wa,
        d.email || '',
        d.address || '',
        normalizeDomisiliName(d.proda),
      ])
    );
    showToast('Backup CSV Donatur berhasil diunduh.');
  };

  const handleCsvMutations = () => {
    const slug = timestampSlug();
    downloadCsvReport(
      `backup_mutasi_bank_${slug}.csv`,
      ['Bank', 'Tanggal Mutasi', 'Nominal Kredit (Rp)', 'Deskripsi', 'Cocok RegNo', 'Diunggah Oleh', 'Waktu Unggah'],
      dbMutations.map((m) => [
        m.bank,
        m.mutationDate,
        m.amount,
        m.description,
        m.matchedRegNo || '',
        m.uploadedByName || '',
        m.uploadedAt || '',
      ])
    );
    showToast('Backup CSV Mutasi Bank berhasil diunduh.');
  };

  const handleCsvAudit = () => {
    const slug = timestampSlug();
    downloadCsvReport(
      `backup_audit_log_${slug}.csv`,
      ['Waktu', 'Aksi', 'Tipe', 'No Registrasi', 'Pelaku', 'Peran', 'Ringkasan'],
      auditLogs.map((l) => [
        l.createdAt,
        l.action,
        l.entityType,
        l.regNo || '',
        l.actorName,
        l.actorRole,
        l.summary,
      ])
    );
    showToast('Backup CSV Audit Log berhasil diunduh.');
  };

  const handleVerifyBackupFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed?.data || !Array.isArray(parsed.data.donations)) {
        setVerifyResult({ ok: false, message: 'Format file bukan backup Panziswil Babel yang valid.' });
        return;
      }
      const dList = parsed.data.donations || [];
      const sahSum = dList
        .filter((d) => d.status === 'verified')
        .reduce((s, d) => s + (Number(d.totalAmount) || 0), 0);
      setVerifyResult({
        ok: true,
        fileName: file.name,
        exportedAt: parsed.exportedAt,
        exportedBy: parsed.exportedBy?.name || '-',
        donationsCount: dList.length,
        donorsCount: (parsed.data.donors || []).length,
        mutationsCount: (parsed.data.bank_mutations || []).length,
        usersCount: (parsed.data.users || []).length,
        includeProofImages: Boolean(parsed.includeProofImages),
        sahSum,
      });
    } catch {
      setVerifyResult({ ok: false, message: 'File JSON rusak atau tidak dapat dibaca.' });
    }
  };

  return (
    <div className="space-y-4">
      {/* Summary & Backup */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-bold text-base text-slate-900 flex items-center gap-2">
              <Database className="w-5 h-5 text-emerald-600" />
              Backup Data {isAdminScope ? 'Lengkap (Admin)' : 'Operasional (Operator)'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unduh salinan data secara berkala (bulanan / akhir periode tahunan) ke komputer atau Google Drive lembaga sebagai arsip cadangan.
            </p>
          </div>
          <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
            <div className="text-lg font-bold text-slate-900">{donations.length}</div>
            <div className="text-[11px] text-slate-500">Transaksi</div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
            <div className="text-lg font-bold text-slate-900">{donors.length}</div>
            <div className="text-[11px] text-slate-500">Donatur</div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
            <div className="text-lg font-bold text-slate-900">{dbMutations.length}</div>
            <div className="text-[11px] text-slate-500">Mutasi Bank</div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
            <div className="text-lg font-bold text-slate-900">
              {isAdminScope ? users.length : donations.filter((d) => d.status === 'verified').length}
            </div>
            <div className="text-[11px] text-slate-500">
              {isAdminScope ? 'Pengguna' : 'Transaksi SAH'}
            </div>
          </div>
        </div>

        {/* Full JSON Backup */}
        <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <FileJson className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="font-bold text-sm text-emerald-950">Arsip Snapshot Lengkap (.JSON)</div>
              <p className="text-xs text-emerald-800 mt-0.5">
                Menyimpan seluruh data {isAdminScope ? 'transaksi, donatur, mutasi bank, pengguna, master data, dan audit log' : 'transaksi, donatur, dan mutasi bank'} dalam satu file cadangan terstruktur.
              </p>
            </div>
          </div>

          {isAdminScope && (
            <label className="flex items-center gap-2 text-xs text-emerald-900 cursor-pointer">
              <input
                type="checkbox"
                checked={includeProofImages}
                onChange={(e) => setIncludeProofImages(e.target.checked)}
                className="accent-emerald-600 rounded"
              />
              <span>Sertakan foto bukti transfer/kuitansi (unduh dari penyimpanan lampiran untuk arsip tahunan penuh)</span>
            </label>
          )}

          <button
            type="button"
            disabled={exportingJson}
            onClick={handleJsonBackup}
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {exportingJson
              ? 'Menyiapkan File Backup...'
              : `Unduh Backup JSON (${includeProofImages && isAdminScope ? 'Lengkap + Foto' : 'Ringkas'})`}
          </button>
        </div>

        {/* Download Proof Images as real JPG files (.ZIP) with date range */}
        <div className="rounded-2xl bg-sky-50/70 border border-sky-200 p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <Images className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="font-bold text-sm text-sky-950">Unduh Semua Foto Bukti Transfer (.ZIP — File .JPG Asli)</div>
              <p className="text-xs text-sky-800 mt-0.5">
                Mengunduh foto bukti transfer sebagai file <b>.jpg asli</b> yang rapi (format nama: <span className="font-mono">Tanggal_NoReg_Donatur.jpg</span>) di dalam 1 arsip <b>.zip</b> sesuai periode tanggal.
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-sky-900 mb-1">Dari Tanggal</label>
              <input
                type="date"
                value={proofStartDate}
                max={proofEndDate || todayIso()}
                onChange={(e) => setProofStartDate(e.target.value)}
                className="w-full rounded-xl border border-sky-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-sky-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-sky-900 mb-1">Sampai Tanggal</label>
              <input
                type="date"
                value={proofEndDate}
                min={proofStartDate || undefined}
                onChange={(e) => setProofEndDate(e.target.value)}
                className="w-full rounded-xl border border-sky-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs text-sky-900">
            <span>
              Foto bukti ditemukan pada periode ini: <b>{filteredProofDonations.length} file</b>
            </span>
            <button
              type="button"
              onClick={() => {
                const today = todayIso();
                const pStart = settings?.periodStartDate || '2026-12-27';
                setProofStartDate(pStart <= today ? pStart : today);
                setProofEndDate(today);
              }}
              className="text-[11px] font-semibold text-sky-700 hover:underline"
            >
              Reset s/d Hari Ini
            </button>
          </div>

          <button
            type="button"
            disabled={exportingZip || filteredProofDonations.length === 0}
            onClick={handleDownloadProofsZip}
            className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {exportingZip
              ? 'Mengemas Foto ke .ZIP...'
              : `Unduh ${filteredProofDonations.length} Foto Bukti (.ZIP)`}
          </button>
        </div>

        {/* Excel/CSV Backup */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <FileSpreadsheet className="w-4 h-4 text-sky-600" />
            Backup Tabel Spreadsheet (.CSV — siap buka di Excel)
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCsvDonations}
              className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/40 text-xs font-semibold text-slate-800 transition"
            >
              <span>Backup Transaksi ({donations.length})</span>
              <Download className="w-4 h-4 text-emerald-600 shrink-0" />
            </button>
            <button
              type="button"
              onClick={handleCsvDonors}
              className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/40 text-xs font-semibold text-slate-800 transition"
            >
              <span>Backup Data Donatur ({donors.length})</span>
              <Download className="w-4 h-4 text-emerald-600 shrink-0" />
            </button>
            <button
              type="button"
              onClick={handleCsvMutations}
              className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/40 text-xs font-semibold text-slate-800 transition"
            >
              <span>Backup Mutasi Bank ({dbMutations.length})</span>
              <Download className="w-4 h-4 text-emerald-600 shrink-0" />
            </button>
            {isAdminScope && (
              <button
                type="button"
                onClick={handleCsvAudit}
                className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/40 text-xs font-semibold text-slate-800 transition"
              >
                <span>Backup Audit Log ({auditLogs.length})</span>
                <Download className="w-4 h-4 text-emerald-600 shrink-0" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Admin Storage Usage & Archive Photo Cleanup */}
      {isAdminScope && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                <Archive className="w-4 h-4 text-amber-600" />
                Kapasitas Penyimpanan & Arsip Foto Tahunan
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Foto bukti dimuat hanya saat detail dibuka agar hemat kuota. Di akhir tahun, Anda bisa membersihkan foto bukti transaksi SAH lama setelah mengunduh Backup JSON Lengkap.
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-slate-600">
                Estimasi terpakai ({storageStats.proofCount} lampiran foto + data teks)
              </span>
              <span className="font-bold text-slate-900 tabular-nums">
                {storageStats.totalMb.toFixed(2)} MB / 1.024 MB ({storageStats.pct}%)
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  storageStats.pct > 75 ? 'bg-rose-500' : storageStats.pct > 45 ? 'bg-amber-500' : 'bg-emerald-600'
                }`}
                style={{ width: `${Math.max(1, storageStats.pct)}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-3">
            <div className="grid sm:grid-cols-2 gap-2.5 items-end">
              <div>
                <label className="block text-[11px] font-semibold text-amber-950 mb-1">
                  Bersihkan foto bukti SAH sampai tanggal
                </label>
                <input
                  type="date"
                  value={cutoffDate}
                  onChange={(e) => setCutoffDate(e.target.value)}
                  className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs"
                />
              </div>
              <div className="text-xs text-amber-900">
                Transaksi SAH memenuhi syarat: <b>{eligiblePruneCount} transaksi</b>
                <div className="text-[11px] text-amber-800">
                  Data teks nominal, donatur, laporan & BSZ tetap utuh.
                </div>
              </div>
            </div>

            <label className="flex items-start gap-2 text-xs text-amber-950 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmBackedUp}
                onChange={(e) => setConfirmBackedUp(e.target.checked)}
                className="accent-amber-600 mt-0.5 rounded"
              />
              <span>
                Saya sudah mengunduh <b>Backup JSON (Lengkap + Foto)</b> di atas dan menyimpannya dengan aman di Google Drive / komputer lembaga.
              </span>
            </label>

            <button
              type="button"
              disabled={!confirmBackedUp || pruning || eligiblePruneCount === 0}
              onClick={handlePruneProofs}
              className="w-full py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition"
            >
              <Trash2 className="w-4 h-4" />
              {pruning
                ? 'Membersihkan Foto Arsip...'
                : `Bersihkan Foto Bukti Arsip (${eligiblePruneCount} Transaksi)`}
            </button>

            {pruneNotice && (
              <div className="rounded-lg bg-white border border-amber-200 px-3 py-2 text-xs text-slate-700">
                {pruneNotice}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reset Data Uji Coba (Khusus Pemilik Utama) */}
      {isBootstrapOwner && (
        <div className="bg-white border-2 border-rose-200 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-xs">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 grid place-items-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-sm text-rose-950 flex items-center gap-1.5 flex-wrap">
                Reset Data Uji Coba
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                  Khusus Pemilik Utama
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                Gunakan setelah selesai menguji semua alur untuk mengosongkan kembali data transaksi, foto bukti, donatur, dan mutasi CSV.
                <b> Master 256 ID Relawan, 2 Rekening BSI, 24 Akad, Pengaturan Periode, dan akun Admin tetap utuh.</b>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl bg-rose-50/70 border border-rose-100 p-2">
              <div className="font-bold text-base text-rose-800 tabular-nums">{donations.length}</div>
              <div className="text-[11px] text-rose-700">Transaksi & Foto</div>
            </div>
            <div className="rounded-xl bg-rose-50/70 border border-rose-100 p-2">
              <div className="font-bold text-base text-rose-800 tabular-nums">{donors.length}</div>
              <div className="text-[11px] text-rose-700">Data Donatur</div>
            </div>
            <div className="rounded-xl bg-rose-50/70 border border-rose-100 p-2">
              <div className="font-bold text-base text-rose-800 tabular-nums">{dbMutations.length}</div>
              <div className="text-[11px] text-rose-700">Mutasi CSV</div>
            </div>
          </div>

          <label className="flex items-start gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={resetIncludeUsers}
              onChange={(e) => setResetIncludeUsers(e.target.checked)}
              className="accent-rose-600 mt-0.5 rounded"
            />
            <span>
              <b>Sekalian reset akun Relawan/Operator uji coba ({testUsersCount} akun non-admin)</b> dan kembalikan tautan ID Relawan-nya ({linkedRosterCount} ID tertaut) ke status <b>Tersedia</b>. Akun Admin tidak akan dihapus.
            </span>
          </label>

          <div className="space-y-2">
            <label className="block text-[11px] font-semibold text-rose-900">
              Ketik <span className="font-mono bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">RESET UJI COBA</span> untuk mengaktifkan tombol hapus:
            </label>
            <div className="grid sm:grid-cols-[1fr_auto] gap-2">
              <input
                type="text"
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value)}
                placeholder="Ketik: RESET UJI COBA"
                className="w-full rounded-xl border border-rose-300 px-3 py-2 text-xs font-mono uppercase focus:outline-none focus:border-rose-600"
              />
              <button
                type="button"
                disabled={
                  resetting ||
                  resetConfirmText.trim().toUpperCase() !== 'RESET UJI COBA' ||
                  (donations.length === 0 &&
                    donors.length === 0 &&
                    dbMutations.length === 0 &&
                    (!resetIncludeUsers || testUsersCount === 0))
                }
                onClick={handleResetTestData}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 transition"
              >
                <RotateCcw className="w-4 h-4" />
                {resetting ? 'Membersihkan Data...' : 'Hapus & Reset Data Uji Coba'}
              </button>
            </div>
          </div>

          {resetNotice && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
              {resetNotice}
            </div>
          )}
        </div>
      )}

      {/* Verify Backup Integrity */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <div className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
              <HardDrive className="w-4 h-4 text-slate-600" />
              Cek Integritas File Backup (.JSON)
            </div>
            <p className="text-xs text-slate-500">
              Periksa isi file backup Anda tanpa mengubah data yang sedang aktif.
            </p>
          </div>
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Pilih File JSON
            <input type="file" accept=".json,application/json" onChange={handleVerifyBackupFile} className="hidden" />
          </label>
        </div>

        {verifyResult && (
          <div
            className={`rounded-xl p-3 text-xs border ${
              verifyResult.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {verifyResult.ok ? (
              <div className="space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" /> File Backup Valid: {verifyResult.fileName}
                </div>
                <div>
                  Dibuat oleh <b>{verifyResult.exportedBy}</b> pada{' '}
                  {new Date(verifyResult.exportedAt).toLocaleString('id-ID')}
                </div>
                <div>
                  Isi: <b>{verifyResult.donationsCount}</b> transaksi (SAH: <b>{rp(verifyResult.sahSum)}</b>),{' '}
                  <b>{verifyResult.donorsCount}</b> donatur, <b>{verifyResult.mutationsCount}</b> mutasi bank
                  {verifyResult.usersCount ? `, ${verifyResult.usersCount} pengguna` : ''} · Foto bukti:{' '}
                  <b>{verifyResult.includeProofImages ? 'Termasuk' : 'Ringkas'}</b>.
                </div>
              </div>
            ) : (
              <div>{verifyResult.message}</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
