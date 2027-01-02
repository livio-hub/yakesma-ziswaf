import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  HardDrive,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { STATUS_META, fmtDate, formatBankAccountValue, normalizeDomisiliName, rp } from '../lib/constants';
import {
  buildSampleCsv,
  findMutationMatch,
  parseBankCsv,
} from '../lib/csvParser';
import { importBankMutationsToDb } from '../lib/dataService';
import BackupPanel from './BackupPanel';
import PaginationBar from './PaginationBar';

const PAGE_SIZE = 20;

export default function OperatorPortal({
  activeTab,
  profile,
  settings,
  donors,
  donations,
  dbMutations,
  localMutations,
  setLocalMutations,
  onNavigateTab,
  onSelectDonation,
  showToast,
}) {
  const [prodaFilter, setProdaFilter] = useState('Semua');
  const [payFilter, setPayFilter] = useState('Semua');
  const [histFilter, setHistFilter] = useState('Semua');
  const [pendingSearch, setPendingSearch] = useState('');
  const [mutasiSearch, setMutasiSearch] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [pendingPage, setPendingPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);

  // CSV state
  const [csvStorageMode, setCsvStorageMode] = useState('db'); // 'db' | 'session'
  const [csvBank, setCsvBank] = useState(() =>
    formatBankAccountValue(settings.bankAccounts?.[0])
  );
  const [importing, setImporting] = useState(false);
  const [csvNotice, setCsvNotice] = useState('');

  // Combine persisted DB mutations + session-only browser mutations
  const allMutations = useMemo(
    () => [
      ...localMutations.map((m) => ({ ...m, isLocal: true })),
      ...dbMutations.map((m) => ({ ...m, isLocal: false })),
    ],
    [localMutations, dbMutations]
  );

  const pendingDonations = useMemo(
    () => donations.filter((d) => d.status === 'pending'),
    [donations]
  );

  const verifiedDonations = useMemo(
    () => donations.filter((d) => d.status === 'verified'),
    [donations]
  );

  const verifiedTotal = useMemo(
    () => verifiedDonations.reduce((sum, d) => sum + (Number(d.totalAmount) || 0), 0),
    [verifiedDonations]
  );

  const rejectedCount = useMemo(
    () => donations.filter((d) => d.status === 'rejected').length,
    [donations]
  );

  const matchMap = useMemo(() => {
    const map = {};
    for (const d of pendingDonations) {
      map[d.id] = findMutationMatch(d, allMutations);
    }
    return map;
  }, [pendingDonations, allMutations]);

  const filteredPending = useMemo(() => {
    const q = pendingSearch.trim().toLowerCase();
    return pendingDonations.filter((d) => {
      if (prodaFilter !== 'Semua' && normalizeDomisiliName(d.proda) !== prodaFilter) return false;
      if (payFilter === 'Transfer' && d.paymentMethod !== 'Transfer') return false;
      if (payFilter === 'Tunai' && d.paymentMethod !== 'Cash') return false;
      if (q) {
        const hay = `${d.regNo} ${d.donorName} ${d.amilName} ${normalizeDomisiliName(d.proda)} ${d.donorWa}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [pendingDonations, prodaFilter, payFilter, pendingSearch]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return donations
      .filter((d) => d.status !== 'pending')
      .filter((d) => {
        if (histFilter === 'Sah' && d.status !== 'verified') return false;
        if (histFilter === 'Ditolak' && d.status !== 'rejected') return false;
        if (q) {
          const hay = `${d.regNo} ${d.donorName} ${d.amilName} ${d.bszNumber || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [donations, histFilter, historySearch]);

  useEffect(() => {
    setPendingPage(1);
  }, [prodaFilter, payFilter, pendingSearch]);

  useEffect(() => {
    setHistoryPage(1);
  }, [histFilter, historySearch]);

  const safePendingPage = Math.min(pendingPage, Math.max(1, Math.ceil(filteredPending.length / PAGE_SIZE)));
  const pagedPending = useMemo(
    () => filteredPending.slice((safePendingPage - 1) * PAGE_SIZE, safePendingPage * PAGE_SIZE),
    [filteredPending, safePendingPage]
  );

  const safeHistoryPage = Math.min(historyPage, Math.max(1, Math.ceil(filteredHistory.length / PAGE_SIZE)));
  const pagedHistory = useMemo(
    () => filteredHistory.slice((safeHistoryPage - 1) * PAGE_SIZE, safeHistoryPage * PAGE_SIZE),
    [filteredHistory, safeHistoryPage]
  );

  const handleCsvUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCsvNotice('');
    setImporting(true);
    try {
      const text = await file.text();
      const {
        rows,
        skippedDebits,
        resolvedBank,
        detectedAccountLabel,
        detectedPeriod,
        error,
      } = parseBankCsv(text, csvBank, settings.bankAccounts || []);
      if (error) {
        setCsvNotice(`Gagal: ${error}`);
        return;
      }

      const activeBank = resolvedBank || csvBank;
      if (detectedAccountLabel && detectedAccountLabel !== csvBank) {
        setCsvBank(detectedAccountLabel);
      }
      const metaTag = [
        detectedAccountLabel ? `Rekening terdeteksi otomatis: ${detectedAccountLabel}` : `Rekening: ${activeBank}`,
        detectedPeriod ? `Periode: ${detectedPeriod}` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      if (csvStorageMode === 'session') {
        const existingSet = new Set(localMutations.map((m) => m.fingerprint));
        const fresh = rows
          .filter((r) => !existingSet.has(r.fingerprint))
          .map((r, idx) => ({
            ...r,
            id: `local_${Date.now()}_${idx}`,
            matchedDonationId: '',
            matchedRegNo: '',
            uploadedAt: new Date().toISOString(),
            isLocal: true,
          }));
        setLocalMutations((prev) => [...fresh, ...prev]);
        setCsvNotice(
          `Berhasil memuat ${fresh.length} baris mutasi kredit ke sesi browser (${skippedDebits} baris debit dilewati). ${metaTag}. Data tidak disimpan ke server.`
        );
        showToast(`${fresh.length} mutasi ${activeBank} dimuat di sesi browser.`);
      } else {
        const res = await importBankMutationsToDb(rows, dbMutations, profile);
        setCsvNotice(
          `Berhasil menyimpan ${res.added} baris mutasi kredit ke database (${res.skippedDuplicates} duplikat & ${skippedDebits} debit dilewati). ${metaTag}. File CSV mentah tidak disimpan.`
        );
        showToast(`${res.added} baris mutasi ${activeBank} tersimpan & siap dicocokkan.`);
      }
    } catch (err) {
      setCsvNotice(`Gagal memproses CSV: ${err.message}`);
    } finally {
      setImporting(false);
    }
  };

  const downloadSample = () => {
    const csv = buildSampleCsv(csvBank, pendingDonations);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `contoh_mutasi_${csvBank.toLowerCase()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (activeTab === 'antrean') {
    const matchedCount = pendingDonations.filter((d) => Boolean(matchMap[d.id])).length;
    const cashCount = pendingDonations.filter((d) => d.paymentMethod === 'Cash').length;
    const openVerifiedHistory = () => {
      setHistFilter('Sah');
      onNavigateTab?.('riwayat');
    };

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-center">
            <div className="text-xl sm:text-2xl font-bold text-amber-700 tabular-nums">{pendingDonations.length}</div>
            <div className="text-[11px] font-semibold text-amber-800">Antrean Pending</div>
            <div className="text-[10px] text-amber-700/80 mt-0.5">Menunggu verifikasi</div>
          </div>
          <div className="rounded-2xl bg-teal-50 border border-teal-200 p-3 text-center">
            <div className="text-xl sm:text-2xl font-bold text-teal-700 tabular-nums">{matchedCount}</div>
            <div className="text-[11px] font-semibold text-teal-800">Cocok Mutasi CSV</div>
            <div className="text-[10px] text-teal-700/80 mt-0.5">Dari antrean pending</div>
          </div>
          <div className="rounded-2xl bg-sky-50 border border-sky-200 p-3 text-center">
            <div className="text-xl sm:text-2xl font-bold text-sky-700 tabular-nums">{cashCount}</div>
            <div className="text-[11px] font-semibold text-sky-800">Pending Tunai</div>
            <div className="text-[10px] text-sky-700/80 mt-0.5">Antrean serah terima</div>
          </div>
          <button
            type="button"
            onClick={openVerifiedHistory}
            className="rounded-2xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100/70 transition p-3 text-center"
          >
            <div className="text-xl sm:text-2xl font-bold text-emerald-700 tabular-nums">{verifiedDonations.length}</div>
            <div className="text-[11px] font-semibold text-emerald-800">Sudah SAH ›</div>
            <div className="text-[10px] font-medium text-emerald-700/90 mt-0.5 truncate tabular-nums">
              {rp(verifiedTotal)}
            </div>
          </button>
        </div>

        {/* Search & Filters */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={pendingSearch}
              onChange={(e) => setPendingSearch(e.target.value)}
              placeholder="Cari donatur, relawan, atau no. registrasi..."
              className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 py-2.5 text-sm focus:outline-none focus:border-emerald-600"
            />
          </div>
          <div className="flex gap-1.5 overflow-x-auto scroll-hide">
            {['Semua', 'Transfer', 'Tunai'].map((p) => (
              <button
                key={p}
                onClick={() => setPayFilter(p)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap ${
                  payFilter === p
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5 overflow-x-auto scroll-hide">
            {['Semua', ...(settings.prodaList || []).map((p) => p.name)].map((p) => (
              <button
                key={p}
                onClick={() => setProdaFilter(p)}
                className={`px-3 py-1 rounded-full text-xs font-medium border whitespace-nowrap ${
                  prodaFilter === p
                    ? 'bg-slate-800 text-white border-slate-800'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {/* List */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="divide-y divide-slate-100">
            {filteredPending.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 space-y-2.5">
                <p>Tidak ada transaksi yang menunggu verifikasi.</p>
                {pendingDonations.length === 0 && verifiedDonations.length > 0 && (
                  <button
                    type="button"
                    onClick={openVerifiedHistory}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold transition"
                  >
                    Lihat {verifiedDonations.length} transaksi SAH ({rp(verifiedTotal)}) di Riwayat ›
                  </button>
                )}
              </div>
            ) : (
              pagedPending.map((d) => {
                const m = matchMap[d.id];
                const isCash = d.paymentMethod === 'Cash';
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onSelectDonation(d, m)}
                    className="w-full text-left p-4 hover:bg-slate-50 transition flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-slate-900 truncate">{d.donorName}</span>
                        <span className="text-[11px] font-mono text-slate-400">{d.regNo}</span>
                      </div>
                      <div className="text-xs text-slate-600 truncate">
                        {(d.items || []).map((i) => i.akad).join(', ')}
                      </div>
                      <div className="flex items-center gap-2 flex-wrap text-[11px]">
                        <span className="text-slate-500">
                          {d.amilName} · {normalizeDomisiliName(d.proda)} · {fmtDate(d.donationDate)}
                        </span>
                        {isCash ? (
                          <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 font-semibold border border-sky-200">
                            Tunai (Relawan)
                          </span>
                        ) : m ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
                            Mutasi Cocok
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-semibold border border-rose-200">
                            Belum di Mutasi
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-sm sm:text-base text-slate-900 tabular-nums">
                        {rp(d.totalAmount)}
                      </div>
                      <div className="text-[11px] text-emerald-700 font-semibold mt-1">Periksa ›</div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
          <PaginationBar
            page={safePendingPage}
            totalItems={filteredPending.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPendingPage}
          />
        </div>
      </div>
    );
  }

  if (activeTab === 'mutasi') {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h2 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                Impor Mutasi Rekening Koran (CSV)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Langsung unggah <b>file CSV raw unduhan dari Internet Banking BSI</b> tanpa perlu dirapikan manual — nomor rekening (7087589506 / 7231422212), periode, dan baris kredit terdeteksi otomatis. File mentah tidak disimpan.
              </p>
            </div>
            <button
              type="button"
              onClick={downloadSample}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700"
            >
              <Download className="w-3.5 h-3.5" /> Contoh CSV
            </button>
          </div>

          {/* Storage mode selector */}
          <div className="grid sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setCsvStorageMode('db')}
              className={`p-3 rounded-xl border text-left transition ${
                csvStorageMode === 'db'
                  ? 'border-emerald-600 bg-emerald-50'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-xs text-slate-900">
                <Database className="w-4 h-4 text-emerald-600" />
                Simpan Baris Kredit (Rekomendasi)
              </div>
              <p className="text-[11px] text-slate-600 mt-1">
                Sinkron antar HP & laptop operator, anti-duplikat otomatis, dan tercatat di riwayat audit.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setCsvStorageMode('session')}
              className={`p-3 rounded-xl border text-left transition ${
                csvStorageMode === 'session'
                  ? 'border-emerald-600 bg-emerald-50'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-xs text-slate-900">
                <HardDrive className="w-4 h-4 text-sky-600" />
                Mode Sesi Browser Saja
              </div>
              <p className="text-[11px] text-slate-600 mt-1">
                Diproses di memori browser saja, tidak disimpan ke server. Hilang saat tab ditutup.
              </p>
            </button>
          </div>

          <div className="grid sm:grid-cols-[240px_1fr] gap-2.5 items-center">
            <select
              value={csvBank}
              onChange={(e) => setCsvBank(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-xs sm:text-sm font-semibold bg-white"
            >
              {(settings.bankAccounts || []).map((b) => {
                const val = formatBankAccountValue(b);
                return (
                  <option key={val} value={val}>
                    {val}
                  </option>
                );
              })}
            </select>
            <label className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer transition">
              <Upload className="w-4 h-4" />
              <span>{importing ? 'Memproses CSV...' : `Unggah CSV Mutasi ${csvBank}`}</span>
              <input type="file" accept=".csv,text/csv" onChange={handleCsvUpload} className="hidden" />
            </label>
          </div>

          {csvNotice && (
            <div className="rounded-xl bg-slate-100 border border-slate-200 p-3 text-xs text-slate-700">
              {csvNotice}
            </div>
          )}
        </div>

        {/* Mutations list */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-sm text-slate-900">
                Daftar Mutasi Kredit ({allMutations.length})
              </div>
              {localMutations.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setLocalMutations([]);
                    showToast('Mutasi sesi browser dibersihkan.');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Bersihkan Sesi ({localMutations.length})
                </button>
              )}
            </div>
            {allMutations.length > 0 && (
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={mutasiSearch}
                  onChange={(e) => setMutasiSearch(e.target.value)}
                  placeholder="Cari nama pengirim, no. referensi (FT...), tanggal, atau nominal..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs focus:outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>
            )}
          </div>

          {allMutations.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Belum ada data mutasi bank. Unggah file CSV rekening koran (seperti format BSI) di atas.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {allMutations
                .filter((m) => {
                  const q = mutasiSearch.trim().toLowerCase();
                  if (!q) return true;
                  return `${m.bank} ${m.mutationDate} ${m.amount} ${m.description}`.toLowerCase().includes(q);
                })
                .slice(0, 120)
                .map((m) => {
                  const linkedDonation =
                    donations.find((d) => d.id === m.matchedDonationId) ||
                    pendingDonations.find((d) => matchMap[d.id]?.mutation?.id === m.id);

                  return (
                    <div key={m.id} className="p-3.5 flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-bold">
                            {m.bank}
                          </span>
                          <span className="text-xs text-slate-500">{m.mutationDate}</span>
                          {m.isLocal && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 text-[10px] font-semibold">
                              Sesi Browser
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-700 break-words">{m.description}</div>
                        <div>
                          {m.matchedRegNo ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                              <CheckCircle2 className="w-3 h-3" /> Terverifikasi {m.matchedRegNo}
                            </span>
                          ) : linkedDonation ? (
                            <button
                              type="button"
                              onClick={() => onSelectDonation(linkedDonation, matchMap[linkedDonation.id] || { mutation: m, confidence: 'nominal', label: 'Bank + Nominal' })}
                              className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-0.5 rounded-full border border-emerald-200"
                            >
                              Cocok dengan {linkedDonation.regNo} ({linkedDonation.donorName}) ›
                            </button>
                          ) : (
                            <span className="text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                              Belum ada laporan relawan
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="font-bold text-sm text-emerald-700 tabular-nums whitespace-nowrap">
                        +{rp(m.amount)}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeTab === 'backup') {
    return (
      <BackupPanel
        roleScope="operator"
        profile={profile}
        settings={settings}
        donors={donors}
        donations={donations}
        dbMutations={dbMutations}
        showToast={showToast}
      />
    );
  }

  // Tab Riwayat Operator
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <div className="flex flex-wrap gap-1.5">
          {[
            ['Semua', `Semua (${verifiedDonations.length + rejectedCount})`],
            ['Sah', `Sah (${verifiedDonations.length})`],
            ['Ditolak', `Ditolak (${rejectedCount})`],
          ].map(([f, lbl]) => (
            <button
              key={f}
              onClick={() => setHistFilter(f)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                histFilter === f
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            placeholder="Cari no. BSZ / donatur..."
            className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs focus:outline-none focus:border-emerald-600"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="divide-y divide-slate-100">
          {filteredHistory.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">Belum ada riwayat verifikasi.</div>
          ) : (
            pagedHistory.map((d) => {
              const st = STATUS_META[d.status] || STATUS_META.pending;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onSelectDonation(d, null)}
                  className="w-full text-left p-4 hover:bg-slate-50 transition flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-slate-900">{d.donorName}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.badgeClass}`}>
                        {st.label}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 truncate">
                      {d.regNo}
                      {d.bszNumber ? ` · ${d.bszNumber}` : ''} · {d.paymentMethod === 'Cash' ? 'Tunai' : 'Transfer'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Relawan: {d.amilName} ({normalizeDomisiliName(d.proda)}) · Verifikator: {d.verifiedByName || '-'}
                    </div>
                  </div>
                  <div className="font-bold text-sm tabular-nums whitespace-nowrap">{rp(d.totalAmount)}</div>
                </button>
              );
            })
          )}
        </div>
        <PaginationBar
          page={safeHistoryPage}
          totalItems={filteredHistory.length}
          pageSize={PAGE_SIZE}
          onPageChange={setHistoryPage}
        />
      </div>
    </div>
  );
}
