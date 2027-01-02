import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Database,
  FileSpreadsheet,
  FileText,
  Home,
  LogOut,
  Menu,
  PlayCircle,
  PlusCircle,
  Settings,
  Target,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_APP_SETTINGS,
  ROLE_META,
  canProfileViewRelawanNames,
  normalizeDomisiliName,
} from './lib/constants';
import { auth, logoutUser, signInWithGoogle } from './lib/firebase';
import {
  ensureAppSettings,
  ensureRelawanRosterSeeded,
  ensureUserProfile,
  subscribeAllUsers,
  subscribeAuditLogs,
  subscribeBankMutations,
  subscribeDonations,
  subscribeDonors,
  subscribePersonalDonorDonations,
  subscribeRelawanIdentities,
  subscribeRelawanRoster,
  subscribeSettings,
  subscribeStaffInvites,
  subscribeUserProfile,
} from './lib/dataService';
import PublicLanding from './components/PublicLanding';
import RelawanActivationGate from './components/RelawanActivationGate';
import RelawanPortal from './components/RelawanPortal';
import OperatorPortal from './components/OperatorPortal';
import AdminPortal from './components/AdminPortal';
import DonationDetailSheet from './components/DonationDetailSheet';
import VideoTutorialModal from './components/VideoTutorialModal';

const WORKSPACE_TABS = {
  relawan: [
    { key: 'beranda', label: 'Beranda', icon: Home },
    { key: 'input', label: 'Input Donasi', icon: PlusCircle },
    { key: 'riwayat', label: 'Riwayat', icon: ClipboardList },
    { key: 'profil', label: 'Profil', icon: User },
  ],
  keuangan: [
    { key: 'antrean', label: 'Antrean', icon: CheckCircle2 },
    { key: 'mutasi', label: 'Mutasi CSV', icon: FileSpreadsheet },
    { key: 'riwayat', label: 'Riwayat', icon: ClipboardList },
    { key: 'backup', label: 'Backup', icon: Database },
  ],
  admin: [
    { key: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { key: 'target', label: 'Target', icon: Target },
    { key: 'pengguna', label: 'Pengguna', icon: Users },
    { key: 'laporan', label: 'Laporan', icon: FileText },
    { key: 'master', label: 'Master', icon: Settings },
  ],
};

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState(null);
  const [authState, setAuthState] = useState({ loading: false, error: '', needsStandalone: false });

  const [profile, setProfile] = useState(null);
  const [settings, setSettings] = useState(DEFAULT_APP_SETTINGS);
  const [users, setUsers] = useState([]);
  const [staffInvites, setStaffInvites] = useState([]);
  const [relawanRoster, setRelawanRoster] = useState([]);
  const [relawanIdentities, setRelawanIdentities] = useState([]);
  const [donors, setDonors] = useState([]);
  const [donations, setDonations] = useState([]);
  const [personalDonorDonations, setPersonalDonorDonations] = useState([]);
  const [dbMutations, setDbMutations] = useState([]);
  const [localMutations, setLocalMutations] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  const [activeWorkspace, setActiveWorkspace] = useState('relawan');
  const [activeTab, setActiveTab] = useState('beranda');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [initialPay, setInitialPay] = useState('Transfer');
  const [editDonation, setEditDonation] = useState(null);
  const [selectedDetail, setSelectedDetail] = useState(null); // { donation, matchedInfo }
  const [toastMsg, setToastMsg] = useState('');
  const [appError, setAppError] = useState('');

  const showToast = (msg) => {
    setToastMsg(msg);
    clearTimeout(window.__yakesmaToastTimer);
    window.__yakesmaToastTimer = setTimeout(() => setToastMsg(''), 3400);
  };

  // Live public Master Data (nisab, fitrah, official bank accounts, akad catalog) — also powers unauthenticated landing calculator
  useEffect(() => {
    const unsubSettings = subscribeSettings((s) => setSettings(s));
    return () => unsubSettings?.();
  }, []);

  // Auth listener & initial profile bootstrap
  useEffect(() => {
    let unsubProfile = null;
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      unsubProfile?.();
      unsubProfile = null;

      setFbUser(user);
      setAppError('');

      if (!user) {
        setProfile(null);
        setUsers([]);
        setStaffInvites([]);
        setRelawanRoster([]);
        setRelawanIdentities([]);
        setDonors([]);
        setDonations([]);
        setPersonalDonorDonations([]);
        setDbMutations([]);
        setAuditLogs([]);
        setAuthReady(true);
        return;
      }

      try {
        const ensured = await ensureUserProfile(user, DEFAULT_APP_SETTINGS.prodaList);
        const initialSettings = await ensureAppSettings(ensured);
        setProfile(ensured);
        setSettings(initialSettings);

        const defaultWs = ensured.role === 'admin' ? 'admin' : ensured.role === 'keuangan' ? 'keuangan' : 'relawan';
        setActiveWorkspace(defaultWs);
        setActiveTab(WORKSPACE_TABS[defaultWs][0].key);

        unsubProfile = subscribeUserProfile(user.uid, (p) => setProfile(p));

        if (ensured.role === 'admin') {
          ensureRelawanRosterSeeded(ensured)
            .then((res) => {
              if (res?.seeded > 0) {
                showToast(`${res.seeded} ID Relawan resmi dari Excel otomatis di-inject ke database.`);
              }
            })
            .catch(() => {});
        }
      } catch (err) {
        setAppError(err.message || 'Gagal memuat profil pengguna.');
      } finally {
        setAuthReady(true);
      }
    });

    return () => {
      unsubAuth();
      unsubProfile?.();
    };
  }, []);

  // Role-scoped Firestore subscriptions (strictly gated on resolved active & verified profile)
  useEffect(() => {
    if (!profile || profile.active === false) return undefined;
    const unsubs = [];
    const isIdVerified =
      profile.role !== 'relawan' || !profile.idStatus || profile.idStatus === 'verified';

    try {
      unsubs.push(subscribePersonalDonorDonations(profile.email, setPersonalDonorDonations));

      if (isIdVerified) {
        unsubs.push(subscribeDonors(profile, setDonors));
        unsubs.push(subscribeDonations(profile, setDonations));
      } else {
        setDonors([]);
        setDonations([]);
      }

      if (isIdVerified && (profile.role === 'keuangan' || profile.role === 'admin')) {
        unsubs.push(subscribeBankMutations(setDbMutations));
      }
      if (profile.role === 'admin') {
        unsubs.push(subscribeAllUsers(setUsers));
        unsubs.push(subscribeStaffInvites(setStaffInvites));
        unsubs.push(subscribeRelawanRoster(setRelawanRoster));
        unsubs.push(subscribeAuditLogs(setAuditLogs));
      }
      if (canProfileViewRelawanNames(profile)) {
        unsubs.push(subscribeRelawanIdentities(setRelawanIdentities));
      } else {
        setRelawanIdentities([]);
      }
    } catch (err) {
      setAppError(err.message || 'Gagal menyinkronkan data.');
    }

    return () => {
      unsubs.forEach((u) => u?.());
    };
  }, [profile?.uid, profile?.role, profile?.email, profile?.active, profile?.idStatus, profile?.canViewRelawanNames]);

  const handleSignIn = async () => {
    setAuthState({ loading: true, error: '', needsStandalone: false });
    const res = await signInWithGoogle();
    if (res.redirectedToLocalhost) return;
    if (res.error) {
      setAuthState({
        loading: false,
        error:
          res.code === 'auth/popup-blocked'
            ? 'Popup masuk diblokir browser. Buka aplikasi di tab browser baru untuk masuk dengan Google.'
            : res.code === 'auth/unauthorized-domain'
            ? 'Domain ini belum diotorisasi atau masih propagasi (~60 detik). Muat ulang halaman atau buka URL utama.'
            : res.error.message || 'Gagal masuk dengan Google.',
        needsStandalone: Boolean(res.needsStandalone),
      });
    } else {
      setAuthState({ loading: false, error: '', needsStandalone: false });
    }
  };

  const handleLogout = async () => {
    await logoutUser();
    setSelectedDetail(null);
    setEditDonation(null);
    showToast('Anda telah keluar.');
  };

  const allowedWorkspaces = useMemo(() => {
    if (!profile) return [];
    if (profile.role === 'admin') return ['admin', 'keuangan', 'relawan'];
    if (profile.role === 'keuangan') return ['keuangan', 'relawan'];
    return ['relawan'];
  }, [profile]);

  const switchWorkspace = (ws) => {
    setActiveWorkspace(ws);
    setActiveTab(WORKSPACE_TABS[ws][0].key);
    setEditDonation(null);
  };

  const myDonations = useMemo(
    () => donations.filter((d) => d.amilUid === profile?.uid),
    [donations, profile?.uid]
  );

  const pendingBadgeCount = useMemo(
    () => donations.filter((d) => d.status === 'pending').length,
    [donations]
  );

  const pendingApprovalCount = useMemo(
    () => users.filter((u) => u.idStatus === 'pending_approval').length,
    [users]
  );

  const isIdVerified =
    !profile || profile.role !== 'relawan' || !profile.idStatus || profile.idStatus === 'verified';

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 grid place-items-center p-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-600 text-white font-bold text-xl grid place-items-center animate-pulse">
            P
          </div>
          <div className="text-sm font-semibold text-slate-600">Memuat Panziswil Babel...</div>
        </div>
      </div>
    );
  }

  if (!fbUser || !profile) {
    return <PublicLanding settings={settings} onSignIn={handleSignIn} authState={authState} />;
  }

  if (profile.active === false) {
    return (
      <div className="min-h-screen bg-slate-50 grid place-items-center p-6">
        <div className="max-w-sm w-full bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3 shadow-xs">
          <div className="font-bold text-lg text-slate-900">Akun Dinonaktifkan</div>
          <p className="text-sm text-slate-600">
            Akun <b>{profile.email}</b> sedang dinonaktifkan oleh Admin Panziswil Babel. Hubungi pengurus wilayah untuk mengaktifkan kembali.
          </p>
          <button
            onClick={handleLogout}
            className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold"
          >
            Keluar
          </button>
        </div>
      </div>
    );
  }

  if (!isIdVerified) {
    return (
      <>
        <RelawanActivationGate
          profile={profile}
          settings={settings}
          personalDonorDonations={personalDonorDonations}
          onOpenDetail={(donation) => setSelectedDetail({ donation, matchedInfo: null })}
          onLogout={handleLogout}
          showToast={showToast}
        />
        {selectedDetail && (
          <DonationDetailSheet
            donation={
              personalDonorDonations.find((d) => d.id === selectedDetail.donation.id) ||
              selectedDetail.donation
            }
            profile={profile}
            canVerify={false}
            matchedInfo={null}
            onClose={() => setSelectedDetail(null)}
            onStartRevision={() => {}}
            showToast={showToast}
          />
        )}
        {toastMsg && (
          <div className="fixed left-4 right-4 sm:left-auto sm:right-6 bottom-6 z-50 sm:max-w-sm">
            <div className="bg-slate-900 text-white text-xs sm:text-sm font-medium rounded-2xl px-4 py-3 shadow-lg">
              {toastMsg}
            </div>
          </div>
        )}
      </>
    );
  }

  const tabs = WORKSPACE_TABS[activeWorkspace] || WORKSPACE_TABS.relawan;
  const roleMeta = ROLE_META[profile.role] || ROLE_META.relawan;
  const activeTabObj = tabs.find((t) => t.key === activeTab) || tabs[0];
  const hasAnyPendingBadge =
    (allowedWorkspaces.includes('admin') && pendingApprovalCount > 0) ||
    (allowedWorkspaces.includes('keuangan') && pendingBadgeCount > 0);

  const renderSidebarBody = (isMobile = false) => (
    <>
      <div className="space-y-5 overflow-y-auto pr-0.5">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2.5 min-w-0">
            {!isMobile && (
              <button
                type="button"
                onClick={() => setDesktopSidebarOpen(false)}
                className="w-8 h-8 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 grid place-items-center shrink-0 transition"
                aria-label="Tutup menu samping"
                title="Sembunyikan menu"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-bold grid place-items-center shrink-0">
              P
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm leading-tight truncate">Panziswil Babel</div>
            </div>
          </div>
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              className="w-8 h-8 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 grid place-items-center shrink-0"
              aria-label="Tutup menu"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {allowedWorkspaces.length > 1 && (
          <div className="space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2">
              Portal Kerja
            </div>
            <div className="grid gap-1">
              {allowedWorkspaces.map((ws) => (
                <button
                  key={ws}
                  onClick={() => {
                    switchWorkspace(ws);
                    if (isMobile) setMobileDrawerOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition flex items-center justify-between ${
                    activeWorkspace === ws
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span>
                    {ws === 'admin'
                      ? 'Admin & Pimpinan'
                      : ws === 'keuangan'
                      ? 'Operator Keuangan'
                      : 'Relawan Zakat'}
                  </span>
                  {ws === 'admin' && pendingApprovalCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px]">
                      {pendingApprovalCount}
                    </span>
                  )}
                  {ws === 'keuangan' && pendingBadgeCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px]">
                      {pendingBadgeCount}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2">Menu</div>
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                onClick={() => {
                  if (t.key === 'input' && activeTab !== 'input') {
                    setEditDonation(null);
                  }
                  setActiveTab(t.key);
                  if (isMobile) setMobileDrawerOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold transition ${
                  activeTab === t.key
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {t.label}
                </span>
                {t.key === 'antrean' && pendingBadgeCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                      activeTab === t.key ? 'bg-white text-emerald-700' : 'bg-rose-600 text-white'
                    }`}
                  >
                    {pendingBadgeCount}
                  </span>
                )}
                {t.key === 'pengguna' && pendingApprovalCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                      activeTab === t.key ? 'bg-white text-emerald-700' : 'bg-amber-500 text-white'
                    }`}
                  >
                    {pendingApprovalCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="pt-4 border-t border-slate-200 space-y-2.5 shrink-0">
        <div className="px-1">
          <div className="font-bold text-xs text-slate-900 truncate">{profile.name}</div>
          <div className="text-[11px] text-slate-500 truncate">
            {profile.amilId} · {normalizeDomisiliName(profile.proda)}
          </div>
          <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${roleMeta.badgeClass}`}>
            {roleMeta.label}
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            setMobileDrawerOpen(false);
            setVideoOpen(true);
          }}
          className="w-full py-2 px-3 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-800 inline-flex items-center justify-center gap-1.5 transition"
        >
          <PlayCircle className="w-3.5 h-3.5" /> Video Tutorial Relawan
        </button>
        <button
          onClick={() => {
            setMobileDrawerOpen(false);
            handleLogout();
          }}
          className="w-full py-2 px-3 rounded-xl border border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-xs font-semibold text-slate-600 inline-flex items-center justify-center gap-1.5 transition"
        >
          <LogOut className="w-3.5 h-3.5" /> Keluar
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Mobile Left Burger Drawer */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white h-full border-r border-slate-200 p-4 flex flex-col justify-between shadow-2xl">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}

      {/* Desktop Left Sidebar (collapsible via burger button) */}
      {desktopSidebarOpen && (
        <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 p-4 justify-between z-30">
          {renderSidebarBody(false)}
        </aside>
      )}

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-h-screen transition-all ${
          desktopSidebarOpen ? 'lg:pl-64' : 'lg:pl-0'
        }`}
      >
        {/* Desktop Top Bar when left sidebar is collapsed */}
        {!desktopSidebarOpen && (
          <header className="hidden lg:flex sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-5 h-14 items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setDesktopSidebarOpen(true)}
                className="relative w-9 h-9 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 grid place-items-center shrink-0 transition"
                aria-label="Buka menu samping"
                title="Buka menu"
              >
                <Menu className="w-4 h-4" />
                {hasAnyPendingBadge && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-600" />
                )}
              </button>
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-bold text-sm grid place-items-center shrink-0">
                P
              </div>
              <div className="font-bold text-sm text-slate-900 truncate">Panziswil Babel</div>
              {activeTabObj && (
                <span className="text-xs text-slate-400">· {activeTabObj.label}</span>
              )}
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div className="text-right">
                <div className="text-xs font-bold text-slate-900 leading-tight">{profile.name}</div>
                <div className="text-[11px] text-slate-500">
                  {profile.amilId} · {normalizeDomisiliName(profile.proda)}
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-xs font-semibold text-slate-600 transition"
              >
                <LogOut className="w-3.5 h-3.5" /> Keluar
              </button>
            </div>
          </header>
        )}

        {/* Mobile Header with Left Burger Button */}
        <header className="lg:hidden sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-3.5 py-2.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="relative w-9 h-9 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 grid place-items-center shrink-0"
                aria-label="Buka menu navigasi"
              >
                <Menu className="w-5 h-5" />
                {hasAnyPendingBadge && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-600" />
                )}
              </button>
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-bold text-sm grid place-items-center shrink-0">
                P
              </div>
              <div className="min-w-0">
                <div className="font-bold text-sm leading-tight truncate">Panziswil Babel</div>
                <div className="text-[11px] text-slate-500 truncate">
                  {profile.name} · {profile.amilId} · {normalizeDomisiliName(profile.proda)}
                </div>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="w-8 h-8 rounded-full border border-slate-200 text-slate-600 grid place-items-center shrink-0"
              aria-label="Keluar"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          {allowedWorkspaces.length > 1 && (
            <div className="flex gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
              {allowedWorkspaces.map((ws) => (
                <button
                  key={ws}
                  onClick={() => switchWorkspace(ws)}
                  className={`flex-1 py-1.5 px-2 rounded-lg transition truncate ${
                    activeWorkspace === ws ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {ws === 'admin'
                    ? `Admin${pendingApprovalCount ? ` (${pendingApprovalCount})` : ''}`
                    : ws === 'keuangan'
                    ? `Operator${pendingBadgeCount ? ` (${pendingBadgeCount})` : ''}`
                    : 'Relawan Zakat'}
                </button>
              ))}
            </div>
          )}
        </header>

        {/* Page Body */}
        <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-5 pb-24 lg:pb-8">
          {appError && (
            <div role="alert" className="mb-4 rounded-2xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800 break-words">
              {appError}
            </div>
          )}

          {activeWorkspace === 'relawan' && (
            <RelawanPortal
              activeTab={activeTab}
              profile={profile}
              settings={settings}
              donors={donors}
              myDonations={myDonations}
              personalDonorDonations={personalDonorDonations}
              editDonation={editDonation}
              initialPay={initialPay}
              onStartNew={(pay) => {
                setEditDonation(null);
                setInitialPay(pay);
                setActiveTab('input');
              }}
              onClearEdit={() => setEditDonation(null)}
              onNavigateTab={setActiveTab}
              onSelectDonation={(donation, matchedInfo) => setSelectedDetail({ donation, matchedInfo })}
              onLogout={handleLogout}
              showToast={showToast}
            />
          )}

          {activeWorkspace === 'keuangan' && (
            <OperatorPortal
              activeTab={activeTab}
              profile={profile}
              settings={settings}
              donors={donors}
              donations={donations}
              dbMutations={dbMutations}
              localMutations={localMutations}
              setLocalMutations={setLocalMutations}
              onNavigateTab={setActiveTab}
              onSelectDonation={(donation, matchedInfo) => setSelectedDetail({ donation, matchedInfo })}
              showToast={showToast}
            />
          )}

          {activeWorkspace === 'admin' && (
            <AdminPortal
              activeTab={activeTab}
              profile={profile}
              settings={settings}
              users={users}
              staffInvites={staffInvites}
              relawanRoster={relawanRoster}
              relawanIdentities={relawanIdentities}
              donors={donors}
              donations={donations}
              dbMutations={dbMutations}
              auditLogs={auditLogs}
              showToast={showToast}
            />
          )}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 safe-pb grid"
          style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
        >
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => {
                  if (t.key === 'input' && activeTab !== 'input') {
                    setEditDonation(null);
                  }
                  setActiveTab(t.key);
                }}
                className={`relative py-2.5 flex flex-col items-center gap-0.5 text-[11px] font-semibold ${
                  active ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-full px-1">{t.label}</span>
                {t.key === 'antrean' && pendingBadgeCount > 0 && (
                  <span className="absolute top-1.5 right-1/4 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] grid place-items-center">
                    {pendingBadgeCount}
                  </span>
                )}
                {t.key === 'pengguna' && pendingApprovalCount > 0 && (
                  <span className="absolute top-1.5 right-1/4 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[10px] grid place-items-center">
                    {pendingApprovalCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Donation Detail Modal / Sheet */}
      {selectedDetail && (
        <DonationDetailSheet
          donation={
            donations.find((d) => d.id === selectedDetail.donation.id) ||
            personalDonorDonations.find((d) => d.id === selectedDetail.donation.id) ||
            selectedDetail.donation
          }
          profile={profile}
          canVerify={
            activeWorkspace === 'keuangan' &&
            (profile.role === 'keuangan' || profile.role === 'admin')
          }
          matchedInfo={selectedDetail.matchedInfo}
          onClose={() => setSelectedDetail(null)}
          onStartRevision={(d) => {
            setSelectedDetail(null);
            setEditDonation(d);
            setActiveWorkspace('relawan');
            setActiveTab('input');
          }}
          showToast={showToast}
        />
      )}

      <VideoTutorialModal open={videoOpen} onClose={() => setVideoOpen(false)} />

      {/* Toast */}
      {toastMsg && (
        <div className="fixed left-4 right-4 sm:left-auto sm:right-6 bottom-20 lg:bottom-6 z-50 sm:max-w-sm">
          <div className="bg-slate-900 text-white text-xs sm:text-sm font-medium rounded-2xl px-4 py-3 shadow-lg">
            {toastMsg}
          </div>
        </div>
      )}
    </div>
  );
}
