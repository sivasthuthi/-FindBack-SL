import { useState, type ReactNode } from 'react';
import {
  Bell,
  FilePlus2,
  FileSearch,
  FileText,
  Globe,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Route,
  Settings,
  ShieldCheck,
  Sun,
  User,
  X,
  Home,
} from 'lucide-react';
import type { TranslationDict } from '../i18n/en';
import type { AuthUser, ThemeMode, WebsiteLang } from '../types';

export type DashboardRoute =
  | 'overview'
  | 'report-lost'
  | 'report-found'
  | 'reports'
  | 'matches'
  | 'claims'
  | 'notifications'
  | 'track'
  | 'profile'
  | 'settings';

interface DashboardLayoutProps {
  route: DashboardRoute;
  onNavigate: (r: DashboardRoute) => void;
  onBackHome: () => void;
  user: AuthUser;
  dict: TranslationDict;
  lang: WebsiteLang;
  onChangeLang: (lang: WebsiteLang) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  unreadCount: number;
  onOpenTranslate: () => void;
  onLogout: () => void;
  children: ReactNode;
}

export function DashboardLayout({
  route,
  onNavigate,
  onBackHome,
  user,
  dict,
  lang,
  onChangeLang,
  theme,
  onToggleTheme,
  unreadCount,
  onOpenTranslate,
  onLogout,
  children,
}: DashboardLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawer, setMobileDrawer] = useState(false);

  const navItems: Array<{ id: DashboardRoute; label: string; icon: typeof LayoutDashboard; badge?: number }> = [
    { id: 'overview', label: dict.dash.dashboard, icon: LayoutDashboard },
    { id: 'report-lost', label: dict.dash.reportLost, icon: FilePlus2 },
    { id: 'report-found', label: dict.dash.reportFound, icon: FileText },
    { id: 'reports', label: dict.dash.myReports, icon: FileText },
    { id: 'matches', label: dict.dash.matches, icon: FileSearch },
    { id: 'claims', label: dict.dash.claims, icon: ShieldCheck },
    { id: 'notifications', label: dict.dash.notifications, icon: Bell, badge: unreadCount },
    { id: 'track', label: dict.dash.track, icon: Route },
    { id: 'profile', label: dict.dash.profile, icon: User },
    { id: 'settings', label: dict.dash.settings, icon: Settings },
  ];

  const handleSelect = (id: DashboardRoute) => {
    onNavigate(id);
    setMobileDrawer(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#24265B] text-white">
      <div className="flex h-16 items-center justify-between px-4 border-b border-white/10">
        <button
          type="button"
          onClick={onBackHome}
          className="text-base font-bold tracking-tight whitespace-nowrap"
        >
          FindBack <span className="text-[#F08075]">SL</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileDrawer(false)}
          className="rounded-lg p-1 text-white/70 hover:text-white lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Dashboard navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? 'bg-[#F08075] text-white'
                  : 'text-[#D6D8F0] hover:bg-[#41468B]/60 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span
                  className={`ml-2 font-mono text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded ${
                    active ? 'bg-white/25 text-white' : 'bg-[#F08075] text-white'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3 space-y-1">
        <button
          type="button"
          onClick={onBackHome}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-[#D6D8F0] hover:bg-[#41468B]/60 hover:text-white"
        >
          <Home className="h-4 w-4 shrink-0" />
          <span className="truncate">{dict.nav.home}</span>
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-[#FFD2CD] hover:bg-[#D9535D]/25 hover:text-white"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span className="truncate">{dict.dash.logout}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F3FA] text-[#171A35] dark:bg-[#0F1124] dark:text-[#F2F3FC]">
      {/* Desktop Deep Indigo Sidebar */}
      {sidebarOpen && (
        <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Drawer */}
      {mobileDrawer && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-[#171A35]/60" onClick={() => setMobileDrawer(false)} />
          <aside className="relative z-50 w-64 max-w-[80vw] h-full">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Dashboard Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[#E6E4F0] bg-white px-4 sm:px-6 dark:border-[#2D3260] dark:bg-[#171A35]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 1024) setMobileDrawer(true);
                else setSidebarOpen((v) => !v);
              }}
              className="rounded-lg border border-[#E6E4F0] p-2 text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:text-white"
              aria-label="Toggle sidebar"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="truncate text-sm font-semibold text-[#171A35] dark:text-white">
              {navItems.find((n) => n.id === route)?.label || dict.dash.dashboard}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-2 py-1.5 dark:border-[#2D3260] dark:bg-[#0F1124]">
              <Globe className="h-3.5 w-3.5 text-[#41468B] dark:text-[#F08075]" />
              <select
                aria-label="Website language"
                value={lang}
                onChange={(e) => onChangeLang(e.target.value as WebsiteLang)}
                className="bg-transparent text-xs font-medium text-[#171A35] focus:outline-none dark:text-white"
              >
                <option value="en">EN</option>
                <option value="ta">தமிழ்</option>
                <option value="si">සිංහල</option>
              </select>
            </div>

            <button
              type="button"
              onClick={onOpenTranslate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E4F0] px-2.5 py-1.5 text-xs font-medium text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:text-[#EEF0FA]"
              title={dict.nav.quickTranslate}
            >
              <Languages className="h-3.5 w-3.5 text-[#F08075]" />
              <span className="hidden md:inline whitespace-nowrap">{dict.nav.quickTranslate}</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="rounded-lg border border-[#E6E4F0] p-2 text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:text-white"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="relative rounded-lg border border-[#E6E4F0] p-2 text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:text-white"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F08075] px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="hidden sm:flex items-center gap-2 rounded-lg border border-[#E6E4F0] px-2.5 py-1.5 text-xs font-medium text-[#171A35] hover:border-[#F08075] dark:border-[#2D3260] dark:text-white"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#24265B] text-[11px] font-bold text-white dark:bg-[#F08075]">
                {user.fullName.charAt(0).toUpperCase()}
              </span>
              <span className="max-w-[120px] truncate">{user.fullName.split(' ')[0]}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
