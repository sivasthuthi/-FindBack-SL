import { useState, type ReactNode } from 'react';
import { Globe, Languages, Menu, Moon, Sun, X, Eye } from 'lucide-react';
import type { TranslationDict } from '../i18n/en';
import type { ThemeMode, WebsiteLang } from '../types';

export type PublicRoute =
  | 'home'
  | 'how-it-works'
  | 'report-lost-guest'
  | 'report-found-guest'
  | 'guest-track'
  | 'search'
  | 'about'
  | 'safety'
  | 'faq'
  | 'contact'
  | 'login'
  | 'register';

interface PublicLayoutProps {
  route: PublicRoute;
  onNavigate: (r: PublicRoute) => void;
  dict: TranslationDict;
  lang: WebsiteLang;
  onChangeLang: (lang: WebsiteLang) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  simpleMode: boolean;
  onToggleSimpleMode: () => void;
  onOpenTranslate: () => void;
  isLoggedIn: boolean;
  onGoDashboard: () => void;
  children: ReactNode;
}

export function PublicLayout({
  route,
  onNavigate,
  dict,
  lang,
  onChangeLang,
  theme,
  onToggleTheme,
  simpleMode,
  onToggleSimpleMode,
  onOpenTranslate,
  isLoggedIn,
  onGoDashboard,
  children,
}: PublicLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const primaryLinks: Array<{ id: PublicRoute; label: string }> = [
    { id: 'home', label: dict.nav.home },
    { id: 'report-found-guest', label: dict.nav.reportFound },
    { id: 'search', label: dict.nav.search },
    { id: 'how-it-works', label: dict.nav.howItWorks },
    { id: 'contact', label: dict.nav.contact },
  ];

  const handleNav = (id: PublicRoute) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F3FA] text-[#171A35] dark:bg-[#0F1124] dark:text-[#F2F3FC]">
      {/* Primary clean 3-zone header */}
      <header className="sticky top-0 z-30 border-b border-[#E6E4F0] bg-white/95 backdrop-blur-sm dark:border-[#2D3260] dark:bg-[#171A35]/95">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Single text wordmark */}
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="text-lg font-bold tracking-tight text-[#24265B] whitespace-nowrap shrink-0 dark:text-white"
          >
            FindBack <span className="text-[#F08075]">SL</span>
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium" aria-label="Primary navigation">
            {primaryLinks.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`whitespace-nowrap shrink-0 transition-colors border-b-2 py-1 ${
                  route === item.id
                    ? 'border-[#F08075] text-[#24265B] font-semibold dark:text-white'
                    : 'border-transparent text-[#5C5E78] hover:text-[#24265B] dark:text-[#A6A9C7] dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            {isLoggedIn ? (
              <button
                type="button"
                onClick={onGoDashboard}
                className="rounded-lg bg-[#24265B] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#41468B] dark:bg-[#F08075] dark:hover:bg-[#E56B60]"
              >
                {dict.dash.dashboard}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNav(route === 'login' ? 'register' : 'login')}
                className="rounded-lg bg-[#F08075] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#E56B60]"
              >
                {route === 'login' ? dict.nav.register : dict.nav.login}
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="rounded-lg border border-[#E6E4F0] p-2 text-[#24265B] lg:hidden dark:border-[#2D3260] dark:text-[#F2F3FC]"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {mobileOpen && (
          <div className="border-t border-[#E6E4F0] bg-white px-4 py-3 lg:hidden dark:border-[#2D3260] dark:bg-[#171A35]">
            <div className="flex flex-col gap-1">
              {[
                ...primaryLinks,
                { id: 'report-lost-guest' as PublicRoute, label: dict.dash.reportLost },
                { id: 'guest-track' as PublicRoute, label: dict.nav.trackGuest },
                { id: 'safety' as PublicRoute, label: dict.nav.safety },
                { id: 'about' as PublicRoute, label: dict.nav.about },
                { id: 'faq' as PublicRoute, label: dict.nav.faq },
                ...(!isLoggedIn
                  ? [
                      { id: 'login' as PublicRoute, label: dict.nav.login },
                      { id: 'register' as PublicRoute, label: dict.nav.register },
                    ]
                  : []),
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                    route === item.id
                      ? 'bg-[#F4F3FA] text-[#24265B] dark:bg-[#21254A] dark:text-white'
                      : 'text-[#5C5E78] dark:text-[#A6A9C7]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* Quiet secondary accessibility & multilingual toolbar (below sticky header, non-sticky) */}
      <div className="border-b border-[#E6E4F0] bg-[#FFFFFF] dark:border-[#2D3260] dark:bg-[#141730]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 text-xs sm:px-6">
          <div className="flex flex-wrap items-center gap-3 text-[#5C5E78] dark:text-[#A6A9C7]">
            <button
              type="button"
              onClick={() => handleNav('report-lost-guest')}
              className="hover:text-[#24265B] dark:hover:text-white whitespace-nowrap font-medium text-[#24265B] dark:text-[#F08075]"
            >
              {dict.dash.reportLost}
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => handleNav('guest-track')}
              className="hover:text-[#24265B] dark:hover:text-white whitespace-nowrap font-medium text-[#24265B] dark:text-[#F08075]"
            >
              {dict.nav.trackGuest}
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => handleNav('safety')}
              className="hover:text-[#24265B] dark:hover:text-white whitespace-nowrap"
            >
              {dict.nav.safety}
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => handleNav('about')}
              className="hover:text-[#24265B] dark:hover:text-white whitespace-nowrap"
            >
              {dict.nav.about}
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => handleNav('faq')}
              className="hover:text-[#24265B] dark:hover:text-white whitespace-nowrap"
            >
              {dict.nav.faq}
            </button>
            {!isLoggedIn && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => handleNav('register')}
                  className="hover:text-[#24265B] dark:hover:text-white whitespace-nowrap"
                >
                  {dict.nav.register}
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-2 py-1 dark:border-[#2D3260] dark:bg-[#0F1124]">
              <Globe className="h-3.5 w-3.5 text-[#41468B] dark:text-[#F08075]" />
              <select
                aria-label="Website interface language"
                value={lang}
                onChange={(e) => onChangeLang(e.target.value as WebsiteLang)}
                className="bg-transparent text-xs font-medium text-[#171A35] focus:outline-none dark:text-[#F2F3FC]"
              >
                <option value="en">English</option>
                <option value="ta">தமிழ் (Tamil)</option>
                <option value="si">සිංහල (Sinhala)</option>
              </select>
            </div>

            <button
              type="button"
              onClick={onOpenTranslate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E4F0] px-2.5 py-1 text-xs font-medium text-[#24265B] transition-colors hover:border-[#F08075] dark:border-[#2D3260] dark:text-[#EEF0FA]"
            >
              <Languages className="h-3.5 w-3.5 text-[#F08075]" />
              <span className="whitespace-nowrap">{dict.nav.quickTranslate}</span>
            </button>

            <button
              type="button"
              onClick={onToggleSimpleMode}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                simpleMode
                  ? 'border-[#24265B] bg-[#24265B] text-white dark:border-[#F08075] dark:bg-[#F08075]'
                  : 'border-[#E6E4F0] text-[#5C5E78] hover:text-[#24265B] dark:border-[#2D3260] dark:text-[#A6A9C7]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span className="whitespace-nowrap">{dict.common.simpleMode}</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E6E4F0] p-1.5 text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:text-[#EEF0FA]"
              aria-label={theme === 'dark' ? dict.common.lightMode : dict.common.darkMode}
              title={theme === 'dark' ? dict.common.lightMode : dict.common.darkMode}
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Quiet Footer — NO Admin links anywhere */}
      <footer className="mt-16 border-t border-[#E6E4F0] bg-white dark:border-[#2D3260] dark:bg-[#171A35]">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="grid gap-8 md:grid-cols-4">
            <div className="md:col-span-2">
              <div className="text-base font-bold text-[#24265B] dark:text-white">
                FindBack <span className="text-[#F08075]">SL</span>
              </div>
              <p className="mt-2 max-w-md text-xs leading-relaxed text-[#5C5E78] dark:text-[#A6A9C7]">
                {dict.academicNotice}
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-[#171A35] dark:text-white">Platform</h3>
              <ul className="mt-3 space-y-2 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                <li>
                  <button type="button" onClick={() => handleNav('home')} className="hover:text-[#F08075]">
                    {dict.nav.home}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('how-it-works')} className="hover:text-[#F08075]">
                    {dict.nav.howItWorks}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('search')} className="hover:text-[#F08075]">
                    {dict.nav.search}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('about')} className="hover:text-[#F08075]">
                    {dict.nav.about}
                  </button>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-[#171A35] dark:text-white">Support & Policy</h3>
              <ul className="mt-3 space-y-2 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                <li>
                  <button type="button" onClick={() => handleNav('safety')} className="hover:text-[#F08075]">
                    {dict.nav.safety}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('faq')} className="hover:text-[#F08075]">
                    {dict.nav.faq}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('contact')} className="hover:text-[#F08075]">
                    {dict.nav.contact}
                  </button>
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-8 border-t border-[#E6E4F0] pt-5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#74758C] dark:border-[#2D3260] dark:text-[#A6A9C7]">
            <span>© {new Date().getFullYear()} FindBack SL · Individual Undergraduate Software Engineering Prototype</span>
            <span>English · தமிழ் · සිංහල</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
