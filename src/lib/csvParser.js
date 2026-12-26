// Smart CSV parser for Indonesian bank statements (BSI, BRI, Mandiri, generic)

function splitCsvLine(line, delimiter) {
  const cells = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

export function parseRupiahAmount(raw) {
  if (raw == null) return 0;
  let str = String(raw).trim();
  if (!str) return 0;
  const isNeg = str.startsWith('-') || (str.startsWith('(') && str.endsWith(')'));
  str = str.replace(/[^\d.,]/g, '');
  if (!str) return 0;

  // Determine decimal vs thousand separators
  const lastComma = str.lastIndexOf(',');
  const lastDot = str.lastIndexOf('.');
  let numStr = str;
  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) {
      // 1.500.000,00 -> Indonesian format
      numStr = str.replace(/\./g, '').replace(',', '.');
    } else {
      // 1,500,000.00 -> US format
      numStr = str.replace(/,/g, '');
    }
  } else if (lastComma > -1) {
    const after = str.slice(lastComma + 1);
    numStr = after.length <= 2 ? str.replace(',', '.') : str.replace(/,/g, '');
  } else if (lastDot > -1) {
    const after = str.slice(lastDot + 1);
    numStr = after.length <= 2 ? str : str.replace(/\./g, '');
  }

  const parsed = Number.parseFloat(numStr);
  if (!Number.isFinite(parsed)) return 0;
  return isNeg ? -Math.round(parsed) : Math.round(parsed);
}

function makeFingerprint(bank, date, amount, desc) {
  const clean = `${bank}|${date}|${amount}|${desc}`
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  // Short stable hash + prefix to stay well within maxLength 160
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  return `${bank.toLowerCase()}_${amount}_${hex}_${clean.slice(0, 40).replace(/[^a-z0-9]/g, '')}`.slice(0, 120);
}

export function parseBankCsv(text, bankName = 'BSI') {
  const cleaned = String(text || '').replace(/^\uFEFF/, '').trim();
  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { rows: [], skippedDebits: 0, error: 'File CSV terlalu pendek atau kosong.' };
  }

  // Detect delimiter from first 5 lines
  const sample = lines.slice(0, 5).join('\n');
  const delimiter = (sample.match(/;/g) || []).length > (sample.match(/,/g) || []).length ? ';' : ',';

  // Find header row (bank CSVs sometimes have 1-5 metadata lines above the real table header)
  let headerIdx = -1;
  let headers = [];
  for (let i = 0; i < Math.min(lines.length, 12); i++) {
    const cols = splitCsvLine(lines[i], delimiter).map((c) => c.toLowerCase());
    const hasDate = cols.some((c) => /tgl|tanggal|date|waktu|posting/.test(c));
    const hasAmt = cols.some((c) => /kredit|credit|nominal|jumlah|amount|mutasi|nilai/.test(c));
    if (hasDate && hasAmt) {
      headerIdx = i;
      headers = cols;
      break;
    }
  }

  if (headerIdx === -1) {
    headerIdx = 0;
    headers = splitCsvLine(lines[0], delimiter).map((c) => c.toLowerCase());
  }

  const idxDate = headers.findIndex((h) => /tgl|tanggal|date|waktu|posting/.test(h));
  const idxDesc = headers.findIndex((h) => /ket|desk|desc|uraian|remark|berita|narasi/.test(h));
  const idxCredit = headers.findIndex((h) => /kredit|credit|\bcr\b/.test(h));
  const idxDebit = headers.findIndex((h) => /debet|debit|\bdb\b/.test(h));
  const idxAmount = headers.findIndex((h) => /nominal|jumlah|amount|mutasi|nilai/.test(h));
  const idxType = headers.findIndex((h) => /tipe|type|jenis|dk|d\/k|cr\/db/.test(h));

  const rows = [];
  let skippedDebits = 0;
  const seen = new Set();

  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    if (cols.length < 2) continue;

    const rawDate = (idxDate >= 0 ? cols[idxDate] : cols[0]) || '';
    const rawDesc = (idxDesc >= 0 ? cols[idxDesc] : cols[1]) || 'Transfer Masuk';

    let creditAmount = 0;
    if (idxCredit >= 0) {
      creditAmount = parseRupiahAmount(cols[idxCredit]);
      const debitAmount = idxDebit >= 0 ? parseRupiahAmount(cols[idxDebit]) : 0;
      if (creditAmount <= 0 && debitAmount > 0) {
        skippedDebits++;
        continue;
      }
    } else if (idxAmount >= 0) {
      const amt = parseRupiahAmount(cols[idxAmount]);
      const typeVal = idxType >= 0 ? String(cols[idxType] || '').toUpperCase() : '';
      if (amt <= 0 || /\b(DB|DEBIT|DEBET|KELUAR|D)\b/.test(typeVal)) {
        skippedDebits++;
        continue;
      }
      creditAmount = amt;
    } else {
      // Fallback: last numeric column
      const fallback = parseRupiahAmount(cols[cols.length - 1]);
      if (fallback <= 0) {
        skippedDebits++;
        continue;
      }
      creditAmount = fallback;
    }

    if (creditAmount <= 0) continue;

    const mutationDate = rawDate.slice(0, 40) || '-';
    const description = rawDesc.slice(0, 280);
    const fingerprint = makeFingerprint(bankName, mutationDate, creditAmount, description);
    if (seen.has(fingerprint)) continue;
    seen.add(fingerprint);

    rows.push({
      bank: bankName,
      mutationDate,
      amount: creditAmount,
      description,
      fingerprint,
    });
  }

  if (rows.length === 0) {
    return {
      rows: [],
      skippedDebits,
      error: 'Tidak ditemukan baris mutasi uang masuk (kredit). Pastikan kolom Tanggal dan Kredit/Nominal tersedia.',
    };
  }

  return { rows, skippedDebits, error: null };
}

export function findMutationMatch(donation, mutations) {
  if (!donation || !mutations || mutations.length === 0) return null;
  if (donation.paymentMethod === 'Cash' && !String(donation.destinationAccount || '').startsWith('Setor Tunai ke ')) {
    return null;
  }

  const dest = String(donation.destinationAccount || '').toUpperCase();
  const targetAmt = Number(donation.totalAmount) || 0;
  const senderHint = String(donation.senderAccountName || donation.donorName || '').toUpperCase().split(' ')[0];

  const candidates = mutations.filter((m) => {
    if (m.matchedDonationId && m.matchedDonationId !== donation.id) return false;
    const bankUpper = String(m.bank || '').toUpperCase();
    const sameBank = dest.includes(bankUpper);
    return sameBank && Number(m.amount) === targetAmt;
  });

  if (candidates.length === 0) return null;
  // Prefer candidate whose description mentions the sender/donor name
  if (senderHint && senderHint.length >= 3) {
    const strong = candidates.find((c) => String(c.description || '').toUpperCase().includes(senderHint));
    if (strong) return { mutation: strong, confidence: 'tinggi' };
  }
  return { mutation: candidates[0], confidence: 'nominal' };
}

export function buildSampleCsv(bank = 'BSI', pendingDonations = []) {
  const header = 'Tanggal,Keterangan,Debit,Kredit';
  const lines = [header];
  const sampleFromPending = pendingDonations
    .filter((d) => d.paymentMethod === 'Transfer' && String(d.destinationAccount || '').toUpperCase().includes(bank.toUpperCase()))
    .slice(0, 3);

  for (const d of sampleFromPending) {
    const sender = (d.senderAccountName || d.donorName || 'DONATUR').toUpperCase().replace(/,/g, ' ');
    const tgl = `${d.donationDate} ${d.transferTime || '10:15'}`;
    lines.push(`${tgl},TRF MBANKING ${sender},0,${d.totalAmount}`);
  }

  if (lines.length === 1) {
    lines.push('2026-12-25 18:41,TRF MBANKING RINA MARLINA,0,435000');
    lines.push('2026-12-25 15:12,TRF CV BERKAH TIMAH,0,1500000');
  }
  lines.push('2026-12-25 09:00,BIAYA ADMIN BULANAN,15000,0');
  lines.push('2026-12-24 14:22,TRF HAMBA ALLAH TANPA LAPORAN,0,250000');
  return lines.join('\n');
}

export function downloadCsvReport(filename, headers, rows) {
  const escapeCell = (val) => {
    const s = String(val ?? '');
    if (/[",\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const csv = '\uFEFF' + [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
