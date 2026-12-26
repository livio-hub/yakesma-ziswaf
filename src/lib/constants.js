export const BOOTSTRAP_ADMIN_EMAIL = 'liviomayesta10@gmail.com';

export const DEFAULT_PRODA_LIST = [
  { name: 'Prowil', code: 'PRW' },
  { name: 'Pangkalpinang', code: 'PKP' },
  { name: 'Bangka', code: 'BKA' },
  { name: 'Bangka Barat', code: 'BBR' },
  { name: 'Bangka Tengah', code: 'BTG' },
  { name: 'Bangka Selatan', code: 'BSL' },
  { name: 'Belitung', code: 'BLT' },
  { name: 'Belitung Timur', code: 'BLM' },
];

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
  { name: 'Bahagiakan Dai', segment: 'Infak/Sedekah', defaultProgram: 'Dakwah', active: true },
  { name: 'Fidyah', segment: 'DSKL/Fidyah', defaultProgram: 'Kemanusiaan/Bencana', active: true },
  { name: 'Ifthor Ramadhan', segment: 'Infak/Sedekah', defaultProgram: 'Dakwah', active: true },
  { name: 'Infak Umum (Bebas)', segment: 'Infak/Sedekah', defaultProgram: 'Umum', active: true },
  { name: 'Infak Peduli Bencana', segment: 'Infak/Sedekah', defaultProgram: 'Kemanusiaan/Bencana', active: true },
  { name: 'Kado Lebaran Yatim dan Dhuafa', segment: 'Infak/Sedekah', defaultProgram: 'Kemanusiaan/Bencana', active: true },
  { name: 'Palestina - Ifthor Keluarga Palestina', segment: 'Infak/Sedekah', defaultProgram: 'Kemanusiaan/Bencana', active: true },
  { name: 'Palestina - Infak Kemanusiaan', segment: 'Infak/Sedekah', defaultProgram: 'Kemanusiaan/Bencana', active: true },
  { name: 'Palestina - Kado Lebaran Keluarga Palestina', segment: 'Infak/Sedekah', defaultProgram: 'Kemanusiaan/Bencana', active: true },
  { name: 'Sedekah Quran', segment: 'Infak/Sedekah', defaultProgram: 'Dakwah', active: true },
  { name: 'Sedekah Shubuh', segment: 'Infak/Sedekah', defaultProgram: 'Dakwah', active: true },
  { name: 'Shopping Bersama Yatim', segment: 'Infak/Sedekah', defaultProgram: 'Pendidikan', active: true },
  { name: 'Wakaf Lokal', segment: 'Wakaf', defaultProgram: 'Dakwah', active: true },
  { name: 'Wakaf Gedung Dakwah', segment: 'Wakaf', defaultProgram: 'Dakwah', active: true },
  { name: 'Zakat Fitrah', segment: 'Zakat', defaultProgram: 'Umum', active: true },
  { name: 'Zakat Maal', segment: 'Zakat', defaultProgram: 'Umum', active: true },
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
  { bank: 'BSI', accountNumber: '7123456789', accountHolder: 'YAKESMA Bangka Belitung' },
  { bank: 'BRI', accountNumber: '012301000456307', accountHolder: 'YAKESMA Bangka Belitung' },
  { bank: 'Mandiri', accountNumber: '1400012345678', accountHolder: 'YAKESMA Bangka Belitung' },
];

export const DONOR_CATEGORIES = [
  'Perorangan',
  'Lembaga / Perusahaan',
  'Komunitas / Majelis',
  'Hamba Allah',
];

export const DEFAULT_APP_SETTINGS = {
  targetAmount: 6000000,
  periodLabel: new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date()),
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
  relawan: { label: 'Relawan Amil', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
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
  const found = prodaList.find((p) => p.name === prodaName);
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
