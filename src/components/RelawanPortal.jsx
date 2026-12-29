import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Building2,
  Lock,
  LogOut,
  Search,
} from 'lucide-react';
import {
  SEGMENTS,
  STATUS_META,
  evaluateTarget,
  fmtDate,
  formatSalimahPdLabel,
  isTargetExemptRelawan,
  normalizeDomisiliName,
  rp,
} from '../lib/constants';
import { updateOwnPhoneAndName } from '../lib/dataService';
import DonationForm from './DonationForm';
import PaginationBar from './PaginationBar';

const PAGE_SIZE = 20;

export default function RelawanPortal({
  activeTab,
  profile,
  settings,
  donors,
  myDonations,
  personalDonorDonations,
  editDonation,
  initialPay,
  onStartNew,
  onClearEdit,
  onNavigateTab,
  onSelectDonation,
  onLogout,
  showToast,
}) {
  const [statusFilter, setStatusFilter] = useState('Semua');
  const [search, setSearch] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [profName, setProfName] = useState(profile.name || '');
  const [profPhone, setProfPhone] = useState(profile.phone || '');
  const [savingProf, setSavingProf] = useState(false);

  useEffect(() => {
    setProfName(profile.name || '');
    setProfPhone(profile.phone || '');
  }, [profile.name, profile.phone]);

  const verifiedList = useMemo(() => myDonations.filter((d) => d.status === 'verified'), [myDonations]);
  const pendingList = useMemo(() => myDonations.filter((d) => d.status === 'pending'), [myDonations]);
  const rejectedList = useMemo(() => myDonations.filter((d) => d.status === 'rejected'), [myDonations]);
  const pendingCash = useMemo(() => pendingList.filter((d) => d.paymentMethod === 'Cash'), [pendingList]);

  const totalAchieved = useMemo(
    () => verifiedList.reduce((sum, d) => sum + (Number(d.totalAmount) || 0), 0),
    [verifiedList]
  );
  const hideTarget = isTargetExemptRelawan(profile);
  const evalTarget = evaluateTarget(totalAchieved, settings.targetAmount);

  const filteredHistory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return myDonations.filter((d) => {
      if (statusFilter === 'Pending' && d.status !== 'pending') return false;
      if (statusFilter === 'Sah' && d.status !== 'verified') return false;
      if (statusFilter === 'Ditolak' && d.status !== 'rejected') return false;
      if (q) {
        const hay = `${d.regNo} ${d.donorName} ${d.donorWa} ${(d.items || []).map((i) => i.akad).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [myDonations, statusFilter, search]);

  useEffect(() => {
    setHistoryPage(1);
  }, [statusFilter, search]);

  const safeHistoryPage = Math.min(historyPage, Math.max(1, Math.ceil(filteredHistory.length / PAGE_SIZE)));
  const pagedHistory = useMemo(
    () => filteredHistory.slice((safeHistoryPage - 1) * PAGE_SIZE, safeHistoryPage * PAGE_SIZE),
    [filteredHistory, safeHistoryPage]
  );

  if (activeTab === 'beranda') {
    const isSalimah = profile.cluster === 'Salimah';
    return (
      <div className="space-y-4">
        {/* Perolehan / Target Card */}
        <div className="rounded-3xl bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-700 text-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2 text-xs text-emerald-100">
            <span className="truncate">Assalamu'alaikum, {profile.name}</span>
            <span className="inline-flex items-center gap-1 bg-white/15 px-2.5 py-0.5 rounded-full shrink-0">
              <Lock className="w-3 h-3" />{' '}
              {isSalimah && profile.salimahPd
                ? formatSalimahPdLabel(profile.salimahPd)
                : normalizeDomisiliName(profile.proda)}
            </span>
          </div>
          <div className="flex items-end justify-between gap-3 mt-4">
            <div>
              <div className="text-xs text-emerald-100">Perolehan SAH · {settings.periodLabel}</div>
              <div className="text-2xl sm:text-3xl font-bold tabular-nums mt-0.5">{rp(totalAchieved)}</div>
            </div>
            {hideTarget ? (
              <div className="text-right text-xs text-emerald-100">
                Transaksi SAH
                <div className="text-sm font-bold text-white tabular-nums">{verifiedList.length} transaksi</div>
              </div>
            ) : (
              <div className="text-right text-xs text-emerald-100">
                Target
                <div className="text-sm font-bold text-white tabular-nums">{rp(settings.targetAmount)}</div>
              </div>
            )}
          </div>
          {hideTarget ? (
            <div className="flex items-center justify-between gap-2 text-xs mt-3 pt-2.5 border-t border-white/15 text-emerald-100">
              <span className="px-2.5 py-0.5 rounded-full bg-white/15 font-semibold text-white">
                {isSalimah ? 'Klaster Salimah' : 'Relawan Zakat'}
              </span>
              <span className="font-mono text-[11px]">{profile.amilId}</span>
            </div>
          ) : (
            <>
              <div className="h-2 rounded-full bg-white/25 mt-3 overflow-hidden">
                <div className="h-full rounded-full bg-white transition-all" style={{ width: `${evalTarget.pct}%` }} />
              </div>
              <div className="flex items-center justify-between gap-2 text-xs mt-2">
                <span className="px-2.5 py-0.5 rounded-full bg-white/20 font-semibold">{evalTarget.label}</span>
                <span>{evalTarget.diffText}</span>
              </div>
            </>
          )}
        </div>

        {/* Alerts */}
        {rejectedList.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setStatusFilter('Ditolak');
              onNavigateTab('riwayat');
            }}
            className="w-full text-left rounded-2xl bg-rose-50 border border-rose-200 p-3.5 text-xs sm:text-sm text-rose-800 flex items-center gap-2.5"
          >
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>
              <b>{rejectedList.length} laporan ditolak</b> — ketuk untuk revisi & unggah ulang pada nomor registrasi yang sama.
            </span>
          </button>
        )}

        {pendingCash.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setStatusFilter('Pending');
              onNavigateTab('riwayat');
            }}
            className="w-full text-left rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs sm:text-sm text-amber-800 flex items-center gap-2.5"
          >
            <Banknote className="w-5 h-5 text-amber-600 shrink-0" />
            <span>
              <b>
                {pendingCash.length} laporan tunai (
                {rp(pendingCash.reduce((s, d) => s + (Number(d.totalAmount) || 0), 0))})
              </b>{' '}
              menunggu serah terima & verifikasi operator.
            </span>
          </button>
        )}

        {/* Counters */}
        <div className="grid grid-cols-3 gap-2.5 text-center">
          {[
            ['Pending', pendingList.length, 'bg-amber-50 text-amber-700 border-amber-200'],
            ['Sah', verifiedList.length, 'bg-emerald-50 text-emerald-700 border-emerald-200'],
            ['Ditolak', rejectedList.length, 'bg-rose-50 text-rose-700 border-rose-200'],
          ].map(([lbl, count, cls]) => (
            <button
              key={lbl}
              type="button"
              onClick={() => {
                setStatusFilter(lbl);
                onNavigateTab('riwayat');
              }}
              className={`rounded-2xl border p-3 ${cls}`}
            >
              <div className="text-xl font-bold">{count}</div>
              <div className="text-xs font-medium">{lbl}</div>
            </button>
          ))}
        </div>

        {/* Quick Actions: Transfer & Tunai */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onStartNew('Transfer')}
            className="py-3.5 px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-xs"
          >
            <Building2 className="w-4 h-4" /> Lapor Transfer
          </button>
          <button
            type="button"
            onClick={() => onStartNew('Cash')}
            className="py-3.5 px-3 rounded-2xl border-2 border-emerald-600 bg-white hover:bg-emerald-50 text-emerald-700 font-semibold text-sm inline-flex items-center justify-center gap-2"
          >
            <Banknote className="w-4 h-4" /> Lapor Tunai
          </button>
        </div>

        {/* Recent reports */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <span className="font-bold text-sm text-slate-900">Laporan Terbaru</span>
            {myDonations.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigateTab('riwayat')}
                className="text-xs font-semibold text-emerald-700"
              >
                Lihat semua
              </button>
            )}
          </div>
          {myDonations.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Belum ada laporan donasi. Ketuk <b>Lapor Transfer</b> atau <b>Lapor Tunai</b> untuk memulai.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {myDonations.slice(0, 5).map((d) => {
                const st = STATUS_META[d.status] || STATUS_META.pending;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onSelectDonation(d, null)}
                    className="w-full text-left p-3.5 hover:bg-slate-50 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 truncate">{d.donorName}</div>
                      <div className="text-xs text-slate-500 truncate">
                        {d.paymentMethod === 'Cash' ? 'Tunai' : 'Transfer'} · {(d.items || []).map((i) => i.akad).join(', ')}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-sm tabular-nums">{rp(d.totalAmount)}</div>
                      <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.badgeClass}`}>
                        {st.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeTab === 'input') {
    return (
      <DonationForm
        key={`${editDonation?.id || 'new'}-${initialPay}`}
        profile={profile}
        settings={settings}
        donors={donors}
        initialPay={initialPay}
        editDonation={editDonation}
        onCancel={() => {
          onClearEdit();
          onNavigateTab('beranda');
        }}
        onSuccess={() => {
          onClearEdit();
          setStatusFilter('Semua');
          onNavigateTab('riwayat');
        }}
        showToast={showToast}
      />
    );
  }

  if (activeTab === 'riwayat') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 justify-between">
          <div className="flex gap-1.5 overflow-x-auto scroll-hide">
            {['Semua', 'Pending', 'Sah', 'Ditolak'].map((f) => (
              <button
                key={f}
                onClick={() => setStatusFilter(f)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap ${
                  statusFilter === f
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari donatur / no. reg..."
              className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs focus:outline-none focus:border-emerald-600"
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="divide-y divide-slate-100">
            {filteredHistory.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">Tidak ada transaksi ditemukan.</div>
            ) : (
              pagedHistory.map((d) => {
                const st = STATUS_META[d.status] || STATUS_META.pending;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onSelectDonation(d, null)}
                    className="w-full text-left p-4 hover:bg-slate-50 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-slate-900">{d.donorName}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.badgeClass}`}>
                          {st.label}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 truncate">
                        {(d.items || []).map((i) => i.akad).join(', ')}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {d.regNo} · {d.paymentMethod === 'Cash' ? 'Tunai' : 'Transfer'} · {fmtDate(d.donationDate)}
                      </div>
                      {d.status === 'rejected' && d.rejectionReason && (
                        <div className="text-xs text-rose-600 font-medium pt-0.5">
                          Ditolak: {d.rejectionReason}
                        </div>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-sm tabular-nums">{rp(d.totalAmount)}</div>
                      <div className="text-[11px] text-emerald-700 font-semibold mt-1">Detail ›</div>
                    </div>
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

  // Tab Profil & Donasi Pribadi
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!profName.trim()) return;
    setSavingProf(true);
    try {
      await updateOwnPhoneAndName(profile.uid, { name: profName, phone: profPhone });
      showToast('Profil berhasil diperbarui.');
    } catch (err) {
      showToast(`Gagal menyimpan profil: ${err.message}`);
    } finally {
      setSavingProf(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <form onSubmit={handleSaveProfile} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
        <div className="font-bold text-sm text-slate-900">Profil Akun & Asal Domisili</div>
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
          <div className="flex justify-between">
            <span className="text-slate-500">ID Relawan</span>
            <span className="font-mono font-bold text-slate-800">{profile.amilId}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Asal Domisili (terkunci)</span>
            <span className="font-semibold text-emerald-700">{normalizeDomisiliName(profile.proda)}</span>
          </div>
          {profile.cluster === 'Salimah' && (
            <div className="flex justify-between">
              <span className="text-slate-500">Klaster Salimah</span>
              <span className="font-semibold text-fuchsia-700">
                {formatSalimahPdLabel(profile.salimahPd) || 'Salimah Bangka Belitung'}
              </span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-500">Email</span>
            <span className="text-slate-700">{profile.email}</span>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Nama Lengkap</label>
          <input
            type="text"
            value={profName}
            onChange={(e) => setProfName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">No. WhatsApp</label>
          <input
            type="tel"
            value={profPhone}
            onChange={(e) => setProfPhone(e.target.value.replace(/\D/g, ''))}
            placeholder="08xxxxxxxxxx"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={savingProf}
          className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-60"
        >
          {savingProf ? 'Menyimpan...' : 'Simpan Profil'}
        </button>
      </form>

      {/* Rekap per segmen */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2 shadow-xs">
        <div className="font-bold text-sm text-slate-900">Perolehan SAH Per Segmen Akad</div>
        {Object.keys(SEGMENTS).map((seg) => {
          const sum = verifiedList
            .flatMap((d) => d.items || [])
            .filter((i) => i.segment === seg)
            .reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
          return (
            <div key={seg} className="flex justify-between text-xs sm:text-sm py-1.5 border-b border-slate-100 last:border-0">
              <span className="text-slate-600">{seg}</span>
              <span className="font-bold tabular-nums">{rp(sum)}</span>
            </div>
          );
        })}
      </div>

      {/* Riwayat Donasi Pribadi sebagai Donatur */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-100">
          <div className="font-bold text-sm text-slate-900">Riwayat Donasi Saya (Sebagai Donatur)</div>
          <div className="text-[11px] text-slate-500">
            Menampilkan donasi yang tercatat dengan email {profile.email}
          </div>
        </div>
        {personalDonorDonations.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Belum ada catatan donasi atas email Anda.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {personalDonorDonations.map((d) => {
              const st = STATUS_META[d.status] || STATUS_META.pending;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onSelectDonation(d, null)}
                  className="w-full text-left p-3.5 hover:bg-slate-50 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-xs sm:text-sm text-slate-900 truncate">
                      {(d.items || []).map((i) => i.akad).join(', ')}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {d.regNo} · {fmtDate(d.donationDate)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-xs sm:text-sm tabular-nums">{rp(d.totalAmount)}</div>
                    <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.badgeClass}`}>
                      {st.label}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onLogout}
        className="w-full py-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-sm inline-flex items-center justify-center gap-2"
      >
        <LogOut className="w-4 h-4" /> Keluar dari Akun
      </button>
    </div>
  );
}
