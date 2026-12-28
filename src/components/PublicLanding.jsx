import React, { useState } from 'react';
import {
  Calculator,
  Check,
  Copy,
  Download,
  ExternalLink,
  HeartHandshake,
  LogIn,
  PlayCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { DEFAULT_APP_SETTINGS, rp } from '../lib/constants';
import { getStandaloneUrl, isEmbeddedPreview } from '../lib/firebase';

export default function PublicLanding({ settings, onSignIn, authState }) {
  const cfg = settings || DEFAULT_APP_SETTINGS;
  const [calcTab, setCalcTab] = useState('profesi');
  const [income, setIncome] = useState('8000000');
  const [wealth, setWealth] = useState('150000000');
  const [souls, setSouls] = useState('4');
  const [copiedAcc, setCopiedAcc] = useState('');

  const embedded = isEmbeddedPreview();
  const standaloneUrl = getStandaloneUrl();

  const zakatProfesi = Math.round((Number(income) || 0) * 0.025);
  const nisabBulanan = Math.round((cfg.nisabEmas || 119000000) / 12);
  const profesiWajib = (Number(income) || 0) >= nisabBulanan;

  const zakatMaal = Math.round((Number(wealth) || 0) * 0.025);
  const maalWajib = (Number(wealth) || 0) >= (cfg.nisabEmas || 119000000);

  const zakatFitrah = (Number(souls) || 0) * (cfg.zakatFitrahPerJiwa || 45000);

  const copyAccount = async (num) => {
    try {
      await navigator.clipboard.writeText(num);
      setCopiedAcc(num);
      setTimeout(() => setCopiedAcc(''), 2000);
    } catch {
      // Clipboard may be unavailable on non-HTTPS previews
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-bold grid place-items-center shadow-sm shrink-0">
              P
            </div>
            <div className="min-w-0">
              <div className="font-bold text-slate-900 leading-tight truncate">Panziswil Babel</div>
            </div>
          </div>
          <button
            onClick={onSignIn}
            disabled={authState.loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white text-sm font-semibold shadow-sm transition shrink-0 disabled:opacity-60"
          >
            <LogIn className="w-4 h-4" />
            <span>{authState.loading ? 'Memuat...' : 'Masuk'}</span>
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 sm:py-10 space-y-6">
        {/* Hero */}
        <section className="rounded-3xl bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-700 text-white p-6 sm:p-8 shadow-sm">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-medium mb-4">
            <ShieldCheck className="w-3.5 h-3.5" />
            Transparan · Terverifikasi · Bukti Setor Zakat (BSZ) Otomatis
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold leading-tight max-w-2xl">
            Panziswil Babel — Sistem Pencatatan & Verifikasi Zakat, Infak, Wakaf, dan Sedekah
          </h1>
          <p className="text-emerald-50 text-sm sm:text-base mt-3 max-w-2xl leading-relaxed">
            Memudahkan Relawan Zakat 7 Kab/Kota Bangka Belitung melaporkan donasi transfer maupun tunai, Operator Keuangan memverifikasi mutasi rekening koran, serta Donatur memantau status dan mengunduh BSZ.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              onClick={onSignIn}
              disabled={authState.loading}
              className="inline-flex items-center gap-2.5 px-5 py-3 rounded-xl bg-white text-emerald-800 hover:bg-emerald-50 font-semibold text-sm shadow-sm transition disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" />
              Masuk dengan Google (Relawan / Operator / Donatur)
            </button>
            <a
              href="#video-tutorial"
              className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 text-amber-100 font-semibold text-sm transition"
            >
              <PlayCircle className="w-4 h-4 text-amber-300" />
              Tonton Video Tutorial Relawan
            </a>
            {(embedded || authState.needsStandalone) && (
              <a
                href={standaloneUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm transition"
              >
                <ExternalLink className="w-4 h-4" />
                Open in Browser to Sign In
              </a>
            )}
          </div>

          {authState.error && (
            <div
              role="alert"
              className="mt-4 rounded-xl bg-rose-950/40 border border-rose-300/40 px-4 py-3 text-xs text-rose-100 space-y-2"
            >
              <div>{authState.error}</div>
              {authState.needsStandalone && (
                <a
                  href={standaloneUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 underline font-semibold text-white"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Buka di tab browser baru untuk Masuk dengan Google
                </a>
              )}
            </div>
          )}
        </section>

        {/* 4 Segmen Dana */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { title: 'Zakat', desc: 'Zakat Fitrah, Maal & Profesi', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
            { title: 'Infak & Sedekah', desc: 'Umum, Ramadhan, Yatim, Dai & Palestina', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
            { title: 'Wakaf', desc: 'Wakaf Lokal & Gedung Dakwah', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
            { title: 'DSKL & Fidyah', desc: 'Fidyah & Sosial Keagamaan', cls: 'bg-violet-50 text-violet-700 border-violet-200' },
          ].map((item) => (
            <div key={item.title} className={`rounded-2xl border p-4 ${item.cls}`}>
              <div className="font-bold text-sm">{item.title}</div>
              <div className="text-xs opacity-80 mt-1">{item.desc}</div>
            </div>
          ))}
        </section>

        <div className="grid md:grid-cols-2 gap-5 items-start">
          {/* Kalkulator Zakat */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center">
                <Calculator className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-base">Kalkulator Zakat Cepat</h2>
                <p className="text-xs text-slate-500">Hitung perkiraan zakat Anda sebelum menunaikan</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
              {[
                ['profesi', 'Profesi'],
                ['maal', 'Maal'],
                ['fitrah', 'Fitrah'],
              ].map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setCalcTab(k)}
                  className={`py-2 rounded-lg transition ${
                    calcTab === k ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {calcTab === 'profesi' && (
              <div className="space-y-3">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600">Penghasilan bersih per bulan (Rp)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={income}
                    onChange={(e) => setIncome(e.target.value.replace(/\D/g, ''))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base font-semibold tabular-nums focus:outline-none focus:border-emerald-600"
                  />
                </label>
                <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3.5">
                  <div className="text-xs text-emerald-700">Perkiraan Zakat Profesi (2,5%)</div>
                  <div className="text-2xl font-bold text-emerald-800 tabular-nums mt-0.5">{rp(zakatProfesi)}</div>
                  <div className="text-xs text-slate-600 mt-1">
                    {profesiWajib
                      ? `Melebihi nisab bulanan (${rp(nisabBulanan)}) — Wajib Zakat.`
                      : `Di bawah nisab bulanan (${rp(nisabBulanan)}) — Dapat diniatkan sebagai Infak/Sedekah.`}
                  </div>
                </div>
              </div>
            )}

            {calcTab === 'maal' && (
              <div className="space-y-3">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600">Total harta simpanan 1 tahun / haul (Rp)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={wealth}
                    onChange={(e) => setWealth(e.target.value.replace(/\D/g, ''))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base font-semibold tabular-nums focus:outline-none focus:border-emerald-600"
                  />
                </label>
                <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3.5">
                  <div className="text-xs text-emerald-700">Perkiraan Zakat Maal (2,5%)</div>
                  <div className="text-2xl font-bold text-emerald-800 tabular-nums mt-0.5">{rp(zakatMaal)}</div>
                  <div className="text-xs text-slate-600 mt-1">
                    {maalWajib
                      ? `Mencapai nisab 85 gr emas (${rp(cfg.nisabEmas)}) — Wajib Zakat.`
                      : `Belum mencapai nisab (${rp(cfg.nisabEmas)}) — Dapat ditunaikan sebagai Infak/Sedekah.`}
                  </div>
                </div>
              </div>
            )}

            {calcTab === 'fitrah' && (
              <div className="space-y-3">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600">Jumlah jiwa dalam keluarga</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={souls}
                    onChange={(e) => setSouls(e.target.value.replace(/\D/g, ''))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base font-semibold tabular-nums focus:outline-none focus:border-emerald-600"
                  />
                </label>
                <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3.5">
                  <div className="text-xs text-emerald-700">
                    Total Zakat Fitrah ({rp(cfg.zakatFitrahPerJiwa)} / jiwa)
                  </div>
                  <div className="text-2xl font-bold text-emerald-800 tabular-nums mt-0.5">{rp(zakatFitrah)}</div>
                </div>
              </div>
            )}
          </section>

          {/* Rekening Resmi & Panduan Peran */}
          <div className="space-y-5">
            <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 grid place-items-center">
                  <HeartHandshake className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-bold text-base">Rekening Resmi ZISWAF</h2>
                  <p className="text-xs text-slate-500">Salin nomor rekening untuk transfer donasi</p>
                </div>
              </div>

              <div className="space-y-2">
                {(cfg.bankAccounts || []).map((acc) => {
                  const hasNumber = Boolean(acc.accountNumber && acc.accountNumber !== '-' && !String(acc.accountNumber).toLowerCase().includes('belum'));
                  return (
                    <div
                      key={`${acc.bank}-${acc.accountNumber}`}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-sm text-slate-900">{acc.bank}</span>
                          {acc.cluster === 'Salimah' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-fuchsia-50 text-fuchsia-700 border border-fuchsia-200">
                              Khusus Klaster Salimah
                            </span>
                          )}
                        </div>
                        <div className="text-sm font-mono text-slate-700 truncate">
                          {hasNumber ? acc.accountNumber : 'Nomor rekening segera diperbarui'}
                        </div>
                        <div className="text-xs text-slate-500 truncate">a.n. {acc.accountHolder}</div>
                      </div>
                      {hasNumber && (
                        <button
                          onClick={() => copyAccount(acc.accountNumber)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold shrink-0"
                        >
                          {copiedAcc === acc.accountNumber ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" /> Disalin
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" /> Salin
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-2.5">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                Alur Pencatatan Otomatis
              </div>
              <ol className="list-decimal pl-5 space-y-1.5 text-xs sm:text-sm text-slate-600">
                <li>Relawan Zakat melapor donasi transfer maupun tunai langsung dari HP (status <b>PENDING</b>).</li>
                <li>Operator Keuangan mencocokkan mutasi CSV bank atau serah terima tunai lalu klik <b>SAH</b>.</li>
                <li>BSZ PDF terbit otomatis, siap dikirim ke WhatsApp donatur, dan capaian target {rp(cfg.targetAmount)} langsung terbarui.</li>
              </ol>
            </section>
          </div>
        </div>

        {/* Dedicated Video Tutorial Section (before login) */}
        <section
          id="video-tutorial"
          className="bg-white border border-emerald-200 rounded-3xl p-5 sm:p-6 shadow-xs scroll-mt-20"
        >
          <div className="grid md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-5 flex justify-center">
              <div className="w-full max-w-[270px] rounded-2xl overflow-hidden bg-slate-950 border-2 border-slate-200 shadow-md">
                <video
                  src="/tutorial-relawan.mp4"
                  controls
                  playsInline
                  preload="metadata"
                  className="w-full aspect-[9/16] max-h-[460px] object-contain bg-slate-950"
                >
                  Browser Anda tidak mendukung pemutar video HTML5.
                </video>
              </div>
            </div>

            <div className="md:col-span-7 space-y-3.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                <PlayCircle className="w-3.5 h-3.5" />
                Panduan Singkat Relawan Zakat (2 Menit 23 Detik)
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                Video Tutorial Penggunaan Aplikasi untuk Relawan
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Silakan tonton video panduan ini sebelum mulai praktik agar paham alur aktivasi ID, pemilihan rekening sesuai klaster, input laporan donasi, hingga unduh BSZ PDF dan kirim ke WA donatur.
              </p>
              <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700">
                <li>• <b>Login Google &amp; Aktivasi ID Relawan</b> (Klaster Umum + Asal Domisili / Salimah PW-PD)</li>
                <li>• <b>4 Langkah Input Laporan Donasi</b> (Transfer BSI atau Setoran Tunai)</li>
                <li>• <b>Pantau Status</b> (PENDING, SAH, Revisi) &amp; <b>Kirim BSZ ke WA Donatur</b></li>
              </ul>
              <div className="pt-1 flex flex-wrap items-center gap-2.5">
                <a
                  href="/tutorial-relawan.mp4"
                  download="Tutorial_Relawan_Panziswil_Babel_HP.mp4"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition"
                >
                  <Download className="w-4 h-4" />
                  Unduh Video (.MP4) untuk Grup WA
                </a>
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={authState.loading}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-600 text-emerald-700 hover:bg-emerald-50 text-xs sm:text-sm font-semibold transition"
                >
                  <LogIn className="w-4 h-4" />
                  Langsung Masuk &amp; Praktik
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
