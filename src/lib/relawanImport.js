import readXlsxFile from 'read-excel-file/browser';

export const RELAWAN_ID_REGEX = /^[A-Z0-9_-]{2,40}$/;

export function normalizeRelawanId(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function parseRowsToRelawanEntries(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { entries: [], duplicateCount: 0, invalidCount: 0 };
  }

  // Find header row in first 10 rows
  let headerIdx = -1;
  let idCol = -1;
  let nameCol = -1;
  let prodaCol = -1;
  let emailCol = -1;
  let roleCol = -1;
  let clusterCol = -1;

  for (let i = 0; i < Math.min(10, rows.length); i++) {
    const row = rows[i] || [];
    const norm = row.map((c) => String(c ?? '').trim().toLowerCase());
    const foundId = norm.findIndex(
      (h) =>
        h === 'id' ||
        h === 'id relawan' ||
        h === 'id_relawan' ||
        h === 'id amil' ||
        h === 'amilid' ||
        h === 'kode' ||
        h === 'kode relawan' ||
        h === 'username'
    );
    if (foundId !== -1) {
      headerIdx = i;
      idCol = foundId;
      nameCol = norm.findIndex((h) => h.includes('nama') || h === 'name');
      prodaCol = norm.findIndex((h) => h.includes('proda') || h.includes('wilayah') || h.includes('kab'));
      emailCol = norm.findIndex((h) => h.includes('email') || h.includes('gmail'));
      roleCol = norm.findIndex((h) => h === 'role' || h.includes('peran'));
      clusterCol = norm.findIndex((h) => h.includes('klaster') || h.includes('cluster') || h.includes('salimah') || h.includes('komunitas'));
      break;
    }
  }

  // Fallback: single-column list of IDs without header
  let startRow = headerIdx + 1;
  if (headerIdx === -1) {
    startRow = 0;
    idCol = 0;
  }

  const seen = new Set();
  const entries = [];
  let duplicateCount = 0;
  let invalidCount = 0;

  for (let r = startRow; r < rows.length; r++) {
    const row = rows[r] || [];
    const rawId = row[idCol];
    if (rawId === null || rawId === undefined || String(rawId).trim() === '') continue;
    const relawanId = normalizeRelawanId(rawId);
    if (!RELAWAN_ID_REGEX.test(relawanId)) {
      invalidCount++;
      continue;
    }
    if (seen.has(relawanId)) {
      duplicateCount++;
      continue;
    }
    seen.add(relawanId);

    const label = nameCol >= 0 ? String(row[nameCol] ?? '').trim().slice(0, 120) : '';
    const proda = prodaCol >= 0 ? String(row[prodaCol] ?? '').trim().slice(0, 60) : '';
    const email = emailCol >= 0 ? String(row[emailCol] ?? '').trim().toLowerCase().slice(0, 180) : '';
    const rawRole = roleCol >= 0 ? String(row[roleCol] ?? '').trim().toLowerCase() : '';
    const role = rawRole.includes('admin')
      ? 'admin'
      : rawRole.includes('operator') || rawRole.includes('keuangan')
      ? 'keuangan'
      : 'relawan';
    const rawCluster = clusterCol >= 0 ? String(row[clusterCol] ?? '').trim().toLowerCase() : '';
    const cluster = rawCluster.includes('salimah') || rawCluster === 'ya' || rawCluster === 'yes' ? 'Salimah' : 'Umum';

    entries.push({ relawanId, label, proda, email, role, cluster });
  }

  return { entries, duplicateCount, invalidCount };
}

function parseCsvLines(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/)[0] || '';
  const delim = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : ',';
  return clean
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const cells = [];
      let cur = '';
      let inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQ && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQ = !inQ;
          }
        } else if (ch === delim && !inQ) {
          cells.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      return cells;
    });
}

export async function parseRelawanFile(file) {
  const name = String(file?.name || '').toLowerCase();
  if (name.endsWith('.xlsx')) {
    const sheets = await readXlsxFile(file);
    let best = { entries: [], duplicateCount: 0, invalidCount: 0, sheetName: '' };
    for (const sh of sheets || []) {
      const parsed = parseRowsToRelawanEntries(sh.data || []);
      if (parsed.entries.length > best.entries.length) {
        best = { ...parsed, sheetName: sh.sheet || '' };
      }
    }
    return best;
  }

  const text = await file.text();
  const rows = parseCsvLines(text);
  const parsed = parseRowsToRelawanEntries(rows);
  return { ...parsed, sheetName: 'CSV' };
}
