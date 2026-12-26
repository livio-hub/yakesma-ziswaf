import React, { useMemo, useState } from 'react';
import { Calendar, Download, TrendingUp } from 'lucide-react';
import { fmtDate, rp, todayIso } from '../lib/constants';
import { downloadCsvReport } from '../lib/csvParser';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function parseIsoUtc(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(Date.UTC(y, m - 1, d));
}

function toIsoUtc(dateObj) {
  const y = dateObj.getUTCFullYear();
  const m = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysUtc(dateObj, days) {
  const copy = new Date(dateObj.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

function shortDayLabel(iso) {
  const parts = String(iso || '').split('-');
  if (parts.length !== 3) return iso;
  return `${Number(parts[2])} ${MONTHS_SHORT[Number(parts[1]) - 1] || parts[1]}`;
}

function shortRp(val) {
  const n = Number(val) || 0;
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1).replace('.0', '')} M`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.0', '')} jt`;
  if (n >= 1_000) return `${Math.round(n / 1_000)} rb`;
  return String(n);
}

export default function ReceiptSeriesChart({
  donations = [],
  startDate = '2026-12-27',
  endDate = '2027-03-11',
  scopeLabel = 'Semua Rekening + Tunai',
  showToast,
}) {
  const [granularity, setGranularity] = useState('weekly'); // daily | weekly | monthly
  const [chartMode, setChartMode] = useState('cumulative'); // cumulative | period
  const [activeIdx, setActiveIdx] = useState(null);

  const series = useMemo(() => {
    const startObj = parseIsoUtc(startDate) || parseIsoUtc('2026-12-27');
    let endObj = parseIsoUtc(endDate) || parseIsoUtc('2027-03-11');
    if (endObj < startObj) endObj = startObj;

    const startIso = toIsoUtc(startObj);
    const endIso = toIsoUtc(endObj);
    const totalDays = Math.max(1, Math.round((endObj - startObj) / 86400000) + 1);

    // Guard very long ranges for daily view (cap at 366 days)
    const safeTotalDays = Math.min(totalDays, 366);

    const dailyMap = new Map();
    const dailyCountMap = new Map();
    let inRangeTotal = 0;
    let inRangeCount = 0;
    let outOfRangeCount = 0;

    donations.forEach((d) => {
      const iso = String(d.donationDate || '').slice(0, 10);
      const amt = Number(d.totalAmount) || 0;
      if (iso >= startIso && iso <= endIso) {
        dailyMap.set(iso, (dailyMap.get(iso) || 0) + amt);
        dailyCountMap.set(iso, (dailyCountMap.get(iso) || 0) + 1);
        inRangeTotal += amt;
        inRangeCount += 1;
      } else {
        outOfRangeCount += 1;
      }
    });

    const buckets = [];
    if (granularity === 'daily') {
      let running = 0;
      for (let i = 0; i < safeTotalDays; i++) {
        const curIso = toIsoUtc(addDaysUtc(startObj, i));
        const amt = dailyMap.get(curIso) || 0;
        const cnt = dailyCountMap.get(curIso) || 0;
        running += amt;
        buckets.push({
          key: curIso,
          label: shortDayLabel(curIso),
          rangeLabel: fmtDate(curIso),
          amount: amt,
          txCount: cnt,
          cumulative: running,
        });
      }
    } else if (granularity === 'weekly') {
      let running = 0;
      let weekIdx = 1;
      for (let i = 0; i < safeTotalDays; i += 7) {
        const wStartObj = addDaysUtc(startObj, i);
        const wEndOffset = Math.min(i + 6, safeTotalDays - 1);
        const wEndObj = addDaysUtc(startObj, wEndOffset);
        let amt = 0;
        let cnt = 0;
        for (let j = i; j <= wEndOffset; j++) {
          const curIso = toIsoUtc(addDaysUtc(startObj, j));
          amt += dailyMap.get(curIso) || 0;
          cnt += dailyCountMap.get(curIso) || 0;
        }
        running += amt;
        const sIso = toIsoUtc(wStartObj);
        const eIso = toIsoUtc(wEndObj);
        buckets.push({
          key: `W${weekIdx}`,
          label: `M${weekIdx} (${shortDayLabel(sIso)})`,
          shortLabel: `M${weekIdx}`,
          rangeLabel: `Minggu ${weekIdx}: ${shortDayLabel(sIso)} – ${fmtDate(eIso)}`,
          amount: amt,
          txCount: cnt,
          cumulative: running,
        });
        weekIdx++;
      }
    } else {
      // Monthly buckets within startIso..endIso
      const monthBuckets = new Map();
      for (let i = 0; i < safeTotalDays; i++) {
        const curObj = addDaysUtc(startObj, i);
        const curIso = toIsoUtc(curObj);
        const ym = curIso.slice(0, 7);
        if (!monthBuckets.has(ym)) {
          const mLabel = `${MONTHS_SHORT[curObj.getUTCMonth()]} ${curObj.getUTCFullYear()}`;
          monthBuckets.set(ym, {
            key: ym,
            label: mLabel,
            shortLabel: mLabel,
            rangeLabel: mLabel,
            amount: 0,
            txCount: 0,
          });
        }
        const entry = monthBuckets.get(ym);
        entry.amount += dailyMap.get(curIso) || 0;
        entry.txCount += dailyCountMap.get(curIso) || 0;
      }
      let running = 0;
      monthBuckets.forEach((entry) => {
        running += entry.amount;
        buckets.push({ ...entry, cumulative: running });
      });
    }

    const today = todayIso();
    let dayStatus = '';
    if (today < startIso) {
      const daysUntil = Math.round((startObj - parseIsoUtc(today)) / 86400000);
      dayStatus = `Mulai ${daysUntil} hari lagi`;
    } else if (today > endIso) {
      dayStatus = 'Periode selesai';
    } else {
      const elapsed = Math.round((parseIsoUtc(today) - startObj) / 86400000) + 1;
      dayStatus = `Hari ke-${elapsed} dari ${totalDays}`;
    }

    const peakBucket = buckets.reduce(
      (best, cur) => (cur.amount > (best?.amount || 0) ? cur : best),
      null
    );

    const values = buckets.map((b) => (chartMode === 'cumulative' ? b.cumulative : b.amount));
    const maxVal = Math.max(...values, 1);

    return {
      startIso,
      endIso,
      totalDays,
      dayStatus,
      inRangeTotal,
      inRangeCount,
      outOfRangeCount,
      avgPerDay: Math.round(inRangeTotal / totalDays),
      peakBucket,
      buckets,
      maxVal,
    };
  }, [donations, startDate, endDate, granularity, chartMode]);

  const handleExportSeriesCsv = () => {
    downloadCsvReport(
      `series_capaian_${granularity}_${series.startIso}_${series.endIso}.csv`,
      ['Periode', 'Rentang Tanggal', 'Transaksi SAH', 'Penerimaan Periode (Rp)', 'Akumulasi Kumulatif (Rp)'],
      series.buckets.map((b) => [b.label, b.rangeLabel, b.txCount, b.amount, b.cumulative])
    );
    showToast?.('Data grafik series capaian diunduh (CSV/Excel).');
  };

  // SVG geometry
  const W = 720;
  const H = 220;
  const padL = 54;
  const padR = 16;
  const padT = 16;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const n = series.buckets.length;

  const getX = (idx) => {
    if (n <= 1) return padL + plotW / 2;
    return padL + (idx / (n - 1)) * plotW;
  };
  const getY = (val) => padT + plotH - (val / series.maxVal) * plotH;

  const linePoints = series.buckets
    .map((b, i) => `${getX(i).toFixed(1)},${getY(b.cumulative).toFixed(1)}`)
    .join(' ');
  const areaPath =
    n > 0
      ? `M ${getX(0).toFixed(1)},${(padT + plotH).toFixed(1)} ` +
        series.buckets.map((b, i) => `L ${getX(i).toFixed(1)},${getY(b.cumulative).toFixed(1)}`).join(' ') +
        ` L ${getX(n - 1).toFixed(1)},${(padT + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const labelStep = n > 14 ? Math.ceil(n / 7) : n > 8 ? 2 : 1;
  const focusedBucket =
    activeIdx !== null && series.buckets[activeIdx]
      ? series.buckets[activeIdx]
      : series.buckets[series.buckets.length - 1] || null;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3.5 shadow-xs">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center shrink-0 mt-0.5">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <div className="font-bold text-sm text-slate-900">
              Grafik Series Capaian Penerimaan ({scopeLabel})
            </div>
            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
              <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                <Calendar className="w-3 h-3 text-emerald-600" />
                {fmtDate(series.startIso)} – {fmtDate(series.endIso)}
              </span>
              <span>· {series.totalDays} hari</span>
              <span className="px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold text-[10px]">
                {series.dayStatus}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportSeriesCsv}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50 text-xs font-semibold text-slate-700 transition"
        >
          <Download className="w-3.5 h-3.5 text-emerald-600" /> CSV Series
        </button>
      </div>

      {/* Controls: Granularity + Mode */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-semibold">
          {[
            ['daily', 'Harian'],
            ['weekly', 'Mingguan'],
            ['monthly', 'Bulanan'],
          ].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setGranularity(k);
                setActiveIdx(null);
              }}
              className={`px-2.5 py-1 rounded-lg transition ${
                granularity === k ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-semibold">
          {[
            ['cumulative', 'Akumulasi'],
            ['period', 'Per Periode'],
          ].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setChartMode(k)}
              className={`px-2.5 py-1 rounded-lg transition ${
                chartMode === k ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
          <div className="text-[10px] text-slate-500 font-medium">Total Dalam Periode</div>
          <div className="font-bold text-slate-900 tabular-nums mt-0.5">{rp(series.inRangeTotal)}</div>
          <div className="text-[10px] text-slate-500">{series.inRangeCount} transaksi SAH</div>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
          <div className="text-[10px] text-slate-500 font-medium">Rata-rata / Hari</div>
          <div className="font-bold text-slate-900 tabular-nums mt-0.5">{rp(series.avgPerDay)}</div>
          <div className="text-[10px] text-slate-500">dari {series.totalDays} hari</div>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
          <div className="text-[10px] text-slate-500 font-medium">Puncak Tertinggi</div>
          <div className="font-bold text-emerald-700 tabular-nums mt-0.5">
            {series.peakBucket && series.peakBucket.amount > 0 ? rp(series.peakBucket.amount) : 'Rp 0'}
          </div>
          <div className="text-[10px] text-slate-500 truncate">
            {series.peakBucket && series.peakBucket.amount > 0 ? series.peakBucket.label : 'Belum ada data'}
          </div>
        </div>
      </div>

      {/* Focused Point Inspection Banner */}
      {focusedBucket && (
        <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-emerald-950">{focusedBucket.rangeLabel}</span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums">
            <span className="text-slate-700">
              Periode ini: <b>{rp(focusedBucket.amount)}</b> ({focusedBucket.txCount} tx)
            </span>
            <span className="text-emerald-800">
              Kumulatif: <b>{rp(focusedBucket.cumulative)}</b>
            </span>
          </div>
        </div>
      )}

      {/* Responsive SVG Chart */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full min-w-[460px] h-auto select-none"
          role="img"
          aria-label={`Grafik series capaian penerimaan ${fmtDate(series.startIso)} sampai ${fmtDate(series.endIso)}`}
        >
          <defs>
            <linearGradient id="panziswilAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#059669" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#059669" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal grid lines + Y labels */}
          {yTicks.map((ratio) => {
            const val = series.maxVal * ratio;
            const y = padT + plotH - ratio * plotH;
            return (
              <g key={ratio}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeWidth="1"
                  strokeDasharray={ratio === 0 ? undefined : '3 3'}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fill="#64748b"
                >
                  {series.inRangeTotal === 0 && ratio > 0 ? '' : shortRp(val)}
                </text>
              </g>
            );
          })}

          {chartMode === 'cumulative' ? (
            <>
              {areaPath && <path d={areaPath} fill="url(#panziswilAreaGrad)" />}
              {linePoints && (
                <polyline
                  fill="none"
                  stroke="#059669"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={linePoints}
                />
              )}
              {series.buckets.map((b, i) => {
                const cx = getX(i);
                const cy = getY(b.cumulative);
                const isSelected = activeIdx === i;
                const showDot = n <= 16 || isSelected || b.amount > 0;
                return (
                  <g
                    key={b.key}
                    onMouseEnter={() => setActiveIdx(i)}
                    onClick={() => setActiveIdx(i)}
                    className="cursor-pointer"
                  >
                    {/* Wide invisible hit target for easy hover/tap */}
                    <rect
                      x={cx - Math.max(4, plotW / Math.max(n * 2, 1))}
                      y={padT}
                      width={Math.max(8, plotW / Math.max(n, 1))}
                      height={plotH}
                      fill="transparent"
                    />
                    {isSelected && (
                      <line
                        x1={cx}
                        y1={padT}
                        x2={cx}
                        y2={padT + plotH}
                        stroke="#059669"
                        strokeWidth="1"
                        strokeDasharray="3 3"
                      />
                    )}
                    {showDot && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isSelected ? 5 : n > 30 ? 2.5 : 3.5}
                        fill={isSelected ? '#047857' : '#ffffff'}
                        stroke="#059669"
                        strokeWidth="2"
                      />
                    )}
                  </g>
                );
              })}
            </>
          ) : (
            series.buckets.map((b, i) => {
              const slotW = plotW / Math.max(n, 1);
              const barW = Math.max(3, Math.min(36, slotW * 0.68));
              const x = padL + i * slotW + (slotW - barW) / 2;
              const y = getY(b.amount);
              const barH = Math.max(b.amount > 0 ? 3 : 0, padT + plotH - y);
              const isSelected = activeIdx === i;
              return (
                <g
                  key={b.key}
                  onMouseEnter={() => setActiveIdx(i)}
                  onClick={() => setActiveIdx(i)}
                  className="cursor-pointer"
                >
                  <rect
                    x={padL + i * slotW}
                    y={padT}
                    width={slotW}
                    height={plotH}
                    fill={isSelected ? 'rgba(79, 70, 229, 0.06)' : 'transparent'}
                  />
                  <rect
                    x={x}
                    y={padT + plotH - barH}
                    width={barW}
                    height={barH}
                    rx="3"
                    fill={isSelected ? '#4338ca' : '#6366f1'}
                  />
                </g>
              );
            })
          )}

          {/* X-axis labels */}
          {series.buckets.map((b, i) => {
            if (i % labelStep !== 0 && i !== n - 1) return null;
            const slotW = plotW / Math.max(n, 1);
            const x =
              chartMode === 'period' ? padL + i * slotW + slotW / 2 : getX(i);
            return (
              <text
                key={`lbl-${b.key}`}
                x={x}
                y={H - 10}
                textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}
                fontSize="10"
                fill="#64748b"
              >
                {b.shortLabel || b.label}
              </text>
            );
          })}
        </svg>
      </div>

      {series.outOfRangeCount > 0 && (
        <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
          Catatan: {series.outOfRangeCount} transaksi SAH bertanggal di luar rentang{' '}
          <b>{fmtDate(series.startIso)} – {fmtDate(series.endIso)}</b> tidak ditampilkan di grafik ini. Anda dapat mengubah rentang tanggal di menu <b>Master</b>.
        </div>
      )}
    </div>
  );
}
