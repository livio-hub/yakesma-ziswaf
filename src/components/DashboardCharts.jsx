import React, { useState } from 'react';
import { BarChart3, List, PieChart } from 'lucide-react';
import { rp } from '../lib/constants';

function shortRp(val) {
  const n = Number(val) || 0;
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1).replace('.0', '')} M`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.0', '')} jt`;
  if (n >= 1_000) return `${Math.round(n / 1_000)} rb`;
  return String(n);
}

function ModeToggle({ mode, setMode, accent = 'indigo' }) {
  const activeCls =
    accent === 'fuchsia'
      ? 'bg-white text-fuchsia-700 shadow-xs'
      : 'bg-white text-indigo-700 shadow-xs';
  return (
    <div className="inline-flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg text-[11px] font-semibold shrink-0">
      <button
        type="button"
        onClick={() => setMode('chart')}
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md transition ${
          mode === 'chart' ? activeCls : 'text-slate-500 hover:text-slate-700'
        }`}
      >
        <BarChart3 className="w-3 h-3" /> Grafik
      </button>
      <button
        type="button"
        onClick={() => setMode('table')}
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md transition ${
          mode === 'table' ? activeCls : 'text-slate-500 hover:text-slate-700'
        }`}
      >
        <List className="w-3 h-3" /> Angka
      </button>
    </div>
  );
}

/**
 * Vertical Column Chart Card (used for 7 Kab/Kota + Prowil and Salimah PW/PD)
 */
export function VerticalColumnChartCard({
  title,
  subtitle = '',
  items = [], // [{ key, label, shortLabel, value }]
  accent = 'indigo', // 'indigo' | 'fuchsia'
  headerAction = null,
}) {
  const [viewMode, setViewMode] = useState('chart');
  const [activeIdx, setActiveIdx] = useState(null);

  const total = items.reduce((s, x) => s + (Number(x.value) || 0), 0);
  const rawMax = Math.max(...items.map((x) => Number(x.value) || 0), 0);
  const yMax = rawMax > 0 ? Math.ceil(rawMax * 1.18) : 1_000_000;

  const W = 560;
  const H = 228;
  const padL = 46;
  const padR = 14;
  const padT = 22;
  const padB = 46;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;

  const count = Math.max(items.length, 1);
  const slotW = chartW / count;
  const barW = Math.min(34, Math.max(16, slotW * 0.52));

  const gradId = `colGrad_${accent}_${title.replace(/[^a-zA-Z0-9]/g, '').slice(0, 14)}`;
  const isFuchsia = accent === 'fuchsia';
  const topColor = isFuchsia ? '#c026d3' : '#4f46e5';
  const botColor = isFuchsia ? '#f0abfc' : '#818cf8';
  const borderCls = isFuchsia ? 'border-fuchsia-200' : 'border-slate-200';
  const barFallbackCls = isFuchsia ? 'bg-fuchsia-600' : 'bg-indigo-600';
  const trackCls = isFuchsia ? 'bg-fuchsia-50' : 'bg-slate-100';
  const pillCls = isFuchsia
    ? 'bg-fuchsia-50 border-fuchsia-200 text-fuchsia-900'
    : 'bg-indigo-50 border-indigo-200 text-indigo-900';

  const activeItem = activeIdx != null && items[activeIdx] ? items[activeIdx] : null;
  const yTicks = [0, 0.33, 0.66, 1];

  return (
    <div className={`bg-white border ${borderCls} rounded-2xl p-4 space-y-3 shadow-xs`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-bold text-sm text-slate-900">{title}</div>
          {subtitle && <div className="text-[11px] text-slate-500 mt-0.5">{subtitle}</div>}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {headerAction}
          <ModeToggle mode={viewMode} setMode={setViewMode} accent={accent} />
        </div>
      </div>

      {viewMode === 'chart' ? (
        <div className="space-y-2">
          {/* Interactive hover/tap strip */}
          <div
            className={`rounded-xl border px-3 py-1.5 text-xs flex items-center justify-between gap-2 ${
              activeItem ? pillCls : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            {activeItem ? (
              <>
                <span className="font-semibold truncate">{activeItem.label}</span>
                <span className="font-bold tabular-nums shrink-0">
                  {rp(activeItem.value)}
                  {total > 0 ? ` (${Math.round((activeItem.value / total) * 100)}%)` : ''}
                </span>
              </>
            ) : (
              <>
                <span className="truncate">
                  {total > 0
                    ? 'Sentuh atau arahkan kursor ke batang grafik untuk detail'
                    : 'Belum ada transaksi SAH — grafik otomatis naik saat donasi diverifikasi'}
                </span>
                <span className="font-bold tabular-nums text-slate-800 shrink-0">
                  Total: {rp(total)}
                </span>
              </>
            )}
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full min-w-[340px] h-auto select-none"
              role="img"
              aria-label={title}
              onMouseLeave={() => setActiveIdx(null)}
            >
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={topColor} />
                  <stop offset="100%" stopColor={botColor} />
                </linearGradient>
              </defs>

              {/* Horizontal Gridlines & Y Labels */}
              {yTicks.map((ratio) => {
                const y = padT + chartH - ratio * chartH;
                const val = rawMax > 0 ? Math.round(yMax * ratio) : 0;
                return (
                  <g key={ratio}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={W - padR}
                      y2={y}
                      stroke={ratio === 0 ? '#cbd5e1' : '#e2e8f0'}
                      strokeDasharray={ratio === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={padL - 6}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-slate-400"
                      fontSize="9.5"
                    >
                      {rawMax > 0 ? shortRp(val) : ratio === 0 ? '0' : ''}
                    </text>
                  </g>
                );
              })}

              {/* Columns */}
              {items.map((item, idx) => {
                const v = Number(item.value) || 0;
                const xCenter = padL + slotW * idx + slotW / 2;
                const barH = rawMax > 0 ? Math.max(v > 0 ? 4 : 2, (v / yMax) * chartH) : 3;
                const y = padT + chartH - barH;
                const isActive = activeIdx === idx;
                const dimmed = activeIdx != null && !isActive;

                return (
                  <g
                    key={item.key}
                    className="cursor-pointer"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => setActiveIdx(isActive ? null : idx)}
                  >
                    {/* Invisible wider hit zone */}
                    <rect
                      x={padL + slotW * idx}
                      y={padT}
                      width={slotW}
                      height={chartH + padB}
                      fill="transparent"
                    />
                    {/* Subtle hover column highlight */}
                    {isActive && (
                      <rect
                        x={padL + slotW * idx + 3}
                        y={padT}
                        width={Math.max(slotW - 6, 4)}
                        height={chartH}
                        rx="6"
                        fill={isFuchsia ? '#fdf4ff' : '#eef2ff'}
                      />
                    )}
                    {/* Bar */}
                    <rect
                      x={xCenter - barW / 2}
                      y={y}
                      width={barW}
                      height={barH}
                      rx="5"
                      fill={v > 0 ? `url(#${gradId})` : isFuchsia ? '#f5d0fe' : '#e2e8f0'}
                      opacity={dimmed ? 0.45 : 1}
                    />
                    {/* Value above bar */}
                    <text
                      x={xCenter}
                      y={Math.max(12, y - 5)}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight={isActive || v > 0 ? '700' : '500'}
                      className={
                        isActive
                          ? isFuchsia
                            ? 'fill-fuchsia-700'
                            : 'fill-indigo-700'
                          : v > 0
                          ? 'fill-slate-700'
                          : 'fill-slate-400'
                      }
                    >
                      {v > 0 ? shortRp(v) : '0'}
                    </text>
                    {/* X-axis short label */}
                    <text
                      x={xCenter}
                      y={padT + chartH + 15}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight={isActive ? '700' : '600'}
                      className={isActive ? 'fill-slate-900' : 'fill-slate-600'}
                    >
                      {item.shortLabel || item.label}
                    </text>
                    {item.subTick && (
                      <text
                        x={xCenter}
                        y={padT + chartH + 27}
                        textAnchor="middle"
                        fontSize="8.5"
                        className="fill-slate-400"
                      >
                        {item.subTick}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2.5">
          {items.map((item) => {
            const pct = rawMax > 0 ? Math.round((item.value / rawMax) * 100) : 0;
            return (
              <div key={item.key}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-slate-700">{item.label}</span>
                  <span className="font-bold tabular-nums text-slate-900">{rp(item.value)}</span>
                </div>
                <div className={`h-2 rounded-full ${trackCls} overflow-hidden`}>
                  <div
                    className={`h-full rounded-full ${barFallbackCls} transition-all`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Donut Chart Card (used for Rekap Per Segmen Akad)
 */
export function DonutChartCard({
  title,
  items = [], // [{ key, label, value, color, barClass }]
}) {
  const [viewMode, setViewMode] = useState('chart');
  const [activeIdx, setActiveIdx] = useState(null);

  const total = items.reduce((s, x) => s + (Number(x.value) || 0), 0);
  const rawMax = Math.max(...items.map((x) => Number(x.value) || 0), 1);

  const size = 168;
  const cx = size / 2;
  const cy = size / 2;
  const r = 56;
  const circumference = 2 * Math.PI * r;

  let cumulativeFraction = 0;
  const slices = items.map((item, idx) => {
    const val = Number(item.value) || 0;
    const fraction = total > 0 ? val / total : 0;
    const dash = fraction * circumference;
    const offset = -cumulativeFraction * circumference;
    cumulativeFraction += fraction;
    return { ...item, idx, val, fraction, pct: Math.round(fraction * 100), dash, offset };
  });

  const activeSlice = activeIdx != null && slices[activeIdx] ? slices[activeIdx] : null;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="font-bold text-sm text-slate-900 flex items-center gap-1.5 min-w-0">
          <PieChart className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="truncate">{title}</span>
        </div>
        <ModeToggle mode={viewMode} setMode={setViewMode} />
      </div>

      {viewMode === 'chart' ? (
        <div className="flex flex-col sm:flex-row items-center gap-4">
          {/* Donut SVG */}
          <div className="relative shrink-0" onMouseLeave={() => setActiveIdx(null)}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={title}>
              {/* Background ring */}
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke="#f1f5f9"
                strokeWidth="22"
              />
              {total > 0 &&
                slices.map((sl) => {
                  if (sl.val <= 0) return null;
                  const isActive = activeIdx === sl.idx;
                  const dimmed = activeIdx != null && !isActive;
                  return (
                    <circle
                      key={sl.key}
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill="none"
                      stroke={sl.color}
                      strokeWidth={isActive ? 26 : 22}
                      strokeDasharray={`${Math.max(sl.dash - 1.5, 0.5)} ${circumference}`}
                      strokeDashoffset={sl.offset}
                      transform={`rotate(-90 ${cx} ${cy})`}
                      opacity={dimmed ? 0.35 : 1}
                      className="cursor-pointer transition-all duration-150"
                      onMouseEnter={() => setActiveIdx(sl.idx)}
                      onClick={() => setActiveIdx(isActive ? null : sl.idx)}
                    />
                  );
                })}
            </svg>
            {/* Center label */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
              <div className="text-[10px] font-semibold text-slate-500 truncate max-w-[96px]">
                {activeSlice ? activeSlice.label : 'Total Dana'}
              </div>
              <div className="text-xs sm:text-sm font-bold text-slate-900 tabular-nums leading-tight mt-0.5">
                {activeSlice ? shortRp(activeSlice.val) : shortRp(total)}
              </div>
              <div className="text-[10px] font-semibold text-slate-400">
                {activeSlice ? `${activeSlice.pct}%` : total > 0 ? '100%' : 'Rp 0'}
              </div>
            </div>
          </div>

          {/* Interactive Legend */}
          <div className="flex-1 w-full space-y-1.5">
            {slices.map((sl) => {
              const isActive = activeIdx === sl.idx;
              return (
                <button
                  key={sl.key}
                  type="button"
                  onMouseEnter={() => setActiveIdx(sl.idx)}
                  onMouseLeave={() => setActiveIdx(null)}
                  onClick={() => setActiveIdx(isActive ? null : sl.idx)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border text-left text-xs transition ${
                    isActive
                      ? 'bg-slate-50 border-slate-300 shadow-2xs'
                      : 'border-transparent hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: sl.color }}
                    />
                    <span className="font-semibold text-slate-700 truncate">{sl.label}</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0 tabular-nums">
                    <span className="font-bold text-slate-900">{rp(sl.val)}</span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 min-w-[34px] text-center">
                      {sl.pct}%
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {slices.map((sl) => (
            <div key={sl.key}>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">{sl.label}</span>
                <span className="font-bold tabular-nums text-slate-900">
                  {rp(sl.val)} ({sl.pct}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full ${sl.barClass || 'bg-emerald-600'} transition-all`}
                  style={{ width: `${Math.round((sl.val / rawMax) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const PROGRAM_COLORS = ['#059669', '#0284c7', '#e11d48', '#d97706', '#4f46e5', '#7c3aed', '#0d9488'];

/**
 * Horizontal Bar Chart Card (used for Rekap Per Program)
 */
export function HorizontalBarChartCard({
  title,
  items = [], // [{ key, label, value }]
}) {
  const [viewMode, setViewMode] = useState('chart');
  const [activeIdx, setActiveIdx] = useState(null);

  const total = items.reduce((s, x) => s + (Number(x.value) || 0), 0);
  const rawMax = Math.max(...items.map((x) => Number(x.value) || 0), 0);
  const xMax = rawMax > 0 ? Math.ceil(rawMax * 1.15) : 1_000_000;

  const rowH = 30;
  const padL = 132;
  const padR = 64;
  const padT = 10;
  const padB = 22;
  const W = 440;
  const chartH = Math.max(items.length, 1) * rowH;
  const H = padT + chartH + padB;
  const chartW = W - padL - padR;
  const xTicks = [0, 0.5, 1];

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="font-bold text-sm text-slate-900 truncate">{title}</div>
        <ModeToggle mode={viewMode} setMode={setViewMode} />
      </div>

      {viewMode === 'chart' ? (
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full min-w-[300px] h-auto select-none"
            role="img"
            aria-label={title}
            onMouseLeave={() => setActiveIdx(null)}
          >
            {/* Vertical gridlines */}
            {xTicks.map((ratio) => {
              const x = padL + ratio * chartW;
              return (
                <g key={ratio}>
                  <line
                    x1={x}
                    y1={padT}
                    x2={x}
                    y2={padT + chartH}
                    stroke={ratio === 0 ? '#cbd5e1' : '#e2e8f0'}
                    strokeDasharray={ratio === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={x}
                    y={padT + chartH + 14}
                    textAnchor="middle"
                    fontSize="9"
                    className="fill-slate-400"
                  >
                    {rawMax > 0 ? shortRp(Math.round(xMax * ratio)) : ratio === 0 ? '0' : ''}
                  </text>
                </g>
              );
            })}

            {/* Horizontal bars */}
            {items.map((item, idx) => {
              const val = Number(item.value) || 0;
              const yRow = padT + idx * rowH;
              const barH = 14;
              const yBar = yRow + (rowH - barH) / 2;
              const barW = rawMax > 0 ? Math.max(val > 0 ? 5 : 3, (val / xMax) * chartW) : 4;
              const color = PROGRAM_COLORS[idx % PROGRAM_COLORS.length];
              const isActive = activeIdx === idx;
              const dimmed = activeIdx != null && !isActive;
              const pct = total > 0 ? Math.round((val / total) * 100) : 0;

              return (
                <g
                  key={item.key}
                  className="cursor-pointer"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => setActiveIdx(isActive ? null : idx)}
                >
                  {isActive && (
                    <rect
                      x={2}
                      y={yRow + 2}
                      width={W - 4}
                      height={rowH - 4}
                      rx="6"
                      fill="#f8fafc"
                    />
                  )}
                  {/* Program label */}
                  <text
                    x={padL - 8}
                    y={yRow + rowH / 2 + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    fontWeight={isActive ? '700' : '500'}
                    className={isActive ? 'fill-slate-900' : 'fill-slate-600'}
                  >
                    {item.label}
                  </text>
                  {/* Track */}
                  <rect
                    x={padL}
                    y={yBar}
                    width={chartW}
                    height={barH}
                    rx="4"
                    fill="#f1f5f9"
                  />
                  {/* Filled bar */}
                  <rect
                    x={padL}
                    y={yBar}
                    width={barW}
                    height={barH}
                    rx="4"
                    fill={val > 0 ? color : '#cbd5e1'}
                    opacity={dimmed ? 0.35 : 1}
                  />
                  {/* Value label */}
                  <text
                    x={W - 4}
                    y={yRow + rowH / 2 + 3.5}
                    textAnchor="end"
                    fontSize="9.5"
                    fontWeight="700"
                    className={val > 0 ? 'fill-slate-800' : 'fill-slate-400'}
                  >
                    {val > 0 ? `${shortRp(val)} (${pct}%)` : 'Rp 0'}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      ) : (
        <div className="space-y-1.5">
          {items.map((item, idx) => (
            <div
              key={item.key}
              className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0"
            >
              <span className="flex items-center gap-2 text-slate-600">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: PROGRAM_COLORS[idx % PROGRAM_COLORS.length] }}
                />
                {item.label}
              </span>
              <span className="font-semibold tabular-nums text-slate-900">{rp(item.value)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
