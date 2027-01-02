import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Download,
  Lock,
  Plus,
  Save,
  Search,
  Shield,
  Trash2,
} from 'lucide-react';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  DEFAULT_AKAD_CATALOG,
  DEFAULT_BANK_ACCOUNTS,
  ROLE_META,
  SALIMAH_PD_LIST,
  SEGMENTS,
  canProfileViewRelawanNames,
  evaluateTarget,
  fmtDateTime,
  formatBankAccountValue,
  formatSalimahPdLabel,
  isBootstrapAdminProfile,
  isTargetExemptRelawan,
  matchBankAccountForDonation,
  normalizeDomisiliName,
  rp,
} from '../lib/constants';
import { downloadCsvReport } from '../lib/csvParser';
import { normalizeRelawanId } from '../lib/relawanImport';
import {
  deleteStaffInvite,
  saveAppSettings,
  updateUserByAdmin,
} from '../lib/dataService';
import BackupPanel from './BackupPanel';
import AdminRosterSection from './AdminRosterSection';
import AdminRelawanNamesSection from './AdminRelawanNamesSection';
import ReceiptSeriesChart from './ReceiptSeriesChart';
import {
  DonutChartCard,
  VerticalColumnChartCard,
} from './DashboardCharts';

const PRODA_SHORT = {
  'Kota Pangkal Pinang': 'P. Pinang',
  'Kab. Bangka': 'Bangka',
  'Kab. Bangka Barat': 'Babar',
  'Kab. Bangka Tengah': 'Bateng',
  'Kab. Bangka Selatan': 'Basel',
  'Kab. Belitung': 'Belitung',
  'Kab. Belitung Timur': 'Beltim',
};

const SALIMAH_SHORT = {
  'PW Bangka Belitung': 'PW',
  'PD Bangka Barat': 'Babar',
  'PD Bangka Selatan': 'Basel',
  'PD Bangka Tengah': 'Bateng',
  'PD Bangka': 'Bangka',
  'PD Pangkalpinang': 'PKP',
  'PD Belitung': 'Belitung',
  'PD Belitung Timur': 'Beltim',
};

const SEGMENT_HEX = {
  Zakat: '#059669',
  'Infak/Sedekah': '#0284c7',
  Wakaf: '#d97706',
  'DSKL/Fidyah': '#7c3aed',
};

export default function AdminPortal({
  activeTab,
  profile,
  settings,
  users,
  staffInvites = [],
  relawanRoster = [],
  relawanIdentities = [],
  donors,
  donations,
  dbMutations,
  auditLogs,
  showToast,
}) {
  const isBootstrapOwner = isBootstrapAdminProfile(profile);
  const canViewNames = canProfileViewRelawanNames(profile);
  const identityMap = useMemo(() => {
    const map = new Map();
    if (!canViewNames) return map;
    relawanIdentities.forEach((x) => {
      const key = normalizeRelawanId(x.relawanId || x.id);
      if (key) map.set(key, x);
    });
    return map;
  }, [relawanIdentities, canViewNames]);

  const getRealNameForId = (amilId) => {
    if (!canViewNames || !amilId) return '';
    return identityMap.get(normalizeRelawanId(amilId))?.realName || '';
  };

  const [selectedAccountKey, setSelectedAccountKey] = useState('ALL');
  const [targetFilter, setTargetFilter] = useState('Semua');
  const [editingUser, setEditingUser] = useState(null);
  const [savingUser, setSavingUser] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('all'); // all | verified | pending_approval | unclaimed
  const [userRoleFilter, setUserRoleFilter] = useState('all'); // all | admin | keuangan | relawan

  // Master data state
  const [draft, setDraft] = useState(() => ({ ...settings }));
  useEffect(() => {
    setDraft({ ...settings });
  }, [settings]);
  const [newBank, setNewBank] = useState({
    bank: '',
    accountNumber: '',
    accountHolder: 'Panziswil Babel',
    cluster: 'Umum',
  });
  const [newAkad, setNewAkad] = useState({ name: '', segment: 'Infak/Sedekah', defaultProgram: 'Umum' });
  const [savingSettings, setSavingSettings] = useState(false);

  const verifiedDonations = useMemo(
    () => donations.filter((d) => d.status === 'verified'),
    [donations]
  );

  const pendingDonations = useMemo(
    () => donations.filter((d) => d.status === 'pending'),
    [donations]
  );

  const pendingCount = pendingDonations.length;

  const totalVerified = useMemo(
    () => verifiedDonations.reduce((sum, d) => sum + (Number(d.totalAmount) || 0), 0),
    [verifiedDonations]
  );

  // Per-Rekening Breakdown (Total & Masing-masing Rekening + Tunai)
  const accountStats = useMemo(() => {
    const accounts = settings.bankAccounts || DEFAULT_BANK_ACCOUNTS;
    const buckets = accounts.map((acc) => {
      const key = formatBankAccountValue(acc);
      return {
        key,
        label: acc.bank,
        accountNumber: acc.accountNumber || '-',
        accountHolder: acc.accountHolder || '-',
        cluster: acc.cluster === 'Salimah' ? 'Salimah' : 'Umum',
        total: 0,
        txCount: 0,
        pendingTotal: 0,
        pendingCount: 0,
      };
    });

    const cashBucket = {
      key: '__cash_operator__',
      label: 'Tunai (Serah Terima Operator)',
      accountNumber: 'Kas Tunai',
      accountHolder: 'Operator Keuangan',
      cluster: 'Umum',
      total: 0,
      txCount: 0,
      pendingTotal: 0,
      pendingCount: 0,
    };

    const otherBucket = {
      key: '__other__',
      label: 'Rekening Lainnya',
      accountNumber: '-',
      accountHolder: 'Lainnya',
      cluster: 'Umum',
      total: 0,
      txCount: 0,
      pendingTotal: 0,
      pendingCount: 0,
    };

    const byKey = new Map(buckets.map((b) => [b.key, b]));
    byKey.set('__cash_operator__', cashBucket);
    byKey.set('__other__', otherBucket);

    verifiedDonations.forEach((d) => {
      const k = matchBankAccountForDonation(d, accounts);
      const bucket = byKey.get(k) || otherBucket;
      bucket.total += Number(d.totalAmount) || 0;
      bucket.txCount += 1;
    });

    pendingDonations.forEach((d) => {
      const k = matchBankAccountForDonation(d, accounts);
      const bucket = byKey.get(k) || otherBucket;
      bucket.pendingTotal += Number(d.totalAmount) || 0;
      bucket.pendingCount += 1;
    });

    const list = [...buckets, cashBucket];
    if (otherBucket.txCount > 0 || otherBucket.pendingCount > 0) {
      list.push(otherBucket);
    }
    const max = Math.max(...list.map((b) => b.total), 1);
    return { list, max, byKey };
  }, [settings.bankAccounts, verifiedDonations, pendingDonations]);

  const scopedVerifiedDonations = useMemo(() => {
    if (selectedAccountKey === 'ALL') return verifiedDonations;
    const accounts = settings.bankAccounts || DEFAULT_BANK_ACCOUNTS;
    return verifiedDonations.filter(
      (d) => matchBankAccountForDonation(d, accounts) === selectedAccountKey
    );
  }, [verifiedDonations, selectedAccountKey, settings.bankAccounts]);

  const scopedTotalVerified = useMemo(
    () => scopedVerifiedDonations.reduce((sum, d) => sum + (Number(d.totalAmount) || 0), 0),
    [scopedVerifiedDonations]
  );

  // Per Relawan Zakat stats (pisahkan relawan bertarget vs relawan baru berkode AMIL-)
  const amilStats = useMemo(() => {
    const relawanUsers = users.filter((u) => u.active !== false);
    return relawanUsers
      .map((u) => {
        const mine = verifiedDonations.filter((d) => d.amilUid === u.uid);
        const achieved = mine.reduce((s, d) => s + (Number(d.totalAmount) || 0), 0);
        const targetExempt = isTargetExemptRelawan(u);
        const evalTarget = evaluateTarget(achieved, settings.targetAmount);
        return { user: u, achieved, txCount: mine.length, targetExempt, evalTarget };
      })
      .sort((a, b) => b.achieved - a.achieved);
  }, [users, verifiedDonations, settings.targetAmount]);

  const targetedAmilStats = useMemo(
    () => amilStats.filter((a) => !a.targetExempt),
    [amilStats]
  );

  const exemptAmilStats = useMemo(
    () =>
      amilStats.filter(
        (a) => a.targetExempt && (a.user.idStatus || 'verified') === 'verified'
      ),
    [amilStats]
  );

  const userClusterByUid = useMemo(() => {
    const map = new Map();
    users.forEach((u) => map.set(u.uid, u.cluster === 'Salimah' ? 'Salimah' : 'Umum'));
    return map;
  }, [users]);

  const userSalimahPdByUid = useMemo(() => {
    const map = new Map();
    users.forEach((u) => {
      if (u.cluster === 'Salimah' && u.salimahPd) {
        map.set(u.uid, u.salimahPd);
      }
    });
    return map;
  }, [users]);

  // Per Asal Domisili (7 Kab/Kota Babel) — relawan klaster Umum saja (terpisah dari Salimah)
  const prodaStats = useMemo(() => {
    const umumDonations = scopedVerifiedDonations.filter(
      (d) => userClusterByUid.get(d.amilUid) !== 'Salimah'
    );
    const list = (settings.prodaList || []).map((p) => {
      const sum = umumDonations
        .filter((d) => normalizeDomisiliName(d.proda) === p.name)
        .reduce((acc, d) => acc + (Number(d.totalAmount) || 0), 0);
      return { name: p.name, code: p.code, total: sum };
    });
    const totalAll = list.reduce((s, x) => s + x.total, 0);
    const max = Math.max(...list.map((x) => x.total), 1);
    return { list, totalAll, max };
  }, [settings.prodaList, scopedVerifiedDonations, userClusterByUid]);

  // Per Segmen Akad — scoped by selected account on Dashboard
  const segmentStats = useMemo(() => {
    const keys = Object.keys(SEGMENTS);
    const list = keys.map((seg) => {
      const sum = scopedVerifiedDonations
        .flatMap((d) => d.items || [])
        .filter((it) => it.segment === seg)
        .reduce((acc, it) => acc + (Number(it.amount) || 0), 0);
      return { seg, total: sum };
    });
    const max = Math.max(...list.map((x) => x.total), 1);
    return { list, max };
  }, [scopedVerifiedDonations]);

  // Per Salimah Bangka Belitung/PD stats (from Salimah cluster relawan)
  const salimahPdStats = useMemo(() => {
    const list = SALIMAH_PD_LIST.map((pd) => {
      const sum = scopedVerifiedDonations
        .filter((d) => userSalimahPdByUid.get(d.amilUid) === pd)
        .reduce((acc, d) => acc + (Number(d.totalAmount) || 0), 0);
      return { pd, total: sum };
    });
    const totalAll = list.reduce((s, x) => s + x.total, 0);
    const max = Math.max(...list.map((x) => x.total), 1);
    return { list, totalAll, max };
  }, [scopedVerifiedDonations, userSalimahPdByUid]);

  const exportBySalimahPd = () => {
    const rows = salimahPdStats.list.map((x) => [x.pd, x.total]);
    rows.push(['TOTAL SALIMAH', salimahPdStats.totalAll]);
    downloadCsvReport(
      'laporan_panziswil_babel_per_salimah_pd.csv',
      ['Salimah Bangka Belitung/PD', 'Total Terverifikasi SAH (Rp)'],
      rows
    );
    showToast('Laporan Per Salimah Bangka Belitung/PD diunduh.');
  };

  const exportByAccount = () => {
    const rows = accountStats.list.map((b) => [
      b.label,
      b.accountNumber,
      b.accountHolder,
      b.cluster,
      b.txCount,
      b.total,
      b.pendingCount,
      b.pendingTotal,
    ]);
    rows.push([
      'TOTAL KESELURUHAN',
      '-',
      'Semua Rekening + Tunai',
      'Semua',
      verifiedDonations.length,
      totalVerified,
      pendingCount,
      pendingDonations.reduce((s, d) => s + (Number(d.totalAmount) || 0), 0),
    ]);
    downloadCsvReport(
      'laporan_panziswil_babel_per_rekening.csv',
      [
        'Rekening / Kanal',
        'No. Rekening',
        'Atas Nama',
        'Klaster',
        'Transaksi SAH',
        'Total SAH (Rp)',
        'Transaksi PENDING',
        'Total PENDING (Rp)',
      ],
      rows
    );
    showToast('Laporan Total & Per Rekening diunduh (CSV/Excel).');
  };

  const exportSingleAccountTransactions = (accountKey) => {
    const bucket = accountStats.byKey.get(accountKey);
    const label = bucket ? bucket.label : 'Semua Rekening';
    const accounts = settings.bankAccounts || DEFAULT_BANK_ACCOUNTS;
    const rows = (
      accountKey === 'ALL'
        ? verifiedDonations
        : verifiedDonations.filter((d) => matchBankAccountForDonation(d, accounts) === accountKey)
    ).map((d) => [
      d.regNo,
      d.bszNumber || '-',
      d.donationDate,
      normalizeDomisiliName(d.proda),
      d.amilId,
      d.amilName,
      userClusterByUid.get(d.amilUid) || 'Umum',
      formatSalimahPdLabel(userSalimahPdByUid.get(d.amilUid)) || '-',
      d.donorName,
      d.paymentMethod,
      d.destinationAccount,
      (d.items || []).map((i) => `${i.akad}:${i.amount}`).join(' | '),
      d.totalAmount,
      d.verifiedByName || '-',
    ]);
    const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    downloadCsvReport(
      `laporan_panziswil_${slug}.csv`,
      [
        'No Registrasi',
        'No BSZ',
        'Tanggal',
        'Asal Domisili',
        'ID Relawan',
        'Relawan',
        'Klaster',
        'Salimah PD',
        'Donatur',
        'Metode',
        'Rekening Tujuan',
        'Rincian Akad',
        'Total SAH (Rp)',
        'Verifikator',
      ],
      rows
    );
    showToast(`Laporan transaksi SAH (${label}) diunduh.`);
  };

  const exportBySegment = () => {
    downloadCsvReport(
      'laporan_panziswil_babel_per_segmen_akad.csv',
      ['Segmen Akad', 'Total Terverifikasi (Rp)'],
      segmentStats.list.map((s) => [s.seg, s.total])
    );
    showToast('Laporan per Segmen Akad diunduh (CSV/Excel).');
  };

  const exportByProda = () => {
    const rows = prodaStats.list.map((p) => [p.name, p.code, p.total]);
    rows.push(['TOTAL DOMISILI (UMUM)', '-', prodaStats.totalAll]);
    downloadCsvReport(
      'laporan_panziswil_babel_per_domisili_umum.csv',
      ['Asal Domisili (Klaster Umum)', 'Kode', 'Total Terverifikasi SAH (Rp)'],
      rows
    );
    showToast('Laporan per Asal Domisili 7 Kab/Kota (Klaster Umum) diunduh.');
  };

  const exportByAmil = () => {
    const allForCsv = [...targetedAmilStats, ...exemptAmilStats];
    const headers = canViewNames
      ? ['ID Relawan', 'Nama Asli (Rahasia)', 'Nama Tampil', 'Klaster', 'Salimah PD', 'Asal Domisili', 'Jumlah Transaksi SAH', 'Perolehan (Rp)', 'Target (Rp)', 'Status Target', 'Keterangan']
      : ['ID Relawan', 'Nama Relawan', 'Klaster', 'Salimah PD', 'Asal Domisili', 'Jumlah Transaksi SAH', 'Perolehan (Rp)', 'Target (Rp)', 'Status Target', 'Keterangan'];
    downloadCsvReport(
      'laporan_panziswil_babel_target_relawan.csv',
      headers,
      allForCsv.map((a) => {
        const base = [
          a.user.amilId,
          ...(canViewNames ? [getRealNameForId(a.user.amilId) || '-'] : []),
          a.user.name,
          a.user.cluster === 'Salimah' ? 'Salimah' : 'Umum',
          a.user.cluster === 'Salimah' ? (formatSalimahPdLabel(a.user.salimahPd) || '-') : '-',
          normalizeDomisiliName(a.user.proda),
          a.txCount,
          a.achieved,
          a.targetExempt ? 0 : settings.targetAmount,
          a.targetExempt ? 'Tanpa Target (Kode AMIL-)' : a.evalTarget.label,
          a.targetExempt ? 'Dikecualikan dari target' : a.evalTarget.diffText,
        ];
        return base;
      })
    );
    showToast('Laporan Target Relawan Zakat diunduh.');
  };

  const exportAllTransactions = () => {
    downloadCsvReport(
      'laporan_panziswil_babel_semua_transaksi.csv',
      [
        'No Registrasi',
        'No BSZ',
        'Tanggal',
        'Status',
        'Asal Domisili',
        'ID Relawan',
        'Relawan',
        'Klaster',
        'Salimah PD',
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
        normalizeDomisiliName(d.proda),
        d.amilId,
        d.amilName,
        userClusterByUid.get(d.amilUid) || 'Umum',
        formatSalimahPdLabel(userSalimahPdByUid.get(d.amilUid)) || '-',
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
    const belumCnt = targetedAmilStats.filter((a) => a.evalTarget.key === 'belum').length;
    const capaiCnt = targetedAmilStats.filter((a) => a.evalTarget.key === 'capai').length;
    const lewatCnt = targetedAmilStats.filter((a) => a.evalTarget.key === 'lewat').length;
    const activeBucket = selectedAccountKey === 'ALL' ? null : accountStats.byKey.get(selectedAccountKey);

    return (
      <div className="space-y-4">
        <div className="rounded-3xl bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-700 text-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="text-xs text-indigo-100">
                {activeBucket
                  ? `Dana Terverifikasi (SAH) · ${activeBucket.label} (${activeBucket.accountNumber})`
                  : `Total Keseluruhan Dana Terverifikasi (SAH) · ${settings.periodLabel}`}
              </div>
              <div className="text-3xl font-bold tabular-nums mt-1">
                {rp(activeBucket ? scopedTotalVerified : totalVerified)}
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                selectedAccountKey === 'ALL'
                  ? exportByAccount()
                  : exportSingleAccountTransactions(selectedAccountKey)
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition"
            >
              <Download className="w-3.5 h-3.5" />
              {activeBucket ? 'Unduh CSV Rekening Ini' : 'Unduh Rekap Per Rekening'}
            </button>
          </div>
          <div className="text-xs text-indigo-100 mt-2 flex flex-wrap gap-x-4 gap-y-1">
            <span>{scopedVerifiedDonations.length} transaksi SAH</span>
            <span>{activeBucket ? activeBucket.pendingCount : pendingCount} menunggu verifikasi</span>
            {activeBucket && (
              <span>Total semua rekening: {rp(totalVerified)}</span>
            )}
            {!activeBucket && (
              <span>Target minimal: {rp(settings.targetAmount)} / relawan</span>
            )}
          </div>
        </div>

        {/* Pelaporan Total & Masing-Masing Rekening */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-indigo-600" />
              <div>
                <div className="font-bold text-sm text-slate-900">
                  Pelaporan Total & Masing-Masing Rekening
                </div>
                <div className="text-[11px] text-slate-500">
                  Klik salah satu rekening untuk melihat rincian per Kab/Kota, Segmen Akad, dan grafik series khusus rekening tersebut.
                </div>
              </div>
            </div>
            {selectedAccountKey !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedAccountKey('ALL')}
                className="text-xs font-semibold text-indigo-700 hover:underline"
              >
                Tampilkan Total Semua Rekening
              </button>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-2.5">
            {/* Total Semua Rekening Card */}
            <button
              type="button"
              onClick={() => setSelectedAccountKey('ALL')}
              className={`text-left p-3.5 rounded-2xl border transition ${
                selectedAccountKey === 'ALL'
                  ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600'
                  : 'border-slate-200 bg-slate-50/70 hover:border-indigo-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-indigo-900">Semua Rekening + Tunai (Total)</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800">
                  100%
                </span>
              </div>
              <div className="text-lg font-bold text-slate-900 tabular-nums mt-1">{rp(totalVerified)}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {verifiedDonations.length} SAH · {pendingCount} pending
              </div>
            </button>

            {/* Individual Bank Account + Cash Cards */}
            {accountStats.list.map((acc) => {
              const pct = totalVerified > 0 ? Math.round((acc.total / totalVerified) * 100) : 0;
              const isSelected = selectedAccountKey === acc.key;
              return (
                <button
                  key={acc.key}
                  type="button"
                  onClick={() => setSelectedAccountKey(isSelected ? 'ALL' : acc.key)}
                  className={`text-left p-3.5 rounded-2xl border transition ${
                    isSelected
                      ? acc.cluster === 'Salimah'
                        ? 'border-fuchsia-600 bg-fuchsia-50/70 ring-1 ring-fuchsia-600'
                        : 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600'
                      : 'border-slate-200 bg-white hover:border-emerald-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                      <span className="text-xs font-bold text-slate-900 truncate">{acc.label}</span>
                      {acc.cluster === 'Salimah' && (
                        <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-fuchsia-100 text-fuchsia-800 border border-fuchsia-200">
                          Salimah
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-bold text-slate-500 tabular-nums shrink-0">
                      {pct}%
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono truncate mt-0.5">
                    {acc.accountNumber} · {acc.accountHolder}
                  </div>
                  <div className="text-lg font-bold text-slate-900 tabular-nums mt-1">{rp(acc.total)}</div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 mt-0.5">
                    <span>
                      {acc.txCount} SAH {acc.pendingCount > 0 ? `· ${acc.pendingCount} pending` : ''}
                    </span>
                    <span className="text-emerald-700 font-semibold">
                      {isSelected ? 'Aktif' : 'Lihat detail'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Grafik Series Capaian Penerimaan */}
        <ReceiptSeriesChart
          donations={scopedVerifiedDonations}
          startDate={settings.periodStartDate || '2026-12-27'}
          endDate={settings.periodEndDate || '2027-03-11'}
          scopeLabel={activeBucket ? activeBucket.label : 'Semua Rekening + Tunai'}
          showToast={showToast}
        />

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

        {/* 7 Kab/Kota Babel (Asal Domisili · Klaster Umum) — Grafik Batang Vertikal */}
        <VerticalColumnChartCard
          title={`Perolehan Per Asal Domisili (7 Kab/Kota Babel)${activeBucket ? ` (${activeBucket.label})` : ''}`}
          subtitle={`Khusus relawan klaster Umum (terpisah dari Salimah) · Total Umum: ${rp(prodaStats.totalAll)}`}
          accent="indigo"
          items={prodaStats.list.map((p) => ({
            key: p.name,
            label: p.name,
            shortLabel: PRODA_SHORT[p.name] || p.name.slice(0, 8),
            value: p.total,
          }))}
        />

        {/* Segmen Akad — Grafik Donat */}
        <DonutChartCard
          title={`Rekap Per Segmen Akad${activeBucket ? ` (${activeBucket.label})` : ''}`}
          items={segmentStats.list.map((s) => ({
            key: s.seg,
            label: s.seg,
            value: s.total,
            color: SEGMENT_HEX[s.seg] || '#059669',
            barClass: SEGMENTS[s.seg]?.barClass || 'bg-emerald-600',
          }))}
        />

        {/* Klaster Salimah Bangka Belitung/PD — Grafik Batang Vertikal */}
        <VerticalColumnChartCard
          title="Rekap Klaster Salimah Bangka Belitung/PD"
          subtitle={`Perolehan SAH relawan klaster Salimah per PW & 7 PD · Total Salimah: ${rp(salimahPdStats.totalAll)}`}
          accent="fuchsia"
          headerAction={
            <button
              type="button"
              onClick={exportBySalimahPd}
              className="inline-flex items-center gap-1 text-xs font-semibold text-fuchsia-700 hover:underline"
            >
              <Download className="w-3.5 h-3.5" /> Unduh CSV
            </button>
          }
          items={salimahPdStats.list.map((x) => ({
            key: x.pd,
            label: formatSalimahPdLabel(x.pd),
            shortLabel: SALIMAH_SHORT[x.pd] || x.pd.replace(/^(PW|PD)\s+/i, '').slice(0, 8),
            value: x.total,
          }))}
        />
      </div>
    );
  }

  if (activeTab === 'target') {
    const filtered = targetedAmilStats.filter((a) => {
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
            Target minimal: <b className="text-slate-800">{rp(settings.targetAmount)}</b> / relawan (ID resmi)
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden shadow-xs">
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">Tidak ada relawan pada kategori ini.</div>
          ) : (
            filtered.map(({ user, achieved, txCount, evalTarget }) => {
              const realName = getRealNameForId(user.amilId);
              return (
                <div key={user.uid} className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-sm text-slate-900 truncate">{user.name}</span>
                        {realName && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200">
                            <Lock className="w-2.5 h-2.5" /> {realName}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {user.amilId} · {normalizeDomisiliName(user.proda)} · {txCount} transaksi SAH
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
              );
            })
          )}
        </div>

        {exemptAmilStats.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <div className="font-bold text-xs text-slate-800">
                  Relawan Tanpa Target · Kode AMIL- ({exemptAmilStats.length})
                </div>
                <div className="text-[11px] text-slate-500">
                  Dikecualikan dari hitungan Belum/Capai/Lewat Target; perolehan SAH tetap masuk Dashboard & Rekap Salimah.
                </div>
              </div>
              <span className="font-bold text-xs text-emerald-700 tabular-nums shrink-0">
                {rp(exemptAmilStats.reduce((s, a) => s + a.achieved, 0))}
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {exemptAmilStats.map(({ user, achieved, txCount }) => {
                const realName = getRealNameForId(user.amilId);
                return (
                  <div key={user.uid} className="p-3.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-sm text-slate-900 truncate">{user.name}</span>
                        {realName && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200">
                            <Lock className="w-2.5 h-2.5" /> {realName}
                          </span>
                        )}
                        {user.cluster === 'Salimah' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-fuchsia-50 text-fuchsia-700 border border-fuchsia-200">
                            Salimah{user.salimahPd ? ` · ${formatSalimahPdLabel(user.salimahPd)}` : ''}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {user.amilId} · {normalizeDomisiliName(user.proda)} · {txCount} transaksi SAH
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-sm tabular-nums text-slate-900">{rp(achieved)}</div>
                      <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                        Tanpa Target
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (activeTab === 'pengguna') {
    const registeredEmails = new Set(users.map((u) => String(u.email || '').toLowerCase()));
    const pendingInvites = staffInvites.filter(
      (inv) => !registeredEmails.has(String(inv.email || '').toLowerCase())
    );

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
        {canViewNames && (
          <AdminRelawanNamesSection
            profile={profile}
            users={users}
            relawanIdentities={relawanIdentities}
            showToast={showToast}
          />
        )}

        <AdminRosterSection
          profile={profile}
          settings={settings}
          users={users}
          relawanRoster={relawanRoster}
          identityMap={identityMap}
          canViewRelawanNames={canViewNames}
          showToast={showToast}
        />

        {/* Pending Pre-Registered Invites */}
        {pendingInvites.length > 0 && (
          <div className="bg-white border border-amber-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-4 py-3 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-2">
              <div className="font-bold text-xs text-amber-900">
                Pra-registrasi Email Menunggu Login Pertama ({pendingInvites.length})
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
                        {inv.email} · {inv.amilId} · {normalizeDomisiliName(inv.proda)}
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
            Relawan yang login Google <b>tanpa pra-registrasi email</b> akan diminta mengetik manual <b>ID Relawan</b> (atau pilih Relawan Baru) lalu muncul di kotak <b>Permintaan Aktivasi</b> di atas untuk Anda setujui dalam 1 klik.
          </span>
        </div>

        {/* Active / Registered Users */}
        {(() => {
          const q = userSearch.trim().toLowerCase();
          const unclaimedCnt = users.filter((u) => u.idStatus === 'unclaimed').length;
          const pendingCnt = users.filter((u) => u.idStatus === 'pending_approval').length;
          const verifiedCnt = users.filter((u) => (u.idStatus || 'verified') === 'verified').length;
          const adminCnt = users.filter((u) => u.role === 'admin').length;
          const keuanganCnt = users.filter((u) => u.role === 'keuangan').length;
          const relawanCnt = users.filter((u) => (u.role || 'relawan') === 'relawan').length;
          const hasActiveFilter = userStatusFilter !== 'all' || userRoleFilter !== 'all' || Boolean(q);
          const filteredUsers = users.filter((u) => {
            const st = u.idStatus || 'verified';
            if (userStatusFilter !== 'all' && st !== userStatusFilter) return false;
            const roleKey = u.role || 'relawan';
            if (userRoleFilter !== 'all' && roleKey !== userRoleFilter) return false;
            if (q) {
              const realName = getRealNameForId(u.amilId);
              const hay = `${u.name || ''} ${realName} ${u.email || ''} ${u.amilId || ''} ${normalizeDomisiliName(u.proda)} ${u.salimahPd || ''}`.toLowerCase();
              if (!hay.includes(q)) return false;
            }
            return true;
          });

          return (
            <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden shadow-xs">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-xs text-slate-700">
                    Pengguna Sudah Login ({filteredUsers.length}
                    {filteredUsers.length !== users.length ? ` / ${users.length}` : ''})
                  </span>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Cari nama, email, ID, domisili..."
                      className="w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mr-0.5">Status:</span>
                    {[
                      ['all', `Semua (${users.length})`],
                      ['verified', `Aktif (${verifiedCnt})`],
                      ['pending_approval', `Menunggu (${pendingCnt})`],
                      ['unclaimed', `Belum Aktivasi ID (${unclaimedCnt})`],
                    ].map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setUserStatusFilter(k)}
                        className={`px-2.5 py-1 rounded-full border transition ${
                          userStatusFilter === k
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mr-0.5">Peran:</span>
                    {[
                      ['all', `Semua Peran (${users.length})`],
                      ['admin', `Admin / Pimpinan (${adminCnt})`],
                      ['keuangan', `Operator Keuangan (${keuanganCnt})`],
                      ['relawan', `Relawan Zakat (${relawanCnt})`],
                    ].map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setUserRoleFilter(k)}
                        className={`px-2.5 py-1 rounded-full border transition ${
                          userRoleFilter === k
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              {filteredUsers.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 space-y-2">
                  <p>Tidak ada pengguna yang cocok dengan filter / pencarian.</p>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setUserStatusFilter('all');
                        setUserRoleFilter('all');
                        setUserSearch('');
                      }}
                      className="px-3 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Reset Filter
                    </button>
                  )}
                </div>
              ) : (
                filteredUsers.map((u) => {
            const rMeta = ROLE_META[u.role] || ROLE_META.relawan;
            const isEdit = editingUser?.raw.uid === u.uid;
            const isPrimaryOwner =
              String(u.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
            const lockRoleOrActive = u.uid === profile.uid || isPrimaryOwner;
            const realName = getRealNameForId(u.amilId);
            return (
              <div key={u.uid} className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-slate-900">{u.name}</span>
                      {realName && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200">
                          <Lock className="w-2.5 h-2.5" /> {realName}
                        </span>
                      )}
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${rMeta.badgeClass}`}>
                        {rMeta.label}
                      </span>
                      {isPrimaryOwner && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white">
                          Pemilik Utama
                        </span>
                      )}
                      {isBootstrapOwner && !isPrimaryOwner && u.role === 'admin' && u.canViewRelawanNames === true && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          <Lock className="w-2.5 h-2.5" /> Akses Nama Asli
                        </span>
                      )}
                      {u.cluster === 'Salimah' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-fuchsia-50 text-fuchsia-700 border border-fuchsia-200">
                          Salimah{u.salimahPd ? ` · ${formatSalimahPdLabel(u.salimahPd)}` : ''}
                        </span>
                      )}
                      {u.idStatus === 'pending_approval' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                          Menunggu Persetujuan ID
                        </span>
                      )}
                      {u.idStatus === 'unclaimed' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                          Belum Aktivasi ID
                        </span>
                      )}
                      {u.active === false && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-600">
                          Nonaktif
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {u.email} · {u.amilId} · {normalizeDomisiliName(u.proda)}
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
                                proda: normalizeDomisiliName(u.proda),
                                cluster: u.cluster === 'Salimah' ? 'Salimah' : 'Umum',
                                salimahPd: u.salimahPd || SALIMAH_PD_LIST[0],
                                amilId: u.amilId,
                                active: u.active !== false,
                                canViewRelawanNames: u.canViewRelawanNames === true,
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
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">ID Relawan</label>
                        <input
                          type="text"
                          value={editingUser.form.amilId}
                          onChange={(e) =>
                            setEditingUser((p) => ({ ...p, form: { ...p.form, amilId: e.target.value.toUpperCase() } }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono uppercase"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Peran</label>
                        <select
                          value={editingUser.form.role}
                          disabled={lockRoleOrActive}
                          onChange={(e) =>
                            setEditingUser((p) => ({
                              ...p,
                              form: {
                                ...p.form,
                                role: e.target.value,
                                canViewRelawanNames: e.target.value === 'admin' ? p.form.canViewRelawanNames : false,
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs disabled:bg-slate-100"
                        >
                          <option value="relawan">Relawan Zakat</option>
                          <option value="keuangan">Operator Keuangan</option>
                          <option value="admin">Admin / Pimpinan</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Asal Domisili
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
                      <div className={editingUser.form.cluster === 'Salimah' ? '' : 'sm:col-span-2'}>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Klaster Relawan
                        </label>
                        <select
                          value={editingUser.form.cluster || 'Umum'}
                          onChange={(e) => {
                            const nextC = e.target.value;
                            setEditingUser((p) => ({
                              ...p,
                              form: {
                                ...p.form,
                                cluster: nextC,
                                salimahPd: nextC === 'Salimah' ? (p.form.salimahPd || SALIMAH_PD_LIST[0]) : '',
                              },
                            }));
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                        >
                          <option value="Umum">Umum (Rekening BSI Yakesma 7087589506)</option>
                          <option value="Salimah">Salimah (Rekening BSI Yakesma Babel 7231422212)</option>
                        </select>
                      </div>
                      {editingUser.form.cluster === 'Salimah' && (
                        <div>
                          <label className="block text-[11px] font-semibold text-fuchsia-700 mb-1">
                            Salimah Bangka Belitung/PD
                          </label>
                          <select
                            value={editingUser.form.salimahPd || SALIMAH_PD_LIST[0]}
                            onChange={(e) =>
                              setEditingUser((p) => ({ ...p, form: { ...p.form, salimahPd: e.target.value } }))
                            }
                            className="w-full rounded-lg border border-fuchsia-300 bg-fuchsia-50/40 px-2.5 py-2 text-xs font-medium"
                          >
                            {SALIMAH_PD_LIST.map((pd) => (
                              <option key={pd} value={pd}>
                                {formatSalimahPdLabel(pd)}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                    {isBootstrapOwner && !isPrimaryOwner && editingUser.form.role === 'admin' && (
                      <label className="flex items-center gap-2 rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-2 text-xs font-medium text-indigo-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editingUser.form.canViewRelawanNames === true}
                          onChange={(e) =>
                            setEditingUser((p) => ({
                              ...p,
                              form: { ...p.form, canViewRelawanNames: e.target.checked },
                            }))
                          }
                          className="accent-indigo-600"
                        />
                        <span>Izinkan Admin ini melihat Direktori Nama Asli ID Relawan (rahasia)</span>
                      </label>
                    )}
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
                })
              )}
            </div>
          );
        })()}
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
          relawanRoster={relawanRoster}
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
              ['Rekap Per Rekening (Total & Masing-Masing)', exportByAccount],
              ['Rekap Per Salimah Bangka Belitung/PD', exportBySalimahPd],
              ['Per Segmen Akad', exportBySegment],
              ['Per Asal Domisili (7 Kab/Kota)', exportByProda],
              ['Evaluasi Target Relawan (incl. Klaster & PD)', exportByAmil],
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
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Tanggal Mulai Periode (Grafik Series)
            </label>
            <input
              type="date"
              value={draft.periodStartDate || '2026-12-27'}
              onChange={(e) => setDraft((p) => ({ ...p, periodStartDate: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Tanggal Selesai Periode (Grafik Series)
            </label>
            <input
              type="date"
              value={draft.periodEndDate || '2027-03-11'}
              onChange={(e) => setDraft((p) => ({ ...p, periodEndDate: e.target.value }))}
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-bold text-sm text-slate-900">Rekening Penerimaan Lembaga</div>
            <div className="text-[11px] text-slate-500">
              Nomor rekening, atas nama, dan klaster dapat diubah langsung di bawah ini lalu klik Simpan Semua Master Data.
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setDraft((p) => ({
                ...p,
                bankAccounts: DEFAULT_BANK_ACCOUNTS.map((a) => ({ ...a })),
              }))
            }
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 underline"
          >
            Sinkronkan ke 2 Rekening Resmi
          </button>
        </div>
        <div className="space-y-2">
          {(draft.bankAccounts || []).map((acc, idx) => (
            <div key={idx} className="grid sm:grid-cols-[1fr_1fr_1fr_110px_auto] gap-2 items-center p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <input
                type="text"
                value={acc.bank}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    bankAccounts: p.bankAccounts.map((b, i) => (i === idx ? { ...b, bank: e.target.value } : b)),
                  }))
                }
                placeholder="Nama Bank / Rekening"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
              />
              <input
                type="text"
                value={acc.accountNumber}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    bankAccounts: p.bankAccounts.map((b, i) => (i === idx ? { ...b, accountNumber: e.target.value } : b)),
                  }))
                }
                placeholder="Nomor Rekening"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
              />
              <input
                type="text"
                value={acc.accountHolder}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    bankAccounts: p.bankAccounts.map((b, i) => (i === idx ? { ...b, accountHolder: e.target.value } : b)),
                  }))
                }
                placeholder="Atas Nama"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              />
              <select
                value={acc.cluster === 'Salimah' ? 'Salimah' : 'Umum'}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    bankAccounts: p.bankAccounts.map((b, i) => (i === idx ? { ...b, cluster: e.target.value } : b)),
                  }))
                }
                className="rounded-lg border border-slate-300 bg-white px-2 py-1.5"
              >
                <option value="Umum">Umum</option>
                <option value="Salimah">Salimah</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  setDraft((p) => ({ ...p, bankAccounts: p.bankAccounts.filter((_, i) => i !== idx) }))
                }
                className="text-rose-600 hover:text-rose-700 p-1.5 justify-self-end"
                title="Hapus rekening"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
        <div className="grid sm:grid-cols-5 gap-2">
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
          <input
            type="text"
            placeholder="Atas Nama"
            value={newBank.accountHolder}
            onChange={(e) => setNewBank((p) => ({ ...p, accountHolder: e.target.value }))}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <select
            value={newBank.cluster}
            onChange={(e) => setNewBank((p) => ({ ...p, cluster: e.target.value }))}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="Umum">Umum</option>
            <option value="Salimah">Salimah</option>
          </select>
          <button
            type="button"
            onClick={() => {
              if (!newBank.bank.trim() || !newBank.accountNumber.trim()) return;
              setDraft((p) => ({ ...p, bankAccounts: [...(p.bankAccounts || []), { ...newBank }] }));
              setNewBank({ bank: '', accountNumber: '', accountHolder: 'Panziswil Babel', cluster: 'Umum' });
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
            Sinkronkan ke {DEFAULT_AKAD_CATALOG.length} Akad Resmi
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
