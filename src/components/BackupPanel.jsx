import React, { useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  HardDrive,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { rp } from '../lib/constants';
import { downloadCsvReport } from '../lib/csvParser';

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
  donors = [],
  donations = [],
  dbMutations = [],
  auditLogs = [],
  showToast,
}) {
  const [includeProofImages, setIncludeProofImages] = useState(false);
  const [verifyResult, setVerifyResult] = useState(null);

  const isAdminScope = roleScope === 'admin';
  const verifiedTotal = donations
    .filter((d) => d.status === 'verified')
    .reduce((sum, d) => sum + (Number(d.totalAmount) || 0), 0);

  const handleJsonBackup = () => {
    const slug = timestampSlug();
    const cleanedDonations = donations.map((d) => {
      if (includeProofImages) return d;
      const { proofImageData, ...rest } = d;
      return {
        ...rest,
        hasProofImage: Boolean(proofImageData),
      };
    });

    const payload = {
      app: 'Panziswil Babel',
      backupVersion: '1.0',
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
        'Proda',
        'ID Amil',
        'Relawan',
        'Donatur',
        'Kategori',
        'No WA',
        'Email',
        'NPWP',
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
        d.proda,
        d.amilId,
        d.amilName,
        d.donorName,
        d.donorCategory,
        d.donorWa,
        d.donorEmail || '',
        d.donorNpwp || '',
        d.senderAccountName || '',
        d.paymentMethod,
        d.destinationAccount,
        (d.items || []).map((i) => `${i.akad} (${i.program}): ${i.amount}`).join(' | '),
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
      ['Nama Donatur', 'Kategori', 'No WA', 'Email', 'NPWP', 'Alamat', 'Proda'],
      donors.map((d) => [
        d.name,
        d.category,
        d.wa,
        d.email || '',
        d.npwp || '',
        d.address || '',
        d.proda,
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
      {/* Summary */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-bold text-base text-slate-900 flex items-center gap-2">
              <Database className="w-5 h-5 text-emerald-600" />
              Backup Data {isAdminScope ? 'Lengkap (Admin)' : 'Operasional (Operator)'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unduh salinan data secara berkala (mingguan / akhir bulan) ke komputer atau Google Drive lembaga sebagai arsip cadangan.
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

          <label className="flex items-center gap-2 text-xs text-emerald-900 cursor-pointer">
            <input
              type="checkbox"
              checked={includeProofImages}
              onChange={(e) => setIncludeProofImages(e.target.checked)}
              className="accent-emerald-600 rounded"
            />
            <span>Sertakan foto bukti transfer/kuitansi (ukuran file lebih besar, untuk arsip penuh)</span>
          </label>

          <button
            type="button"
            onClick={handleJsonBackup}
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition"
          >
            <Download className="w-4 h-4" />
            Unduh Backup JSON ({includeProofImages ? 'Lengkap + Foto' : 'Ringkas'})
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
