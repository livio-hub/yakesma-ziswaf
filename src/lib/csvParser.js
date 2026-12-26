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

  const lastComma = str.lastIndexOf(',');
  const lastDot = str.lastIndexOf('.');
  let numStr = str;
  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) {
      // 1.500.000,00 -> Indonesian format
      numStr = str.replace(/\./g, '').replace(',', '.');
    } else {
      // 1,500,000.00 -> BSI / US format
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

function normalizeBankName(rawBank, fallbackBank) {
  const s = String(rawBank || '').trim();
  if (!s) return fallbackBank;
  const low = s.toLowerCase();
  if (low.includes('syariah indonesia') || low === 'bsi') return 'BSI';
  if (low.includes('rakyat indonesia') || low.includes('bri')) return 'BRI';
  if (low.includes('mandiri')) return 'Mandiri';
  if (low.includes('sumsel babel')) return 'Sumsel Babel';
  return s.slice(0, 40);
}

function makeFingerprint(bank, refNo, date, amount, desc) {
  const keyBasis = refNo
    ? `${bank}|${refNo}|${date}|${amount}`
    : `${bank}|${date}|${amount}|${desc}`;
  const clean = keyBasis.toLowerCase().replace(/\s+/g, ' ').trim();
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  const suffix = (refNo || desc).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 36);
  return `${bank.toLowerCase()}_${amount}_${hex}_${suffix}`.slice(0, 120);
}

function buildDescription({ refNo, sender, rawDesc }) {
  const parts = [];
  if (refNo) parts.push(`[${refNo}]`);
  if (sender) {
    const descUp = rawDesc.toUpperCase();
    const senderUp = sender.toUpperCase();
    if (!descUp.includes(senderUp)) {
      parts.push(`${sender} —`);
    }
  }
  if (rawDesc) parts.push(rawDesc);
  else if (sender) parts.push(sender);
  else parts.push('Transfer Masuk');
  return parts.join(' ').replace(/\s+/g, ' ').trim().slice(0, 290);
}

export function parseBankCsv(text, bankName = 'BSI') {
  const cleaned = String(text || '').replace(/^\uFEFF/, '').trim();
  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { rows: [], skippedDebits: 0, error: 'File CSV terlalu pendek atau kosong.' };
  }

  const sample = lines.slice(0, 5).join('\n');
  const delimiter = (sample.match(/;/g) || []).length > (sample.match(/,/g) || []).length ? ';' : ',';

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
  const idxRef = headers.findIndex((h) => /referensi|\bref\b|no\.?\s*ref/.test(h));
  const idxDesc = headers.findIndex((h) => /ket|desk|desc|uraian|remark|berita|narasi/.test(h));
  const idxSender = headers.findIndex((h) => /pengirim|sender|nama\s*pengirim/.test(h));
  const idxCredit = headers.findIndex((h) => /kredit|credit/.test(h));
  const idxDebit = headers.findIndex((h) => /debet|debit/.test(h));
  const idxAmount = headers.findIndex((h) => /nominal|jumlah|amount|mutasi|nilai/.test(h));
  const idxBank = headers.findIndex((h) => /bank\s*penerima|^bank$/.test(h));
  const idxType = headers.findIndex((h) => /tipe|type|jenis|d\/k|cr\/db/.test(h));

  const rows = [];
  let skippedDebits = 0;
  const seen = new Set();

  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    if (cols.length < 2) continue;

    const rawDate = (idxDate >= 0 ? cols[idxDate] : cols[0]) || '';
    const refNo = idxRef >= 0 ? (cols[idxRef] || '').trim() : '';
    const rawDesc = (idxDesc >= 0 ? cols[idxDesc] : cols[1]) || '';
    const sender = idxSender >= 0 ? (cols[idxSender] || '').trim() : '';
    const rawBank = idxBank >= 0 ? (cols[idxBank] || '').trim() : '';

    let creditAmount = 0;
    if (idxCredit >= 0) {
      creditAmount = parseRupiahAmount(cols[idxCredit]);
      if (creditAmount <= 0) {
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
      const fallback = parseRupiahAmount(cols[cols.length - 1]);
      if (fallback <= 0) {
        skippedDebits++;
        continue;
      }
      creditAmount = fallback;
    }

    if (creditAmount <= 0) {
      skippedDebits++;
      continue;
    }

    const rowBank = normalizeBankName(rawBank, bankName);
    const mutationDate = rawDate.trim().slice(0, 40) || '-';
    const description = buildDescription({ refNo, sender, rawDesc });
    const fingerprint = makeFingerprint(rowBank, refNo, mutationDate, creditAmount, description);
    if (seen.has(fingerprint)) continue;
    seen.add(fingerprint);

    rows.push({
      bank: rowBank,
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
      error: 'Tidak ditemukan baris mutasi uang masuk (kredit). Pastikan kolom Waktu/Tanggal dan Kredit/Nominal tersedia.',
    };
  }

  return { rows, skippedDebits, error: null };
}

function normalizeIsoDatePrefix(raw) {
  const s = String(raw || '').trim();
  // Match YYYY-MM-DD
  const iso = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  // Match DD/MM/YYYY or DD-MM-YYYY
  const dmy = s.match(/(\d{2})[/-](\d{2})[/-](\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  return '';
}

export function findMutationMatch(donation, mutations) {
  if (!donation || !mutations || mutations.length === 0) return null;
  if (donation.paymentMethod === 'Cash' && !String(donation.destinationAccount || '').startsWith('Setor Tunai ke ')) {
    return null;
  }

  const dest = String(donation.destinationAccount || '').toUpperCase();
  const targetAmt = Number(donation.totalAmount) || 0;
  const targetDate = normalizeIsoDatePrefix(donation.donationDate);
  const nameTokens = String(donation.senderAccountName || donation.donorName || '')
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter((w) => w.length >= 3 && !['HAMBA', 'ALLAH', 'BAPAK', 'IBU'].includes(w));

  const candidates = mutations.filter((m) => {
    if (m.matchedDonationId && m.matchedDonationId !== donation.id) return false;
    const bankUpper = String(m.bank || '').toUpperCase();
    const sameBank = dest.includes(bankUpper);
    return sameBank && Number(m.amount) === targetAmt;
  });

  if (candidates.length === 0) return null;

  let best = null;
  for (const m of candidates) {
    const mutDate = normalizeIsoDatePrefix(m.mutationDate);
    const sameDate = Boolean(targetDate && mutDate && targetDate === mutDate);
    const descUp = String(m.description || '').toUpperCase();
    const matchedName = nameTokens.some((tok) => descUp.includes(tok));
    const score = (sameDate ? 3 : 0) + (matchedName ? 3 : 0);

    if (!best || score > best.score) {
      const label =
        sameDate && matchedName
          ? 'Tanggal + Nama + Nominal'
          : sameDate
          ? 'Tanggal + Nominal'
          : matchedName
          ? 'Nama + Nominal'
          : 'Bank + Nominal';
      const confidence = sameDate && matchedName ? 'tinggi' : sameDate || matchedName ? 'sedang' : 'nominal';
      best = { mutation: m, confidence, label, score };
    }
  }

  return best;
}

export function buildSampleCsv(bank = 'BSI', pendingDonations = []) {
  const bankFull =
    bank === 'BSI'
      ? 'Bank Syariah Indonesia'
      : bank === 'BRI'
      ? 'Bank Rakyat Indonesia'
      : bank === 'Mandiri'
      ? 'Bank Mandiri'
      : bank;
  const header = 'Waktu Transaksi;No. Referensi;Deskripsi;Nama Pengirim;Kredit;Bank Penerima;';
  const lines = [header];

  const sampleFromPending = pendingDonations
    .filter((d) => d.paymentMethod === 'Transfer' && String(d.destinationAccount || '').toUpperCase().includes(bank.toUpperCase()))
    .slice(0, 3);

  sampleFromPending.forEach((d, idx) => {
    const sender = (d.senderAccountName || d.donorName || 'DONATUR').toUpperCase().replace(/;/g, ' ');
    const amt = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(d.totalAmount);
    const ref = `FT2612${idx + 1}SMP${idx + 1}`;
    lines.push(`${d.donationDate};${ref};TRF Dari - ${sender};${sender};${amt};${bankFull};CR`);
  });

  if (lines.length === 1) {
    lines.push(`2026-05-01;FT26121R3GPZ;BIFAST - TRF Dari - Bank Mandiri - KUNCORO BAYU AJI;KUNCORO BAYU AJI;100,000.00;${bankFull};CR`);
    lines.push(`2026-05-02;FT26122KP59J\\BNK;zakat profesi - TRF Dari - SUGIYANTO;SUGIYANTO;225,000.00;${bankFull};CR`);
  }
  lines.push(`2026-05-03;7087589506.10.202605;Biaya Administrasi;YYS KESEJAHTERAAN MADANI (YAKESMA);;;CR`);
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
