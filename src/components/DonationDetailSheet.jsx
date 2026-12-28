import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileText,
  Loader2,
  MessageCircle,
  X,
  XCircle,
} from 'lucide-react';
import {
  SEGMENTS,
  STATUS_META,
  fmtDate,
  fmtDateTime,
  normalizeDomisiliName,
  rp,
} from '../lib/constants';
import { buildWhatsAppBszLink, downloadBszPdf } from '../lib/bszPdf';
import { getDonationProof, verifyDonationDecision } from '../lib/dataService';

export default function DonationDetailSheet({
  donation,
  profile,
  canVerify,
  matchedInfo,
  onClose,
  onStartRevision,
  showToast,
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [proofState, setProofState] = useState({
    loading: false,
    dataUrl: donation?.proofImageData || '',
    archived: false,
  });
  const [checks, setChecks] = useState(() =>
    donation?.paymentMethod === 'Transfer' && matchedInfo ? [true, true, false] : [false, false, false]
  );

  useEffect(() => {
    let active = true;
    if (!donation) return undefined;
    if (donation.proofImageData) {
      setProofState({ loading: false, dataUrl: donation.proofImageData, archived: false });
      return undefined;
    }
    if (!donation.hasProofDoc && !donation.proofFileName) {
      setProofState({ loading: false, dataUrl: '', archived: false });
      return undefined;
    }

    setProofState({ loading: true, dataUrl: '', archived: false });
    getDonationProof(donation.id)
      .then((proof) => {
        if (!active) return;
        if (proof?.imageData) {
          setProofState({ loading: false, dataUrl: proof.imageData, archived: false });
        } else {
          setProofState({ loading: false, dataUrl: '', archived: true });
        }
      })
      .catch(() => {
        if (!active) return;
        setProofState({ loading: false, dataUrl: '', archived: false });
      });

    return () => {
      active = false;
    };
  }, [donation?.id, donation?.proofImageData, donation?.hasProofDoc, donation?.proofFileName]);

  if (!donation) return null;

  const stMeta = STATUS_META[donation.status] || STATUS_META.pending;
  const isCash = donation.paymentMethod === 'Cash';
  const checkLabels = isCash
    ? [
        'Uang tunai / setoran sudah diterima dari relawan',
        'Nominal fisik uang sesuai laporan',
        'Foto kuitansi / bukti serah terima jelas',
      ]
    : [
        'Nominal sesuai mutasi rekening koran',
        'Tanggal & jam transfer sesuai',
        'Foto struk / bukti transfer jelas & valid',
      ];

  const quickReasons = isCash
    ? [
        'Uang tunai belum diserahkan ke operator',
        'Nominal uang fisik tidak sesuai laporan',
        'Foto kuitansi buram / tidak terbaca',
        'Jenis akad atau nominal tidak sesuai',
      ]
    : [
        'Dana belum masuk di mutasi rekening koran',
        'Foto bukti transfer buram / tidak terbaca',
        'Nominal transfer tidak sesuai laporan',
        'Jenis akad atau rekening tujuan salah',
      ];

  const handleDecision = async (approved) => {
    setErr('');
    if (!approved && !reason.trim()) {
      setErr('Catatan alasan penolakan wajib diisi agar relawan tahu apa yang harus direvisi.');
      return;
    }
    setBusy(true);
    try {
      const res = await verifyDonationDecision(
        donation,
        approved,
        reason,
        profile,
        matchedInfo?.mutation || null
      );
      showToast(
        approved
          ? `${donation.regNo} dinyatakan SAH (${res.bszNumber}). BSZ PDF siap diunduh / dikirim ke WA donatur.`
          : `${donation.regNo} ditolak. Relawan dapat merevisi dengan nomor registrasi yang sama.`
      );
      onClose();
    } catch (e) {
      setErr(e.message || 'Gagal memproses verifikasi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] bg-white rounded-t-3xl sm:rounded-3xl shadow-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-mono font-semibold text-slate-500">{donation.regNo}</span>
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${stMeta.badgeClass}`}>
                {stMeta.label}
              </span>
              {donation.revisionCount > 0 && (
                <span className="text-[11px] text-amber-700 font-medium">
                  Revisi ke-{donation.revisionCount}
                </span>
              )}
            </div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
              {rp(donation.totalAmount)}
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 grid place-items-center shrink-0"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Donor & Meta */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5 text-sm">
            {[
              ['Donatur', `${donation.donorName} (${donation.donorCategory})`],
              donation.senderAccountName ? ['Rek. Pengirim a.n.', donation.senderAccountName] : null,
              ['No. WhatsApp', donation.donorWa || '-'],
              donation.donorEmail ? ['Email', donation.donorEmail] : null,
              ['Relawan Zakat', `${donation.amilName} (${donation.amilId}) · ${normalizeDomisiliName(donation.proda)}`],
              ['Pembayaran', `${isCash ? 'Cash (Tunai)' : 'Transfer'} · ${donation.destinationAccount}`],
              ['Tanggal / Jam', `${fmtDate(donation.donationDate)}${donation.transferTime ? ' · ' + donation.transferTime : ''}`],
              donation.bszNumber ? ['Nomor BSZ', donation.bszNumber] : null,
            ]
              .filter(Boolean)
              .map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <span className="text-slate-500 shrink-0 text-xs">{k}</span>
                  <span className="font-medium text-slate-900 text-right text-xs sm:text-sm break-words">{v}</span>
                </div>
              ))}
          </div>

          {/* Akad breakdown */}
          <div className="rounded-2xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-600 border-b border-slate-200">
              Rincian Akad ({(donation.items || []).length} baris)
            </div>
            {(donation.items || []).map((it, idx) => (
              <div
                key={idx}
                className="px-3.5 py-2.5 flex justify-between gap-3 border-b border-slate-100 last:border-0 text-sm"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                        SEGMENTS[it.segment]?.badgeClass || 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {it.segment}
                    </span>
                    <span className="font-semibold text-slate-900">{it.akad}</span>
                  </div>
                  {it.note && (
                    <div className="text-xs text-slate-500 mt-0.5">{it.note}</div>
                  )}
                </div>
                <div className="font-bold tabular-nums whitespace-nowrap">{rp(it.amount)}</div>
              </div>
            ))}
          </div>

          {/* Bank match / Cash notice */}
          {canVerify && donation.status === 'pending' && (
            <div
              className={`rounded-2xl p-3.5 text-xs border ${
                isCash
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : matchedInfo
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {isCash ? (
                <div>
                  <b>Laporan Donasi Tunai dari {donation.amilName}:</b> {donation.destinationAccount}. Pastikan uang fisik sudah diterima atau setoran tunainya masuk sebelum klik <b>Terima & Sah</b>.
                </div>
              ) : matchedInfo ? (
                <div>
                  <b>Cocok Otomatis dengan Mutasi CSV ({matchedInfo.label || 'Bank + Nominal'}):</b>{' '}
                  {matchedInfo.mutation.bank} · {matchedInfo.mutation.mutationDate} ·{' '}
                  <b>{rp(matchedInfo.mutation.amount)}</b> — {matchedInfo.mutation.description}
                </div>
              ) : (
                <div>
                  <b>Belum ditemukan di data mutasi CSV:</b> Impor CSV mutasi rekening koran di tab <i>Mutasi CSV</i> atau cek rekening koran secara manual sebelum mengesahkan.
                </div>
              )}
            </div>
          )}

          {/* Proof viewer (lazy-loaded) */}
          {(proofState.loading || proofState.dataUrl || proofState.archived) && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" /> Bukti Lampiran ({donation.proofFileName || 'bukti'})
              </div>
              {proofState.loading ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                  <span>Memuat foto bukti...</span>
                </div>
              ) : proofState.dataUrl ? (
                proofState.dataUrl.startsWith('data:image') ? (
                  <div className="space-y-1.5">
                    <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                      <img
                        src={proofState.dataUrl}
                        alt="Bukti transaksi"
                        className="w-full max-h-72 object-contain"
                      />
                    </div>
                    <div className="flex justify-end">
                      <a
                        href={proofState.dataUrl}
                        download={donation.proofFileName || `${donation.regNo || 'bukti'}.jpg`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-emerald-700"
                      >
                        <Download className="w-3.5 h-3.5" /> Unduh Foto Bukti
                      </a>
                    </div>
                  </div>
                ) : (
                  <a
                    href={proofState.dataUrl}
                    download={donation.proofFileName || 'bukti.pdf'}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-emerald-700"
                  >
                    <Download className="w-4 h-4" /> Unduh Lampiran PDF ({donation.proofFileName})
                  </a>
                )
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 flex items-start gap-2">
                  <Archive className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <span>
                    Foto bukti transaksi ini sudah diarsipkan & dibersihkan untuk menghemat ruang penyimpanan. Data nominal, rincian akad, dan BSZ tetap tersimpan utuh.
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Rejection reason */}
          {donation.status === 'rejected' && donation.rejectionReason && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 text-sm text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-xs uppercase">Alasan Penolakan</div>
                <div className="mt-0.5">{donation.rejectionReason}</div>
              </div>
            </div>
          )}

          {/* Timeline */}
          <div>
            <div className="text-xs font-semibold text-slate-600 mb-2 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> Jejak Status
            </div>
            <div className="space-y-2 border-l-2 border-slate-200 pl-3 ml-1">
              {(donation.history || []).map((h, i) => (
                <div key={i} className="text-xs">
                  <div className="font-medium text-slate-800">{h.note}</div>
                  <div className="text-slate-500">
                    {h.actor} · {fmtDateTime(h.at)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Verification Controls */}
          {canVerify && donation.status === 'pending' && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                Keputusan Verifikasi Operator
              </div>
              <div className="space-y-1.5">
                {checkLabels.map((lbl, idx) => (
                  <label key={lbl} className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={checks[idx]}
                      onChange={(e) =>
                        setChecks((prev) => prev.map((v, i) => (i === idx ? e.target.checked : v)))
                      }
                      className="rounded accent-emerald-600"
                    />
                    <span>{lbl}</span>
                  </label>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {quickReasons.map((qr) => (
                  <button
                    key={qr}
                    type="button"
                    onClick={() => setReason(qr)}
                    className="px-2.5 py-1 rounded-full text-[11px] bg-white border border-slate-300 hover:border-rose-400 text-slate-600"
                  >
                    {qr}
                  </button>
                ))}
              </div>

              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Catatan penolakan (wajib diisi jika memilih Tolak)"
                rows={2}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:border-emerald-600"
              />

              {err && (
                <div role="alert" className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {err}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDecision(false)}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-rose-500 bg-white hover:bg-rose-50 text-rose-600 font-semibold text-sm disabled:opacity-60"
                >
                  <XCircle className="w-4 h-4" /> Tolak
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDecision(true)}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" /> {isCash ? 'Terima & Sah' : 'Sah'}
                </button>
              </div>
            </div>
          )}

          {/* BSZ actions for verified */}
          {donation.status === 'verified' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  downloadBszPdf(donation);
                  showToast(`BSZ ${donation.bszNumber} diunduh (PDF).`);
                }}
                className="inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm"
              >
                <Download className="w-4 h-4" /> Unduh BSZ PDF
              </button>
              <a
                href={buildWhatsAppBszLink(donation)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 py-3 rounded-xl border border-emerald-600 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold text-sm"
              >
                <MessageCircle className="w-4 h-4" /> Kirim ke WA Donatur
              </a>
            </div>
          )}

          {/* Revision button for rejected */}
          {donation.status === 'rejected' &&
            onStartRevision &&
            (donation.amilUid === profile.uid || profile.role === 'admin') && (
              <button
                type="button"
                onClick={() => onStartRevision(donation)}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-sm"
              >
                <Edit3 className="w-4 h-4" /> Revisi & Unggah Ulang ({donation.regNo})
              </button>
            )}
        </div>
      </div>
    </div>
  );
}
