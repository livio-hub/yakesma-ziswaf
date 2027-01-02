export const BOOTSTRAP_ADMIN_EMAIL = 'liviomayesta10@gmail.com';

export const DEFAULT_PRODA_LIST = [
  { name: 'Kota Pangkal Pinang', code: 'PKP' },
  { name: 'Kab. Bangka', code: 'BKA' },
  { name: 'Kab. Bangka Barat', code: 'BBR' },
  { name: 'Kab. Bangka Tengah', code: 'BTG' },
  { name: 'Kab. Bangka Selatan', code: 'BSL' },
  { name: 'Kab. Belitung', code: 'BLT' },
  { name: 'Kab. Belitung Timur', code: 'BLM' },
];

const LEGACY_DOMISILI_MAP = {
  prowil: 'Kota Pangkal Pinang',
  pangkalpinang: 'Kota Pangkal Pinang',
  'pangkal pinang': 'Kota Pangkal Pinang',
  'kota pangkalpinang': 'Kota Pangkal Pinang',
  'kota pangkal pinang': 'Kota Pangkal Pinang',
  bangka: 'Kab. Bangka',
  'kab bangka': 'Kab. Bangka',
  'kab. bangka': 'Kab. Bangka',
  'bangka barat': 'Kab. Bangka Barat',
  'kab bangka barat': 'Kab. Bangka Barat',
  'kab. bangka barat': 'Kab. Bangka Barat',
  'bangka tengah': 'Kab. Bangka Tengah',
  'kab bangka tengah': 'Kab. Bangka Tengah',
  'kab. bangka tengah': 'Kab. Bangka Tengah',
  'bangka selatan': 'Kab. Bangka Selatan',
  'kab bangka selatan': 'Kab. Bangka Selatan',
  'kab. bangka selatan': 'Kab. Bangka Selatan',
  belitung: 'Kab. Belitung',
  'kab belitung': 'Kab. Belitung',
  'kab. belitung': 'Kab. Belitung',
  'belitung timur': 'Kab. Belitung Timur',
  'kab belitung timur': 'Kab. Belitung Timur',
  'kab. belitung timur': 'Kab. Belitung Timur',
};

export function normalizeDomisiliName(raw) {
  const s = String(raw || '').trim();
  if (!s) return 'Kota Pangkal Pinang';
  return LEGACY_DOMISILI_MAP[s.toLowerCase()] || s;
}

export const SALIMAH_PD_TO_DOMISILI = {
  'PW Bangka Belitung': 'Kota Pangkal Pinang',
  'PD Pangkalpinang': 'Kota Pangkal Pinang',
  'PD Bangka': 'Kab. Bangka',
  'PD Bangka Barat': 'Kab. Bangka Barat',
  'PD Bangka Tengah': 'Kab. Bangka Tengah',
  'PD Bangka Selatan': 'Kab. Bangka Selatan',
  'PD Belitung': 'Kab. Belitung',
  'PD Belitung Timur': 'Kab. Belitung Timur',
};

export const SEGMENTS = {
  Zakat: {
    label: 'Zakat',
    barClass: 'bg-emerald-600',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  'Infak/Sedekah': {
    label: 'Infak/Sedekah',
    barClass: 'bg-sky-600',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  Wakaf: {
    label: 'Wakaf',
    barClass: 'bg-amber-500',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  'DSKL/Fidyah': {
    label: 'DSKL/Fidyah',
    barClass: 'bg-violet-600',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
  },
};

export const DEFAULT_AKAD_CATALOG = [
  { name: 'Zakat Fitrah', segment: 'Zakat', defaultProgram: 'Umum', active: true },
  { name: 'Zakat Maal', segment: 'Zakat', defaultProgram: 'Umum', active: true },
  { name: 'Zakat Profesi', segment: 'Zakat', defaultProgram: 'Umum', active: true },
  { name: 'Bahagiakan Dai', segment: 'Infak/Sedekah', defaultProgram: 'Dakwah', active: true },
  { name: 'Bahagiakan Guru/ Dai', segment: 'Infak/Sedekah', defaultProgram: 'Dakwah', active: true },
  { name: 'Berbagi Takjil/ Iftar Bahagia', segment: 'Infak/Sedekah', defaultProgram: 'Dakwah', active: true },
  { name: 'Edisi Pelosok Ramadhan', segment: 'Infak/Sedekah', defaultProgram: 'Dakwah', active: true },
  { name: 'Ifthor Ramadhan', segment: 'Infak/Sedekah', defaultProgram: 'Dakwah', active: true },
  { name: 'Infak Umum (Bebas)', segment: 'Infak/Sedekah', defaultProgram: 'Umum', active: true },
  { name: 'Infak Peduli Bencana', segment: 'Infak/Sedekah', defaultProgram: 'Kemanusiaan/Bencana', active: true },
  { name: 'Kado Lebaran Yatim dan Dhuafa', segment: 'Infak/Sedekah', defaultProgram: 'Kemanusiaan/Bencana', active: true },
  { name: 'Palestina - Ifthor Keluarga Palestina', segment: 'Infak/Sedekah', defaultProgram: 'Kemanusiaan/Bencana', active: true },
  { name: 'Palestina - Infak Kemanusiaan', segment: 'Infak/Sedekah', defaultProgram: 'Kemanusiaan/Bencana', active: true },
  { name: 'Palestina - Kado Lebaran Keluarga Palestina', segment: 'Infak/Sedekah', defaultProgram: 'Kemanusiaan/Bencana', active: true },
  { name: 'Santunan Bahagia Yatim-Dhuafa', segment: 'Infak/Sedekah', defaultProgram: 'Kemanusiaan/Bencana', active: true },
  { name: 'Santunan Lansia Janda', segment: 'Infak/Sedekah', defaultProgram: 'Kemanusiaan/Bencana', active: true },
  { name: 'Sebar Quran Nusantara', segment: 'Infak/Sedekah', defaultProgram: 'Dakwah', active: true },
  { name: 'Sedekah Quran', segment: 'Infak/Sedekah', defaultProgram: 'Dakwah', active: true },
  { name: 'Sedekah Shubuh', segment: 'Infak/Sedekah', defaultProgram: 'Dakwah', active: true },
  { name: 'Shopping Bersama Yatim', segment: 'Infak/Sedekah', defaultProgram: 'Pendidikan', active: true },
  { name: 'THR Yatim dan Dhuafa', segment: 'Infak/Sedekah', defaultProgram: 'Kemanusiaan/Bencana', active: true },
  { name: 'Wakaf Lokal', segment: 'Wakaf', defaultProgram: 'Dakwah', active: true },
  { name: 'Wakaf Gedung Dakwah', segment: 'Wakaf', defaultProgram: 'Dakwah', active: true },
  { name: 'Fidyah', segment: 'DSKL/Fidyah', defaultProgram: 'Kemanusiaan/Bencana', active: true },
];

export const DEFAULT_PROGRAM_LIST = [
  'Umum',
  'Pendidikan',
  'Kesehatan',
  'Ekonomi/UMKM',
  'Dakwah',
  'Kemanusiaan/Bencana',
];

export const DEFAULT_BANK_ACCOUNTS = [
  {
    bank: 'BSI Yakesma',
    accountNumber: '7087589506',
    accountHolder: 'YYS Kesejahteraan Madani',
    cluster: 'Umum',
  },
  {
    bank: 'BSI Yakesma Babel',
    accountNumber: '7231422212',
    accountHolder: 'Yakesma Babel',
    cluster: 'Salimah',
  },
];

export const CLUSTERS = ['Umum', 'Salimah'];

export const CLUSTER_META = {
  Umum: {
    label: 'Umum',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  Salimah: {
    label: 'Salimah',
    badgeClass: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200',
  },
};

export const SALIMAH_PD_LIST = [
  'PW Bangka Belitung',
  'PD Bangka Barat',
  'PD Bangka Selatan',
  'PD Bangka Tengah',
  'PD Bangka',
  'PD Pangkalpinang',
  'PD Belitung',
  'PD Belitung Timur',
];

export function formatSalimahPdLabel(pd) {
  if (!pd) return '';
  return pd === 'PD Pangkalpinang' ? 'PD Pangkal Pinang' : pd;
}

export function formatBankAccountValue(acc) {
  if (!acc) return 'BSI Yakesma 7087589506';
  const num = String(acc.accountNumber || '').trim();
  if (!num || num === '-' || num.toLowerCase().includes('belum')) {
    return String(acc.bank || 'Rekening').trim();
  }
  return `${String(acc.bank || '').trim()} ${num}`.trim();
}

export function getDefaultBankAccountValue(bankAccounts = DEFAULT_BANK_ACCOUNTS, userCluster = 'Umum') {
  const list = Array.isArray(bankAccounts) && bankAccounts.length > 0 ? bankAccounts : DEFAULT_BANK_ACCOUNTS;
  if (userCluster === 'Salimah') {
    const salimahAcc = list.find((a) => a.cluster === 'Salimah')
      || list.find((a) => String(a.accountNumber || '').includes('7231422212'))
      || list.find((a) => String(a.accountHolder || '').toLowerCase().includes('babel'));
    if (salimahAcc) return formatBankAccountValue(salimahAcc);
  }
  const umumAcc = list.find((a) => a.cluster !== 'Salimah') || list[0];
  return formatBankAccountValue(umumAcc);
}

export function matchBankAccountForDonation(donation, bankAccounts = DEFAULT_BANK_ACCOUNTS) {
  const dest = String(donation?.destinationAccount || '').trim();
  const destLower = dest.toLowerCase();
  if (donation?.paymentMethod === 'Cash' && !destLower.startsWith('setor tunai ke ')) {
    return '__cash_operator__';
  }
  const list = Array.isArray(bankAccounts) ? bankAccounts : DEFAULT_BANK_ACCOUNTS;
  // 1. Match by exact account number (>= 5 digits) first to avoid collisions between two BSI accounts
  for (const acc of list) {
    const digits = String(acc.accountNumber || '').replace(/\D/g, '');
    if (digits.length >= 5 && dest.includes(digits)) {
      return formatBankAccountValue(acc);
    }
  }
  // 2. Fallback: match by longest bank name first so "BSI Yakesma Babel" matches before "BSI Yakesma"
  const sortedByName = [...list].sort((a, b) => String(b.bank || '').length - String(a.bank || '').length);
  for (const acc of sortedByName) {
    const bankName = String(acc.bank || '').trim().toLowerCase();
    if (bankName && destLower.includes(bankName)) {
      return formatBankAccountValue(acc);
    }
  }
  return '__other__';
}

export const DONOR_CATEGORIES = [
  'Perorangan',
  'Lembaga / Perusahaan',
  'Komunitas / Majelis',
  'Hamba Allah',
];

export const DEFAULT_APP_SETTINGS = {
  targetAmount: 6000000,
  periodLabel: '27 Des 2026 – 11 Mar 2027',
  periodStartDate: '2026-12-27',
  periodEndDate: '2027-03-11',
  zakatFitrahPerJiwa: 45000,
  nisabEmas: 119000000,
  prodaList: DEFAULT_PRODA_LIST,
  bankAccounts: DEFAULT_BANK_ACCOUNTS,
  akadCatalog: DEFAULT_AKAD_CATALOG,
  programList: DEFAULT_PROGRAM_LIST,
};

export const STATUS_META = {
  pending: {
    label: 'PENDING',
    desc: 'Menunggu Verifikasi',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  verified: {
    label: 'SAH',
    desc: 'Terverifikasi',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  rejected: {
    label: 'DITOLAK',
    desc: 'Perlu Revisi',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export const ROLE_META = {
  relawan: { label: 'Relawan Zakat', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  keuangan: { label: 'Operator Keuangan', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  admin: { label: 'Admin / Pimpinan', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
};

export function rp(amount) {
  const num = Number(amount) || 0;
  return 'Rp ' + new Intl.NumberFormat('id-ID').format(Math.round(num));
}

export function fmtDate(isoDate) {
  if (!isoDate) return '-';
  const parts = String(isoDate).slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const mIdx = Number(parts[1]) - 1;
  return `${Number(parts[2])} ${months[mIdx] || parts[1]} ${parts[0]}`;
}

export function fmtDateTime(isoString) {
  if (!isoString) return '-';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function normalizeWa(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return '0' + digits.slice(2);
  return digits;
}

export function waToInternational(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('62')) return digits;
  return '62' + digits;
}

export function getProdaCode(prodaName, prodaList = DEFAULT_PRODA_LIST) {
  const normalized = normalizeDomisiliName(prodaName);
  const found = prodaList.find(
    (p) => p.name === prodaName || normalizeDomisiliName(p.name) === normalized
  );
  return found ? found.code : 'BBL';
}

export function generateRegNo(prodaName, prodaList = DEFAULT_PRODA_LIST) {
  const code = getProdaCode(prodaName, prodaList);
  const now = new Date();
  const ym = String(now.getFullYear()).slice(2) + String(now.getMonth() + 1).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `YKS-${code}-${ym}-${rand}`;
}

export function generateBszNo() {
  const now = new Date();
  const ym = String(now.getFullYear()) + String(now.getMonth() + 1).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `BSZ/${ym}/${rand}`;
}

export function generateAmilId(prodaName, prodaList = DEFAULT_PRODA_LIST) {
  const code = getProdaCode(prodaName, prodaList);
  const rand = String(Math.floor(100 + Math.random() * 900));
  return `AMIL-${code}-${rand}`;
}

export function isTargetExemptRelawan(userOrAmilId) {
  const raw =
    typeof userOrAmilId === 'string'
      ? userOrAmilId
      : userOrAmilId?.amilId || '';
  return String(raw).trim().toUpperCase().startsWith('AMIL-');
}

export function isBootstrapAdminProfile(profile) {
  return (
    String(profile?.email || '').trim().toLowerCase() ===
    BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
  );
}

export function canProfileViewRelawanNames(profile) {
  if (!profile || profile.active === false) return false;
  if (isBootstrapAdminProfile(profile)) return true;
  return profile.role === 'admin' && profile.canViewRelawanNames === true;
}

export function evaluateTarget(achieved, target) {
  const tgt = Number(target) || 6000000;
  const val = Number(achieved) || 0;
  if (val < tgt) {
    return {
      key: 'belum',
      label: 'Belum On Target',
      shortLabel: 'Belum',
      diff: tgt - val,
      diffText: `Kurang ${rp(tgt - val)}`,
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      barClass: 'bg-rose-500',
      pct: Math.min(100, Math.round((val / tgt) * 100)),
    };
  }
  if (val === tgt) {
    return {
      key: 'capai',
      label: 'Capai Target',
      shortLabel: 'Capai',
      diff: 0,
      diffText: 'Target 100% terpenuhi',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      barClass: 'bg-emerald-600',
      pct: 100,
    };
  }
  return {
    key: 'lewat',
    label: 'Melewati Target',
    shortLabel: 'Lewat',
    diff: val - tgt,
    diffText: `Surplus ${rp(val - tgt)}`,
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    barClass: 'bg-sky-600',
    pct: 100,
  };
}
