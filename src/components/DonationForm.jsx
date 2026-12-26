import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Plus,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  DONOR_CATEGORIES,
  SEGMENTS,
  fmtDate,
  formatBankAccountValue,
  getDefaultBankAccountValue,
  rp,
  todayIso,
} from '../lib/constants';
import { compressProofFile } from '../lib/bszPdf';
import { createDonationReport, reviseDonationReport } from '../lib/dataService';

function createInitialState(initialPay, settings, editDonation, userCluster = 'Umum') {
  const activeAkad = (settings.akadCatalog || []).filter((a) => a.active !== false);
  const firstAkad = activeAkad[0] || { name: 'Zakat Fitrah', segment: 'Zakat', defaultProgram: 'Umum' };
  const defaultBank = getDefaultBankAccountValue(settings.bankAccounts, userCluster);

  if (editDonation) {
    return {
      step: 1,
      donor: {
        name: editDonation.donorName || '',
        category: editDonation.donorCategory || 'Perorangan',
        wa: editDonation.donorWa || '',
        email: editDonation.donorEmail || '',
        npwp: editDonation.donorNpwp || '',
        address: editDonation.donorAddress || '',
        senderAccountName: editDonation.senderAccountName || '',
      },
      items: (editDonation.items || []).map((it) => ({
        akad: it.akad,
        segment: it.segment,
        program: it.program,
        amount: String(it.amount),
        note: it.note || '',
      })),
      donationDate: editDonation.donationDate || todayIso(),
      paymentMethod: editDonation.paymentMethod || 'Transfer',
      destinationAccount: editDonation.destinationAccount || defaultBank,
      transferTime: editDonation.transferTime || '',
      proofFileName: editDonation.proofFileName || '',
      proofImageData: editDonation.proofImageData || '',
    };
  }

  return {
    step: 1,
    donor: {
      name: '',
      category: 'Perorangan',
      wa: '',
      email: '',
      npwp: '',
      address: '',
      senderAccountName: '',
    },
    items: [
      {
        akad: firstAkad.name,
        segment: firstAkad.segment,
        program: firstAkad.defaultProgram || 'Umum',
        amount: '',
        note: '',
      },
    ],
    donationDate: todayIso(),
    paymentMethod: initialPay || 'Transfer',
    destinationAccount:
      initialPay === 'Cash' ? 'Serah Terima Tunai ke Operator' : defaultBank,
    transferTime: '',
    proofFileName: '',
    proofImageData: '',
  };
}

export default function DonationForm({
  profile,
  settings,
  donors,
  initialPay = 'Transfer',
  editDonation = null,
  onCancel,
  onSuccess,
  showToast,
}) {
  const userCluster = profile?.cluster === 'Salimah' ? 'Salimah' : 'Umum';
  const [form, setForm] = useState(() =>
    createInitialState(initialPay, settings, editDonation, userCluster)
  );
  const [submitting, setSubmitting] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState('');

  const activeAkad = useMemo(
    () => (settings.akadCatalog || []).filter((a) => a.active !== false),
    [settings.akadCatalog]
  );

  const bankOptionItems = useMemo(
    () =>
      (settings.bankAccounts || []).map((b) => {
        const value = formatBankAccountValue(b);
        const clusterTag = b.cluster === 'Salimah' ? ' · Khusus Salimah' : '';
        const holderTag = b.accountHolder ? ` — a.n. ${b.accountHolder}` : '';
        return {
          value,
          label: `${value}${holderTag}${clusterTag}`,
          raw: b,
        };
      }),
    [settings.bankAccounts]
  );

  const defaultTransferAccount = useMemo(
    () => getDefaultBankAccountValue(settings.bankAccounts, userCluster),
    [settings.bankAccounts, userCluster]
  );

  const totalAmount = useMemo(
    () => form.items.reduce((sum, it) => sum + (Number(it.amount) || 0), 0),
    [form.items]
  );

  const updateDonor = (field, val) => {
    setForm((prev) => ({ ...prev, donor: { ...prev.donor, [field]: val } }));
  };

  const selectSavedDonor = (d) => {
    setForm((prev) => ({
      ...prev,
      donor: {
        ...prev.donor,
        name: d.name || '',
        category: d.category || 'Perorangan',
        wa: d.wa || '',
        email: d.email || '',
        npwp: d.npwp || '',
        address: d.address || '',
      },
    }));
  };

  const updateItem = (idx, patch) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    }));
  };

  const handleAkadChange = (idx, akadName) => {
    const found = activeAkad.find((a) => a.name === akadName);
    updateItem(idx, {
      akad: akadName,
      segment: found?.segment || 'Infak/Sedekah',
      program: found?.defaultProgram || 'Umum',
    });
  };

  const addItem = () => {
    if (form.items.length >= 10) {
      setError('Maksimal 10 baris akad per satu transaksi.');
      return;
    }
    const fallback = activeAkad.find((a) => a.name.includes('Infak Umum')) || activeAkad[0];
    setForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          akad: fallback?.name || 'Infak Umum (Bebas)',
          segment: fallback?.segment || 'Infak/Sedekah',
          program: fallback?.defaultProgram || 'Umum',
          amount: '',
          note: '',
        },
      ],
    }));
  };

  const removeItem = (idx) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx),
    }));
  };

  const handleProofUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setCompressing(true);
    try {
      const { fileName, dataUrl } = await compressProofFile(file);
      setForm((prev) => ({ ...prev, proofFileName: fileName, proofImageData: dataUrl }));
    } catch (err) {
      setError(err.message || 'Gagal memproses file bukti.');
    } finally {
      setCompressing(false);
    }
  };

  const validateAndNext = () => {
    setError('');
    if (form.step === 1) {
      if (!form.donor.name.trim()) return setError('Nama Donatur / Muzakki wajib diisi.');
      if (!form.donor.wa.replace(/\D/g, '')) return setError('Nomor WhatsApp donatur wajib diisi (angka saja).');
    }
    if (form.step === 2) {
      if (form.items.length === 0) return setError('Minimal harus ada 1 rincian akad.');
      if (form.items.some((it) => !(Number(it.amount) > 0))) {
        return setError('Nominal setiap baris akad wajib diisi lebih dari Rp 0.');
      }
    }
    if (form.step === 3) {
      if (!form.donationDate) return setError('Tanggal donasi masuk wajib diisi.');
      if (form.paymentMethod === 'Transfer' && !form.transferTime) {
        return setError('Jam transfer sesuai struk wajib diisi untuk pencocokan mutasi.');
      }
      if (!form.proofImageData && !(editDonation && editDonation.hasProofDoc)) {
        return setError(
          form.paymentMethod === 'Cash'
            ? 'Unggah foto kuitansi / bukti serah terima tunai.'
            : 'Unggah foto bukti transfer / struk.'
        );
      }
    }
    setForm((prev) => ({ ...prev, step: prev.step + 1 }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async () => {
    setError('');
    setSubmitting(true);
    try {
      if (editDonation) {
        await reviseDonationReport(editDonation, form, profile);
        showToast(`Revisi ${editDonation.regNo} berhasil dikirim ulang (PENDING).`);
      } else {
        const created = await createDonationReport(form, profile, settings);
        showToast(`Laporan ${created.regNo} tercatat otomatis (PENDING) dan masuk antrean Operator.`);
      }
      onSuccess();
    } catch (err) {
      setError(err.message || 'Gagal menyimpan laporan donasi.');
    } finally {
      setSubmitting(false);
    }
  };

  const steps = ['Donatur', 'Rincian Akad', 'Pembayaran', 'Periksa'];

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {editDonation ? `Revisi Laporan ${editDonation.regNo}` : 'Input Laporan Donasi'}
          </h2>
          <p className="text-xs text-slate-500">
            Relawan: {profile.name} ({profile.amilId}) · Proda {profile.proda}
          </p>
        </div>
        {onCancel && (
          <button
            onClick={onCancel}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
          >
            Batal
          </button>
        )}
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-4 gap-1.5">
        {steps.map((label, idx) => {
          const n = idx + 1;
          const active = n <= form.step;
          return (
            <div key={label}>
              <div className={`h-1.5 rounded-full ${active ? 'bg-emerald-600' : 'bg-slate-200'}`} />
              <div
                className={`text-[11px] mt-1 truncate ${
                  n === form.step ? 'text-emerald-700 font-bold' : 'text-slate-500'
                }`}
              >
                {n}. {label}
              </div>
            </div>
          );
        })}
      </div>

      {editDonation && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
          <b>Mode Revisi ({editDonation.regNo}):</b> Nomor registrasi tetap sama. Alasan penolakan sebelumnya:{' '}
          <i>"{editDonation.rejectionReason || '-'}"</i>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* STEP 1: Profil Donatur */}
      {form.step === 1 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-xs">
          {donors.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-slate-500 mb-1.5 flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5" /> Pilih donatur tersimpan (isi otomatis)
              </div>
              <div className="flex gap-2 overflow-x-auto scroll-hide pb-1">
                {donors.slice(0, 15).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => selectSavedDonor(d)}
                    className="px-3 py-1.5 rounded-full text-xs font-medium border border-slate-200 bg-slate-50 hover:border-emerald-500 hover:text-emerald-700 whitespace-nowrap"
                  >
                    {d.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Donatur / Muzakki <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={form.donor.name}
              onChange={(e) => updateDonor('name', e.target.value)}
              placeholder="Tulis nama donatur, bukan nama relawan"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kategori Donatur <span className="text-rose-500">*</span>
              </label>
              <select
                value={form.donor.category}
                onChange={(e) => updateDonor('category', e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:border-emerald-600"
              >
                {DONOR_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                No. WhatsApp Donatur <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                inputMode="numeric"
                value={form.donor.wa}
                onChange={(e) => updateDonor('wa', e.target.value.replace(/\D/g, ''))}
                placeholder="08xxxxxxxxxx (angka saja)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Email Donatur (opsional)
              </label>
              <input
                type="email"
                value={form.donor.email}
                onChange={(e) => updateDonor('email', e.target.value)}
                placeholder="Agar donatur bisa cek riwayat & BSZ"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                NPWP (opsional)
              </label>
              <input
                type="text"
                value={form.donor.npwp}
                onChange={(e) => updateDonor('npwp', e.target.value)}
                placeholder="Untuk bukti pengurang pajak"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Pemilik Rekening Pengirim (isi jika berbeda dengan nama donatur)
            </label>
            <input
              type="text"
              value={form.donor.senderAccountName}
              onChange={(e) => updateDonor('senderAccountName', e.target.value)}
              placeholder="Contoh: Transfer pakai rekening a.n. Yuda"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Alamat (opsional)
            </label>
            <input
              type="text"
              value={form.donor.address}
              onChange={(e) => updateDonor('address', e.target.value)}
              placeholder="Alamat / Kecamatan"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-600"
            />
          </div>

          <button
            type="button"
            onClick={validateAndNext}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition"
          >
            Lanjut ke Rincian Akad
          </button>
        </div>
      )}

      {/* STEP 2: Multi-Akad */}
      {form.step === 2 && (
        <div className="space-y-3">
          {form.items.map((item, idx) => {
            const segStyle = SEGMENTS[item.segment]?.badgeClass || 'bg-slate-100 text-slate-700 border-slate-200';
            return (
              <div
                key={idx}
                className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${segStyle}`}>
                    {item.segment}
                  </span>
                  {form.items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Hapus
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Jenis Akad <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={item.akad}
                    onChange={(e) => handleAkadChange(idx, e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:border-emerald-600"
                  >
                    {item.akad && !activeAkad.some((a) => a.name === item.akad) && (
                      <option value={item.akad}>{item.akad} (Arsip)</option>
                    )}
                    {Object.keys(SEGMENTS).map((segName) => (
                      <optgroup key={segName} label={segName}>
                        {activeAkad
                          .filter((a) => a.segment === segName)
                          .map((a) => (
                            <option key={a.name} value={a.name}>
                              {a.name}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Program</label>
                    <select
                      value={item.program}
                      onChange={(e) => updateItem(idx, { program: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:border-emerald-600"
                    >
                      {(settings.programList || []).map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nominal (Rp) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={item.amount}
                      onChange={(e) => updateItem(idx, { amount: e.target.value.replace(/\D/g, '') })}
                      placeholder="Contoh: 100000"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-bold tabular-nums focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Keterangan / Nama Jiwa (opsional)
                  </label>
                  <input
                    type="text"
                    value={item.note}
                    onChange={(e) => updateItem(idx, { note: e.target.value })}
                    placeholder={
                      item.akad.includes('Fitrah')
                        ? 'Contoh: Joni, Nabila, Alya (3 jiwa)'
                        : 'Catatan tambahan akad ini'
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={addItem}
            className="w-full py-2.5 rounded-xl border-2 border-dashed border-slate-300 hover:border-emerald-500 text-slate-700 hover:text-emerald-700 text-sm font-semibold flex items-center justify-center gap-1.5 transition"
          >
            <Plus className="w-4 h-4" /> Tambah akad lain dalam transaksi yang sama
          </button>

          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center justify-between">
            <span className="text-sm font-medium text-emerald-800">Total Transaksi</span>
            <span className="text-xl font-bold text-emerald-700 tabular-nums">{rp(totalAmount)}</span>
          </div>

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => setForm((p) => ({ ...p, step: 1 }))}
              className="flex-1 py-3 rounded-xl border border-slate-300 bg-white font-semibold text-sm"
            >
              Kembali
            </button>
            <button
              type="button"
              onClick={validateAndNext}
              className="flex-[2] py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm"
            >
              Lanjut ke Pembayaran
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Pembayaran & Bukti */}
      {form.step === 3 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tanggal Donasi Masuk <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              value={form.donationDate}
              onChange={(e) => setForm((p) => ({ ...p, donationDate: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-600"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Transfer: sesuai tanggal di struk · Tunai: sesuai tanggal terima / kuitansi.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Jenis Pembayaran <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { val: 'Transfer', label: 'Transfer Bank' },
                { val: 'Cash', label: 'Cash (Tunai)' },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      paymentMethod: opt.val,
                      destinationAccount:
                        opt.val === 'Cash'
                          ? 'Serah Terima Tunai ke Operator'
                          : defaultTransferAccount,
                    }))
                  }
                  className={`py-3 rounded-xl border text-sm font-semibold transition ${
                    form.paymentMethod === opt.val
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {form.paymentMethod === 'Transfer' ? (
            <>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Rekening Tujuan Lembaga <span className="text-rose-500">*</span>
                  </label>
                  {userCluster === 'Salimah' && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-fuchsia-50 text-fuchsia-700 border border-fuchsia-200">
                      Klaster Salimah → Yakesma Babel
                    </span>
                  )}
                </div>
                <select
                  value={form.destinationAccount}
                  onChange={(e) => setForm((p) => ({ ...p, destinationAccount: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:border-emerald-600"
                >
                  {form.destinationAccount &&
                    !bankOptionItems.some((b) => b.value === form.destinationAccount) && (
                      <option value={form.destinationAccount}>{form.destinationAccount}</option>
                    )}
                  {bankOptionItems.map((b) => (
                    <option key={b.value} value={b.value}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jam Transfer (sesuai struk) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="time"
                  value={form.transferTime}
                  onChange={(e) => setForm((p) => ({ ...p, transferTime: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
            </>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cara Penyerahan Tunai ke Operator <span className="text-rose-500">*</span>
              </label>
              <select
                value={form.destinationAccount}
                onChange={(e) => setForm((p) => ({ ...p, destinationAccount: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:border-emerald-600"
              >
                <option value="Serah Terima Tunai ke Operator">Serah Terima Tunai Langsung ke Operator</option>
                {bankOptionItems.map((b) => (
                  <option key={b.value} value={`Setor Tunai ke ${b.value}`}>
                    Setor Tunai ke {b.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                Uang tunai diterima relawan dari donatur, lalu dilaporkan ke operator untuk diverifikasi setelah serah terima / setoran.
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {form.paymentMethod === 'Cash'
                ? 'Foto Kuitansi / Bukti Serah Terima Tunai'
                : 'Foto Bukti Transfer / Struk'}{' '}
              <span className="text-rose-500">*</span>
            </label>
            <label
              className={`flex flex-col items-center justify-center gap-1.5 p-5 rounded-2xl border-2 border-dashed cursor-pointer text-center transition ${
                form.proofImageData
                  ? 'border-emerald-500 bg-emerald-50/40'
                  : 'border-slate-300 hover:border-emerald-500 bg-slate-50'
              }`}
            >
              <Camera className="w-6 h-6 text-emerald-600" />
              <span className="text-sm font-semibold text-slate-800 break-all">
                {compressing
                  ? 'Mengompresi gambar...'
                  : form.proofFileName || 'Ketuk untuk ambil foto / pilih file'}
              </span>
              <span className="text-xs text-slate-500">
                JPG / PNG (otomatis dikompresi) atau PDF maks 300 KB
              </span>
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={handleProofUpload}
                className="hidden"
              />
            </label>

            {form.proofImageData && form.proofImageData.startsWith('data:image') && (
              <div className="mt-2.5 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 max-h-56 flex justify-center">
                <img
                  src={form.proofImageData}
                  alt="Pratinjau bukti"
                  className="max-h-56 object-contain"
                />
              </div>
            )}
          </div>

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => setForm((p) => ({ ...p, step: 2 }))}
              className="flex-1 py-3 rounded-xl border border-slate-300 bg-white font-semibold text-sm"
            >
              Kembali
            </button>
            <button
              type="button"
              disabled={compressing}
              onClick={validateAndNext}
              className="flex-[2] py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm disabled:opacity-60"
            >
              Periksa Laporan
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: Ringkasan */}
      {form.step === 4 && (
        <div className="space-y-3">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
            <div className="text-xs font-semibold text-slate-500">Donatur / Muzakki</div>
            <div className="font-bold text-slate-900">
              {form.donor.name}{' '}
              <span className="font-normal text-xs text-slate-500">· {form.donor.category}</span>
            </div>
            <div className="text-xs text-slate-600">
              WA: {form.donor.wa}
              {form.donor.email ? ` · ${form.donor.email}` : ''}
              {form.donor.npwp ? ` · NPWP: ${form.donor.npwp}` : ''}
            </div>
            {form.donor.senderAccountName && (
              <div className="text-xs text-amber-700">
                Rekening pengirim a.n. <b>{form.donor.senderAccountName}</b>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
            <div className="text-xs font-semibold text-slate-500">Rincian Akad</div>
            {form.items.map((it, idx) => (
              <div key={idx} className="flex justify-between gap-3 text-sm border-b border-slate-100 pb-2 last:border-0 last:pb-0">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900">{it.akad}</div>
                  <div className="text-xs text-slate-500">
                    {it.segment} · {it.program}
                    {it.note ? ` · ${it.note}` : ''}
                  </div>
                </div>
                <div className="font-bold tabular-nums whitespace-nowrap">{rp(it.amount)}</div>
              </div>
            ))}
            <div className="pt-2 border-t border-slate-200 flex justify-between font-bold text-emerald-700">
              <span>TOTAL</span>
              <span className="tabular-nums text-base">{rp(totalAmount)}</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1 text-sm">
            <div className="text-xs font-semibold text-slate-500">Pembayaran & Bukti</div>
            <div className="font-semibold">
              {form.paymentMethod === 'Cash' ? 'Cash (Tunai)' : 'Transfer'} · {form.destinationAccount}
            </div>
            <div className="text-xs text-slate-600">
              Tanggal: {fmtDate(form.donationDate)}
              {form.transferTime ? ` · Jam ${form.transferTime}` : ''} · File: {form.proofFileName}
            </div>
          </div>

          <div className="rounded-xl bg-slate-100 p-3 text-xs text-slate-600 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              Setelah dikirim, laporan otomatis berstatus <b>PENDING</b> dan langsung masuk antrean verifikasi Operator Keuangan tanpa perlu konfirmasi manual via WA.
            </span>
          </div>

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => setForm((p) => ({ ...p, step: 3 }))}
              className="flex-1 py-3 rounded-xl border border-slate-300 bg-white font-semibold text-sm"
            >
              Kembali
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="flex-[2] py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm disabled:opacity-60"
            >
              {submitting
                ? 'Menyimpan...'
                : editDonation
                ? 'Kirim Revisi Laporan'
                : 'Kirim Laporan Donasi'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
