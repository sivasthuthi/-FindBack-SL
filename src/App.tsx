/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback } from 'react';
import { detectBrowserLang, getDict } from './i18n';
import { PublicLayout, type PublicRoute } from './components/PublicLayout';
import { PublicPages } from './pages/PublicPages';
import { DashboardLayout, type DashboardRoute } from './components/DashboardLayout';
import { ReportLostPage } from './pages/dashboard/ReportLostPage';
import { ReportFoundPage } from './pages/dashboard/ReportFoundPage';
import { MatchesPage } from './pages/dashboard/MatchesPage';
import {
  ClaimsPage,
  MyReportsPage,
  NotificationsPage,
  OverviewPage,
  ProfileSettingsPage,
  TrackReportPage,
} from './pages/dashboard/DashboardSubpages';
import { QuickTranslateModal } from './components/QuickTranslateModal';
import { AdminPortalPage } from './pages/AdminPortalPage';
import { GuestReportFoundPage, GuestReportLostPage, GuestTrackPage } from './pages/GuestFoundPages';
import type {
  AuthUser,
  DraftItem,
  FoundReportItem,
  LostReportItem,
  NotificationItem,
  ThemeMode,
  WebsiteLang,
} from './types';

function checkIsAdminRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const hash = (window.location.hash || '').toLowerCase().replace(/\/+$/, '');
  const pathname = (window.location.pathname || '').toLowerCase().replace(/\/+$/, '');
  const params = new URLSearchParams(window.location.search || '');
  return (
    hash === '#admin-portal' ||
    hash === '#admin' ||
    pathname === '/admin' ||
    params.get('admin') === '1'
  );
}

function parseGuestTrackHash(): { ref: string; token: string } | null {
  if (typeof window === 'undefined') return null;
  const h = window.location.hash || '';
  if (!h.startsWith('#guest-track/')) return null;
  const parts = h.slice('#guest-track/'.length).split('/');
  if (parts.length < 2) return null;
  try {
    const ref = decodeURIComponent(parts[0] || '').trim();
    const tok = decodeURIComponent(parts[1] || '').trim();
    return ref || tok ? { ref, token: tok } : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(checkIsAdminRoute);
  const [lang, setLang] = useState<WebsiteLang>(() => detectBrowserLang());
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem('fbsl_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [simpleMode, setSimpleMode] = useState(false);
  const [translateOpen, setTranslateOpen] = useState(false);

  // In-memory auth session token (never stored in localStorage)
  const [token, setToken] = useState<string>('');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [viewMode, setViewMode] = useState<'public' | 'dashboard'>('public');
  const [publicRoute, setPublicRoute] = useState<PublicRoute>('home');
  const [dashRoute, setDashRoute] = useState<DashboardRoute>('overview');

  // Form states lifted so switching languages NEVER loses user-entered data
  const [lostFormState, setLostFormState] = useState<Record<string, string>>({
    urgency: 'normal',
    preferredLanguage: 'English',
  });
  const [lostDraftId, setLostDraftId] = useState<string | undefined>(undefined);
  const [foundFormState, setFoundFormState] = useState<Record<string, string>>({
    preferredLanguage: 'English',
  });
  const [foundDraftId, setFoundDraftId] = useState<string | undefined>(undefined);
  const [guestFoundFormState, setGuestFoundFormState] = useState<Record<string, string>>({
    preferredLanguage: 'English',
    contactMethod: 'email',
  });
  const [guestLostFormState, setGuestLostFormState] = useState<Record<string, string>>({
    preferredLanguage: 'English',
  });
  const [guestTrackRef, setGuestTrackRef] = useState('');
  const [guestTrackToken, setGuestTrackToken] = useState('');

  // Dashboard data
  const [lostReports, setLostReports] = useState<LostReportItem[]>([]);
  const [foundReports, setFoundReports] = useState<FoundReportItem[]>([]);
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [matchesCount, setMatchesCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [trackRef, setTrackRef] = useState('');
  const [bannerMsg, setBannerMsg] = useState('');

  const dict = getDict(lang);

  // Listen for hash route changes to support hidden #admin-portal and #guest-track/<ref>/<token>
  useEffect(() => {
    const syncHash = () => {
      setIsAdminRoute(checkIsAdminRoute());
      const gt = parseGuestTrackHash();
      if (gt) {
        setGuestTrackRef(gt.ref);
        setGuestTrackToken(gt.token);
        setViewMode('public');
        setPublicRoute('guest-track');
      }
    };
    syncHash();
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        window.history.replaceState(null, '', '#admin-portal');
        setIsAdminRoute(true);
      }
    };
    window.addEventListener('hashchange', syncHash);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('hashchange', syncHash);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Sync theme & accessibility attributes to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('fbsl_theme', theme);
    } catch {
      // Ignore storage error
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem('fbsl_lang', lang);
    } catch {
      // Ignore storage error
    }
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-text-size', user?.preferences.textSize || 'normal');
    root.setAttribute('data-high-contrast', user?.preferences.highContrast ? 'true' : 'false');
  }, [user?.preferences.textSize, user?.preferences.highContrast]);

  const loadDashboardData = useCallback(async (tok: string) => {
    if (!tok) return;
    const headers = { Authorization: `Bearer ${tok}` };
    try {
      const [repRes, drRes, matRes, notifRes] = await Promise.all([
        fetch('/api/reports/mine', { headers }),
        fetch('/api/drafts', { headers }),
        fetch('/api/matches', { headers }),
        fetch('/api/notifications', { headers }),
      ]);
      if (repRes.ok) {
        const d = await repRes.json();
        setLostReports(d.lost || []);
        setFoundReports(d.found || []);
      }
      if (drRes.ok) {
        const d = await drRes.json();
        setDrafts(d.drafts || []);
      }
      if (matRes.ok) {
        const d = await matRes.json();
        setMatchesCount((d.matches || []).length);
      }
      if (notifRes.ok) {
        const d = await notifRes.json();
        setNotifications(d.notifications || []);
        setUnreadCount(d.unreadCount || 0);
        setSmtpConfigured(Boolean(d.smtpConfigured));
      }
    } catch {
      // Non-fatal background refresh error
    }
  }, []);

  // Poll notifications every 12 seconds when signed in
  useEffect(() => {
    if (!token) return;
    const id = window.setInterval(async () => {
      try {
        const r = await fetch('/api/notifications', { headers: { Authorization: `Bearer ${token}` } });
        if (r.ok) {
          const d = await r.json();
          setNotifications(d.notifications || []);
          setUnreadCount(d.unreadCount || 0);
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 12_000);
    return () => window.clearInterval(id);
  }, [token]);

  const handleChangeLang = (nextLang: WebsiteLang) => {
    setLang(nextLang);
    if (token && user) {
      const nextPrefs = { ...user.preferences, websiteLang: nextLang };
      setUser({ ...user, preferences: nextPrefs });
      fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ preferences: { websiteLang: nextLang } }),
      }).catch(() => null);
    }
  };

  const handleAuthSuccess = (tok: string, loggedInUser: AuthUser) => {
    setToken(tok);
    setUser(loggedInUser);
    setLang(loggedInUser.preferences.websiteLang || lang);
    setTheme(loggedInUser.preferences.theme || theme);
    setSimpleMode(Boolean(loggedInUser.preferences.simpleLanguageMode));
    setViewMode('dashboard');
    setDashRoute('overview');
    loadDashboardData(tok);
  };

  const handleLogout = () => {
    if (token) {
      fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => null);
    }
    setToken('');
    setUser(null);
    setLostReports([]);
    setFoundReports([]);
    setDrafts([]);
    setNotifications([]);
    setUnreadCount(0);
    setMatchesCount(0);
    setViewMode('public');
    setPublicRoute('home');
  };

  const handleUserUpdated = (u: AuthUser) => {
    setUser(u);
    setLang(u.preferences.websiteLang);
    setTheme(u.preferences.theme);
    setSimpleMode(u.preferences.simpleLanguageMode);
  };

  const handleResumeDraft = (d: DraftItem) => {
    if (d.type === 'lost') {
      setLostFormState({ ...d.data });
      setLostDraftId(d.id);
      setDashRoute('report-lost');
    } else {
      setFoundFormState({ ...d.data });
      setFoundDraftId(d.id);
      setDashRoute('report-found');
    }
  };

  const handleDeleteDraft = async (id: string) => {
    await fetch(`/api/drafts/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    loadDashboardData(token);
  };

  if (isAdminRoute) {
    return (
      <AdminPortalPage
        onExit={() => {
          window.history.replaceState(null, '', '/');
          setIsAdminRoute(false);
        }}
      />
    );
  }

  return (
    <>
      {viewMode === 'dashboard' && user && token ? (
        <DashboardLayout
          route={dashRoute}
          onNavigate={(r) => {
            setBannerMsg('');
            setDashRoute(r);
          }}
          onBackHome={() => setViewMode('public')}
          user={user}
          dict={dict}
          lang={lang}
          onChangeLang={handleChangeLang}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          unreadCount={unreadCount}
          onOpenTranslate={() => setTranslateOpen(true)}
          onLogout={handleLogout}
        >
          {bannerMsg && (
            <div className="mb-5 flex items-center justify-between rounded-lg border border-[#2E936A]/40 bg-[#2E936A]/10 px-4 py-3 text-sm text-[#171A35] dark:text-white">
              <span>{bannerMsg}</span>
              <button type="button" onClick={() => setBannerMsg('')} className="text-xs underline">
                Dismiss
              </button>
            </div>
          )}

          {dashRoute === 'overview' && (
            <OverviewPage
              dict={dict}
              lost={lostReports}
              found={foundReports}
              drafts={drafts}
              matchesCount={matchesCount}
              unreadCount={unreadCount}
              onNavigate={setDashRoute}
              onResumeDraft={handleResumeDraft}
              onDeleteDraft={handleDeleteDraft}
            />
          )}

          {dashRoute === 'report-lost' && (
            <ReportLostPage
              token={token}
              dict={dict}
              formState={lostFormState}
              setFormState={setLostFormState}
              draftId={lostDraftId}
              onDraftSaved={() => loadDashboardData(token)}
              onSubmitted={(ref, count) => {
                setLostFormState({ urgency: 'normal', preferredLanguage: 'English' });
                setLostDraftId(undefined);
                setBannerMsg(
                  `Lost NIC report ${ref} submitted.${count > 0 ? ` ${count} potential match(es) detected immediately!` : ' You will be alerted if a match is found.'}`,
                );
                loadDashboardData(token);
                setDashRoute(count > 0 ? 'matches' : 'reports');
              }}
            />
          )}

          {dashRoute === 'report-found' && (
            <ReportFoundPage
              token={token}
              dict={dict}
              formState={foundFormState}
              setFormState={setFoundFormState}
              draftId={foundDraftId}
              onDraftSaved={() => loadDashboardData(token)}
              onGoReports={() => {
                setFoundFormState({ preferredLanguage: 'English' });
                setFoundDraftId(undefined);
                loadDashboardData(token);
                setDashRoute('reports');
              }}
            />
          )}

          {dashRoute === 'reports' && (
            <MyReportsPage
              token={token}
              lost={lostReports}
              found={foundReports}
              onReload={() => loadDashboardData(token)}
              onTrackRef={(ref) => {
                setTrackRef(ref);
                setDashRoute('track');
              }}
            />
          )}

          {dashRoute === 'matches' && (
            <MatchesPage token={token} onRefreshCounts={() => loadDashboardData(token)} />
          )}

          {dashRoute === 'claims' && <ClaimsPage token={token} />}

          {dashRoute === 'notifications' && (
            <NotificationsPage
              token={token}
              notifications={notifications}
              smtpConfigured={smtpConfigured}
              onRefresh={() => loadDashboardData(token)}
              onNavigate={setDashRoute}
            />
          )}

          {dashRoute === 'track' && (
            <TrackReportPage
              token={token}
              initialRef={trackRef}
              ownRefs={[...lostReports.map((r) => r.referenceNumber), ...foundReports.map((r) => r.referenceNumber)]}
            />
          )}

          {(dashRoute === 'profile' || dashRoute === 'settings') && (
            <ProfileSettingsPage
              token={token}
              user={user}
              mode={dashRoute}
              onUserUpdated={handleUserUpdated}
            />
          )}
        </DashboardLayout>
      ) : (
        <PublicLayout
          route={publicRoute}
          onNavigate={setPublicRoute}
          dict={dict}
          lang={lang}
          onChangeLang={handleChangeLang}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          simpleMode={simpleMode}
          onToggleSimpleMode={() => setSimpleMode((s) => !s)}
          onOpenTranslate={() => setTranslateOpen(true)}
          isLoggedIn={Boolean(user && token)}
          onGoDashboard={() => setViewMode('dashboard')}
        >
          {publicRoute === 'report-lost-guest' ? (
            <GuestReportLostPage
              dict={dict}
              formState={guestLostFormState}
              setFormState={setGuestLostFormState}
              onOpenTrackRef={(ref) => {
                setGuestTrackRef(ref);
                setGuestTrackToken('');
                setPublicRoute('guest-track');
              }}
              onNavigate={setPublicRoute}
            />
          ) : publicRoute === 'report-found-guest' ? (
            <GuestReportFoundPage
              dict={dict}
              formState={guestFoundFormState}
              setFormState={setGuestFoundFormState}
              onOpenGuestTrack={(ref, tok) => {
                setGuestTrackRef(ref);
                setGuestTrackToken(tok);
                setPublicRoute('guest-track');
              }}
              onNavigate={setPublicRoute}
            />
          ) : publicRoute === 'guest-track' ? (
            <GuestTrackPage
              initialRef={guestTrackRef}
              initialToken={guestTrackToken}
              onNavigate={setPublicRoute}
            />
          ) : (
            <PublicPages
              route={publicRoute}
              onNavigate={setPublicRoute}
              dict={dict}
              lang={lang}
              simpleMode={simpleMode}
              onAuthSuccess={handleAuthSuccess}
              onOpenAdminLogin={() => {
                window.history.replaceState(null, '', '#admin-portal');
                setIsAdminRoute(true);
              }}
            />
          )}
        </PublicLayout>
      )}

      <QuickTranslateModal
        open={translateOpen}
        onClose={() => setTranslateOpen(false)}
        title={dict.common.translateTitle}
        privacyNote={dict.common.translateNote}
      />
    </>
  );
}
