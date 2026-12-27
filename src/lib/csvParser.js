// Smart CSV parser for Indonesian bank statements (raw BSI Internet Banking, legacy cleaned CSV, BRI, Mandiri, generic)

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
  const isNeg =
    str.startsWith('-') ||
    str.endsWith('-') ||
    (str.startsWith('(') && str.endsWith(')'));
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
  const fb = String(fallbackBank || 'BSI').trim().slice(0, 40);
  const s = String(rawBank || '').trim();
  // Preserve specific official account label (e.g. "BSI Yakesma 7087589506" vs "BSI Yakesma Babel 7231422212")
  if (/\d{5,}/.test(fb)) return fb;
  if (!s) return fb;
  const low = s.toLowerCase();
  if (low.includes('syariah indonesia') || low === 'bsi') return 'BSI';
  if (low.includes('rakyat indonesia') || low.includes('bri')) return 'BRI';
  if (low.includes('mandiri')) return 'Mandiri';
  if (low.includes('sumsel babel')) return 'Sumsel Babel';
  return s.slice(0, 40);
}

function extractRawStatementMetadata(preambleLines, bankAccounts = []) {
  let detectedAccountNumber = '';
  let detectedPeriod = '';
  let detectedAccountLabel = '';

  for (const rawLine of preambleLines) {
    const line = String(rawLine || '').replace(/^"+|"+$/g, '').trim();
    if (!detectedAccountNumber && /rekening/i.test(line)) {
      const m = line.match(/\b(\d{8,16})\b/);
      if (m) detectedAccountNumber = m[1];
    }
    if (!detectedPeriod && /periode/i.test(line)) {
      const idx = line.indexOf(':');
      if (idx >= 0) {
        detectedPeriod = line.slice(idx + 1).trim();
      }
    }
  }

  if (detectedAccountNumber && Array.isArray(bankAccounts) && bankAccounts.length > 0) {
    const matchedAcc = bankAccounts.find(
      (a) => String(a?.accountNumber || '').replace(/\D/g, '') === detectedAccountNumber
    );
    if (matchedAcc) {
      const bank = String(matchedAcc.bank || '').trim();
      const num = String(matchedAcc.accountNumber || '').trim();
      detectedAccountLabel = `${bank} ${num}`.trim().slice(0, 40);
    }
  }

  return { detectedAccountNumber, detectedPeriod, detectedAccountLabel };
}

function detectHeaderAndDelimiter(lines) {
  const scanLimit = Math.min(lines.length, 25);
  for (let i = 0; i < scanLimit; i++) {
    for (const delim of [',', ';']) {
      const cols = splitCsvLine(lines[i], delim).map((c) => c.toLowerCase());
      if (cols.length < 3) continue;
      const hasDate = cols.some((c) => /tgl|tanggal|date|waktu|posting/.test(c));
      const hasAmt = cols.some((c) => /kredit|credit|nominal|jumlah|amount|mutasi|nilai/.test(c));
      if (hasDate && hasAmt) {
        return { headerIdx: i, headers: cols, delimiter: delim };
      }
    }
  }

  // Fallback for headerless or unconventional CSVs
  const sample = lines.slice(0, 10).join('\n');
  const delimiter = (sample.match(/;/g) || []).length > (sample.match(/,/g) || []).length ? ';' : ',';
  return {
    headerIdx: 0,
    headers: splitCsvLine(lines[0], delimiter).map((c) => c.toLowerCase()),
    delimiter,
  };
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
  return `${bank.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24)}_${amount}_${hex}_${suffix}`.slice(0, 120);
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

export function parseBankCsv(text, bankName = 'BSI', bankAccounts = []) {
  const cleaned = String(text || '').replace(/^\uFEFF/, '').trim();
  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return {
      rows: [],
      skippedDebits: 0,
      resolvedBank: bankName,
      detectedAccountNumber: '',
      detectedAccountLabel: '',
      detectedPeriod: '',
      error: 'File CSV terlalu pendek atau kosong.',
    };
  }

  const { headerIdx, headers, delimiter } = detectHeaderAndDelimiter(lines);
  const meta = extractRawStatementMetadata(lines.slice(0, headerIdx), bankAccounts);
  const effectiveBankFallback = (
    meta.detectedAccountLabel ||
    (meta.detectedAccountNumber ? `BSI ${meta.detectedAccountNumber}` : '') ||
    bankName ||
    'BSI'
  ).slice(0, 40);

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
    if (/^(total|saldo|subtotal)\b/i.test(rawDate.trim())) continue;

    const refNo = idxRef >= 0 ? (cols[idxRef] || '').trim() : '';
    const rawDesc = (idxDesc >= 0 ? cols[idxDesc] : cols[1]) || '';
    const sender = idxSender >= 0 ? (cols[idxSender] || '').trim() : '';
    const rawBank = idxBank >= 0 ? (cols[idxBank] || '').trim() : '';

    let creditAmount = 0;
    if (idxCredit >= 0) {
      creditAmount = parseRupiahAmount(cols[idxCredit]);
      if (creditAmount <= 0) {
        const debitAmt = idxDebit >= 0 ? Math.abs(parseRupiahAmount(cols[idxDebit])) : 0;
        if (debitAmt > 0 || rawDate.trim()) skippedDebits++;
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

    const rowBank = normalizeBankName(rawBank, effectiveBankFallback);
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
      resolvedBank: effectiveBankFallback,
      ...meta,
      error: 'Tidak ditemukan baris mutasi uang masuk (kredit). Pastikan kolom Waktu Transaksi dan Kredit tersedia.',
    };
  }

  return {
    rows,
    skippedDebits,
    resolvedBank: effectiveBankFallback,
    ...meta,
    error: null,
  };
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

function extractAccountDigits(str) {
  const m = String(str || '').match(/\b(\d{5,})\b/);
  return m ? m[1] : '';
}

export function findMutationMatch(donation, mutations) {
  if (!donation || !mutations || mutations.length === 0) return null;
  if (donation.paymentMethod === 'Cash' && !String(donation.destinationAccount || '').startsWith('Setor Tunai ke ')) {
    return null;
  }

  const dest = String(donation.destinationAccount || '').toUpperCase();
  const destNum = extractAccountDigits(dest);
  const targetAmt = Number(donation.totalAmount) || 0;
  const targetDate = normalizeIsoDatePrefix(donation.donationDate);
  const nameTokens = String(donation.senderAccountName || donation.donorName || '')
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter((w) => w.length >= 3 && !['HAMBA', 'ALLAH', 'BAPAK', 'IBU'].includes(w));

  const candidates = mutations.filter((m) => {
    if (m.matchedDonationId && m.matchedDonationId !== donation.id) return false;
    if (Number(m.amount) !== targetAmt) return false;
    const bankUpper = String(m.bank || '').toUpperCase();
    const mutNum = extractAccountDigits(bankUpper);
    // If both mutation and donation specify account numbers, require exact account number match
    if (destNum && mutNum) {
      return destNum === mutNum;
    }
    return dest.includes(bankUpper);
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

function formatDmyTime(isoDate) {
  const m = String(isoDate || '').match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]} 08.15`;
  return '01-09-2026 08.15';
}

export function buildSampleCsv(bank = 'BSI Yakesma 7087589506', pendingDonations = []) {
  const accNum = extractAccountDigits(bank) || '7087589506';
  const isSalimahAcc = accNum === '7231422212' || bank.toLowerCase().includes('babel');
  const receiverName = isSalimahAcc ? 'YAKESMA BABEL' : 'YYS KESEJAHTERAAN MADANI (YAKESMA)';
  const bankFull = 'Bank Syariah Indonesia';

  const lines = [
    `"Rekening\t\t\t: REKENING : IDR ${accNum} - BSI TABUNGAN EASY MUDHARABAH"`,
    `"Cabang\t\t\t\t: ID0010063"`,
    `"Periode\t\t\t\t: 01/09/2026 s/d 30/09/2026"`,
    `"Total Debet (dlm Periode)\t: 10,000.00-"`,
    `"Total Kredit (dlm Periode)\t: 325,000.00"`,
    `"Saldo riil awal per\t\t: 01/09/2026 10,000,000.00"`,
    `"Saldo riil akhir per\t\t: 30/09/2026 10,315,000.00"`,
    `"Waktu Transaksi","No. Referensi","Nama Pengirim","Bank Pengirim","Nama Penerima","Bank Penerima",Deskripsi,Debet,Kredit,"Saldo Riil",Kode`,
  ];

  const sampleFromPending = pendingDonations
    .filter((d) => {
      if (d.paymentMethod !== 'Transfer') return false;
      const destNum = extractAccountDigits(d.destinationAccount);
      return destNum ? destNum === accNum : String(d.destinationAccount || '').toUpperCase().includes(bank.toUpperCase());
    })
    .slice(0, 3);

  sampleFromPending.forEach((d, idx) => {
    const sender = (d.senderAccountName || d.donorName || 'DONATUR').toUpperCase().replace(/"/g, '');
    const amt = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(d.totalAmount);
    const ref = `FT2624${idx + 1}SMP${idx + 1}`;
    const dt = formatDmyTime(d.donationDate);
    lines.push(`"${dt}",${ref},"${sender}","${bankFull}","${receiverName}","${bankFull}","TRF Dari - ${sender}",,"${amt}","10,500,000.00",213`);
  });

  if (sampleFromPending.length === 0) {
    lines.push(`"01-09-2026 05.46",FT26244ZV5G4,"KUNCORO BAYU AJI","Bank Mandiri","${receiverName}","${bankFull}","BIFAST - TRF Dari - Bank Mandiri - KUNCORO BAYU AJI",,"100,000.00","10,100,000.00",213`);
    lines.push(`"02-09-2026 04.04","FT26245QL0VN\\BNK","SUGIYANTO","${bankFull}","${receiverName}","${bankFull}","zakat profesi - TRF Dari - SUGIYANTO",,"225,000.00","10,325,000.00",213`);
  }
  lines.push(`"03-09-2026 01.20",${accNum}.10.202609,"${receiverName}","${bankFull}",,,"Biaya Administrasi","10,000.00-",,"10,315,000.00",961`);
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
