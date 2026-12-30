import { useState, useEffect, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileSearch,
  Lock,
  MapPin,
  MessageSquare,
  ScanText,
  Search,
  ShieldCheck,
  AlertTriangle,
  HelpCircle,
  Loader2,
  ChevronDown,
  ChevronUp,
  Copy,
  Upload,
} from 'lucide-react';
import { type ChangeEvent } from 'react';
import type { TranslationDict } from '../i18n/en';
import type { PublicRoute } from '../components/PublicLayout';
import { SRI_LANKA_DISTRICTS, type AuthUser, type WebsiteLang } from '../types';
import { formatFirebaseAuthError, signInWithGoogle } from '../lib/firebase.ts';

interface PublicPagesProps {
  route: PublicRoute;
  onNavigate: (r: PublicRoute) => void;
  dict: TranslationDict;
  lang: WebsiteLang;
  simpleMode: boolean;
  onAuthSuccess: (token: string, user: AuthUser) => void;
  onOpenAdminLogin: () => void;
}

export function PublicPages({
  route,
  onNavigate,
  dict,
  lang,
  simpleMode,
  onAuthSuccess,
  onOpenAdminLogin,
}: PublicPagesProps) {
  switch (route) {
    case 'home':
      return <HomePage onNavigate={onNavigate} dict={dict} simpleMode={simpleMode} />;
    case 'how-it-works':
      return <HowItWorksPage dict={dict} simpleMode={simpleMode} onNavigate={onNavigate} />;
    case 'search':
      return <GuestSearchPage dict={dict} onNavigate={onNavigate} />;
    case 'about':
      return <AboutPage dict={dict} onNavigate={onNavigate} onOpenAdminLogin={onOpenAdminLogin} />;
    case 'safety':
      return <SafetyPage dict={dict} />;
    case 'faq':
      return <FaqPage dict={dict} />;
    case 'contact':
      return <ContactSupportPage dict={dict} />;
    case 'login':
      return (
        <LoginPage
          dict={dict}
          onNavigate={onNavigate}
          onAuthSuccess={onAuthSuccess}
          onOpenAdminLogin={onOpenAdminLogin}
        />
      );
    case 'register':
      return <RegisterPage dict={dict} lang={lang} onNavigate={onNavigate} onAuthSuccess={onAuthSuccess} />;
    default:
      return null;
  }
}

function HomePage({
  onNavigate,
  dict,
  simpleMode,
}: {
  onNavigate: (r: PublicRoute) => void;
  dict: TranslationDict;
  simpleMode: boolean;
}) {
  const [stats, setStats] = useState<{
    verifiedDemoLocations: number;
    supportedInterfaceLanguages: number;
    activeReportsSummary: number;
  } | null>(null);

  useEffect(() => {
    fetch('/api/public/stats')
      .then((r) => r.json())
      .then((d) => setStats(d))
      .catch(() => null);
  }, []);

  return (
    <div>
      {/* Hero Split */}
      <section className="bg-[#24265B] text-white">
        <div className="mx-auto grid max-w-6xl items-stretch gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
          <div className="flex flex-col justify-center lg:col-span-7">
            <p className="text-xs font-medium tracking-wide text-[#F08075]">
              {dict.hero.kicker}
            </p>
            <h1 className="mt-4 text-balance text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem]">
              {simpleMode
                ? 'Lost your ID card? Found someone else’s card? Return it safely here.'
                : dict.hero.title}
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-[#D8DAF0]">
              {simpleMode
                ? 'We keep private card numbers hidden. If a Lost report and Found report match, both people get a message to meet at an approved handover desk.'
                : dict.hero.subtitle}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('report-found-guest')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#F08075] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#E56B60]"
              >
                <span>{dict.nav.reportFound}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('report-lost-guest')}
                className="inline-flex items-center gap-2 rounded-lg border border-white/25 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                <span>{dict.dash.reportLost}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('search')}
                className="inline-flex items-center gap-2 rounded-lg border border-white/25 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                <Search className="h-4 w-4" />
                <span>{dict.hero.secondaryCta}</span>
              </button>
            </div>
            <p className="mt-4 text-xs text-[#C1C4E2]">
              No login needed to report Lost/Found NICs or check a potential match.{' '}
              <button
                type="button"
                onClick={() => onNavigate('guest-track')}
                className="font-semibold text-white underline underline-offset-2 hover:text-[#F08075]"
              >
                {dict.nav.trackGuest}
              </button>
              {' · '}
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="underline underline-offset-2 hover:text-white"
              >
                {dict.nav.register}
              </button>
            </p>
          </div>

          {/* Technology-focused architectural workflow preview card (no stock photos) */}
          <div className="lg:col-span-5">
            <div className="flex h-full flex-col justify-between rounded-xl border border-white/15 bg-[#1B1D4A] p-6">
              <div>
                <h2 className="text-sm font-semibold text-white">Privacy-First Recovery Flow</h2>
                <p className="mt-1 text-xs text-[#B7BADD]">
                  Four safeguarded layers from report to verified handover
                </p>

                <div className="mt-6 space-y-4">
                  {[
                    {
                      num: '01',
                      icon: ScanText,
                      title: 'Private OCR Extraction',
                      desc: 'Front & back uploads remain locked outside public URLs.',
                    },
                    {
                      num: '02',
                      icon: FileSearch,
                      title: 'Confidence-Tiered Matching',
                      desc: 'Compares NIC, name, DOB, and district without exposing data.',
                    },
                    {
                      num: '03',
                      icon: AlertTriangle,
                      title: 'Two-Stage Urgency',
                      desc: 'Priority alerts trigger only after a potential match exists.',
                    },
                    {
                      num: '04',
                      icon: MapPin,
                      title: 'Controlled Handover Desks',
                      desc: 'Flexible scheduling at approved database-confirmed points.',
                    },
                  ].map((step) => (
                    <div
                      key={step.num}
                      className="flex items-start gap-3.5 border-b border-white/10 pb-3.5 last:border-b-0 last:pb-0"
                    >
                      <span className="font-mono text-xs font-semibold text-[#F08075] tabular-nums pt-0.5">
                        {step.num}
                      </span>
                      <div className="flex-1">
                        <div className="text-sm font-semibold text-white">{step.title}</div>
                        <div className="mt-0.5 text-xs text-[#B7BADD]">{step.desc}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-6 border-t border-white/10 pt-4 text-xs text-[#B7BADD]">
                Academic prototype · No official government integration claimed
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Full-width KPI summary strip below hero */}
      <section className="border-b border-[#E6E4F0] bg-white dark:border-[#2D3260] dark:bg-[#171A35]">
        <div className="mx-auto grid max-w-6xl grid-cols-2 divide-y divide-[#E6E4F0] sm:grid-cols-4 sm:divide-x sm:divide-y-0 dark:divide-[#2D3260]">
          {[
            { label: 'Districts Covered', value: '25' },
            { label: 'Interface Languages', value: String(stats?.supportedInterfaceLanguages ?? 3) },
            { label: 'Demo Handover Desks', value: String(stats?.verifiedDemoLocations ?? 7) },
            { label: 'Public NIC Listings', value: '0' },
          ].map((item) => (
            <div key={item.label} className="px-6 py-6 text-center sm:text-left">
              <div className="font-mono text-2xl font-bold text-[#24265B] tabular-nums dark:text-white">
                {item.value}
              </div>
              <div className="mt-1 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">{item.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Capabilities Asymmetric Grid */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="text-balance text-2xl font-bold text-[#171A35] sm:text-3xl dark:text-white">
            Built for security, accessibility, and multilingual Sri Lanka
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#5C5E78] dark:text-[#A6A9C7]">
            Every workflow prioritizes privacy over convenience so identity cards never leak publicly.
          </p>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 md:col-span-2 dark:border-[#2D3260] dark:bg-[#171A35]">
            <Lock className="h-5 w-5 text-[#F08075]" />
            <h3 className="mt-4 text-lg font-semibold text-[#171A35] dark:text-white">
              Zero Public Exposure of Personal Identity Data
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#5C5E78] dark:text-[#A6A9C7]">
              Guest searches return strictly whether a potential match exists — never names, NIC numbers, dates of birth, card images, or contact details. Uploaded front and back NIC images are stored outside public hosting and served only through authenticated, role-verified endpoints.
            </p>
          </div>

          <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]">
            <MessageSquare className="h-5 w-5 text-[#41468B] dark:text-[#F08075]" />
            <h3 className="mt-4 text-lg font-semibold text-[#171A35] dark:text-white">
              Controlled Translated Messaging
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#5C5E78] dark:text-[#A6A9C7]">
              No public chat. Finders and Owners exchange structured handover messages automatically translated across languages while protecting phone numbers, emails, and NIC numbers.
            </p>
          </div>

          <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]">
            <ShieldCheck className="h-5 w-5 text-[#2E936A]" />
            <h3 className="mt-4 text-lg font-semibold text-[#171A35] dark:text-white">
              Human Verification First
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#5C5E78] dark:text-[#A6A9C7]">
              OCR similarity and urgency tags never auto-approve claims. Every completion requires authorized receipt confirmation followed by simulated identity verification.
            </p>
          </div>

          <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 md:col-span-2 dark:border-[#2D3260] dark:bg-[#171A35]">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-lg font-semibold text-[#171A35] dark:text-white">
                  Ready to check whether your NIC may have been found?
                </h3>
                <p className="mt-1 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">
                  Run a privacy-safe guest lookup without creating an account first.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('search')}
                className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#24265B] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#41468B] dark:bg-[#F08075] dark:hover:bg-[#E56B60]"
              >
                <span>{dict.nav.search}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function GuestSearchPage({
  dict,
  onNavigate,
}: {
  dict: TranslationDict;
  onNavigate: (r: PublicRoute) => void;
}) {
  const [nicNumber, setNicNumber] = useState('');
  const [fullName, setFullName] = useState('');
  const [district, setDistrict] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{
    exists: boolean;
    safeResult: string;
    note: string;
    districtChecked: string;
    protectedPreview?: {
      districtLabel: string;
      periodLabel: string;
      watermarkText: string;
      screenshotNote: string;
    } | null;
  } | null>(null);

  // Recovery Claim submission state
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimName, setClaimName] = useState('');
  const [claimEmail, setClaimEmail] = useState('');
  const [claimPhone, setClaimPhone] = useState('');
  const [claimLostRef, setClaimLostRef] = useState('');
  const [claimSupporting, setClaimSupporting] = useState('');
  const [claimExtra, setClaimExtra] = useState('');
  const [claimFileData, setClaimFileData] = useState('');
  const [claimFileName, setClaimFileName] = useState('');
  const [claimConfirmed, setClaimConfirmed] = useState(false);
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimError, setClaimError] = useState('');
  const [claimOutcome, setClaimOutcome] = useState<{
    referenceNumber: string;
    status: string;
    createdAt: string;
    notice: string;
  } | null>(null);
  const [copiedClaimId, setCopiedClaimId] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setClaimOpen(false);
    setClaimOutcome(null);
    setLoading(true);
    try {
      const resp = await fetch('/api/public/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nicNumber, fullName, district }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Unable to complete search.');
        return;
      }
      setResult(data);
    } catch {
      setError('Network error while checking reports. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleEvidenceFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setClaimError('');
    if (!file) return;
    if (!['image/jpeg', 'image/jpg', 'image/png'].includes(file.type)) {
      setClaimError('Only JPG, JPEG, or PNG evidence images are accepted.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setClaimError('Evidence image must be 5 MB or smaller.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setClaimFileData(typeof reader.result === 'string' ? reader.result : '');
      setClaimFileName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const handleClaimSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setClaimError('');
    setClaimBusy(true);
    try {
      const resp = await fetch('/api/public/claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          claimantName: claimName,
          contactEmail: claimEmail,
          contactPhone: claimPhone,
          district: result?.protectedPreview?.districtLabel || district,
          relatedLostRef: claimLostRef,
          supportingInfo: claimSupporting,
          additionalEvidence: claimExtra,
          evidenceImageData: claimFileData,
          accuracyConfirmed: claimConfirmed,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setClaimError(data.error || 'Could not submit recovery claim.');
        return;
      }
      setClaimOutcome(data);
      setClaimOpen(false);
      setClaimSupporting('');
      setClaimExtra('');
      setClaimFileData('');
      setClaimFileName('');
      setClaimConfirmed(false);
    } catch {
      setClaimError('Network error while submitting recovery claim.');
    } finally {
      setClaimBusy(false);
    }
  };

  return (
    <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-bold text-[#171A35] sm:text-3xl dark:text-white">
        {dict.guestSearch.title}
      </h1>
      <p className="mt-2 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">
        {dict.guestSearch.subtitle}
      </p>

      <div className="mt-8 rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#171A35] dark:text-[#F2F3FC]">
              NIC Number
            </label>
            <input
              type="text"
              value={nicNumber}
              onChange={(e) => setNicNumber(e.target.value)}
              placeholder={dict.guestSearch.nicPlaceholder}
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3.5 py-2.5 font-mono text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#F2F3FC]"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#171A35] dark:text-[#F2F3FC]">
                Full Name (alternative or extra filter)
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={dict.guestSearch.namePlaceholder}
                className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3.5 py-2.5 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#F2F3FC]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#171A35] dark:text-[#F2F3FC]">
                {dict.common.district} ({dict.common.optional})
              </label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3.5 py-2.5 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#F2F3FC]"
              >
                <option value="">{dict.common.allDistricts}</option>
                {SRI_LANKA_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-[#D9535D]/40 bg-[#D9535D]/10 px-4 py-3 text-sm text-[#171A35] dark:text-[#F2F3FC]">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-xs text-[#74758C] dark:text-[#A6A9C7]">
              Demo test hint: try fictional NIC <span className="font-mono font-medium">199654321098</span> in Colombo.
            </p>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg bg-[#F08075] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#E56B60] disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              <span>{dict.guestSearch.button}</span>
            </button>
          </div>
        </form>

        {result && (
          <div
            className={`mt-6 rounded-xl border p-5 space-y-4 ${
              result.exists
                ? 'border-[#2E936A]/40 bg-[#2E936A]/10'
                : 'border-[#E6E4F0] bg-[#F4F3FA] dark:border-[#2D3260] dark:bg-[#0F1124]'
            }`}
          >
            <div className="flex items-start gap-3">
              {result.exists ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#2E936A]" />
              ) : (
                <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#5C5E78] dark:text-[#A6A9C7]" />
              )}
              <div className="flex-1">
                <h3 className="text-base font-semibold text-[#171A35] dark:text-white">
                  {result.exists ? dict.guestSearch.resultExists : dict.guestSearch.resultNone}
                </h3>
                <p className="mt-1 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">{result.note}</p>
                <p className="mt-2 text-xs text-[#74758C] dark:text-[#A6A9C7]">
                  Scope checked: {result.districtChecked} · Zero personal details displayed publicly.
                </p>

                {result.exists && result.protectedPreview && (
                  <div className="mt-4 overflow-hidden rounded-xl border border-[#E6E4F0] bg-[#24265B] p-5 text-white relative">
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <span className="-rotate-12 select-none text-xs font-bold tracking-widest text-white/25 sm:text-sm">
                        {result.protectedPreview.watermarkText}
                      </span>
                    </div>
                    <div className="relative z-10 grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <div className="text-[11px] uppercase tracking-wider text-[#F08075]">Protected Preview Card</div>
                        <div className="h-3 w-40 rounded bg-white/15" />
                        <div className="h-3 w-28 rounded bg-white/10" />
                        <div className="pt-1 text-xs text-[#D8DAF0]">
                          District: <strong>{result.protectedPreview.districtLabel}</strong> · Reported: {result.protectedPreview.periodLabel}
                        </div>
                      </div>
                      <div className="flex items-center justify-start sm:justify-end text-[11px] text-[#C1C4E2]">
                        Original NIC front/back images are restricted to authorized review only.
                      </div>
                    </div>
                    <p className="relative z-10 mt-3 border-t border-white/10 pt-2 text-[11px] text-[#C1C4E2]">
                      {result.protectedPreview.screenshotNote}
                    </p>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  {result.exists && !claimOutcome && (
                    <button
                      type="button"
                      onClick={() => setClaimOpen((v) => !v)}
                      className="rounded-lg bg-[#F08075] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E56B60]"
                    >
                      This is My NIC – Claim Recovery
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigate('guest-track')}
                    className="rounded-lg border border-[#E6E4F0] bg-white px-4 py-2 text-xs font-semibold text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#171A35] dark:text-white"
                  >
                    Track Claim ID
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('register')}
                    className="rounded-lg bg-[#24265B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#41468B]"
                  >
                    {dict.guestSearch.registerToClaim}
                  </button>
                </div>
              </div>
            </div>

            {claimOpen && (
              <form
                onSubmit={handleClaimSubmit}
                className="space-y-4 rounded-xl border border-[#E6E4F0] bg-white p-5 dark:border-[#2D3260] dark:bg-[#171A35]"
              >
                <div>
                  <h4 className="text-sm font-bold text-[#171A35] dark:text-white">
                    Submit Recovery Claim
                  </h4>
                  <p className="mt-0.5 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                    Initial status will be set to <strong>Pending</strong>. Submitting a claim does not automatically confirm ownership.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    placeholder="Full Name *"
                    value={claimName}
                    onChange={(e) => setClaimName(e.target.value)}
                    className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                  />
                  <input
                    type="email"
                    required
                    placeholder="Contact Email *"
                    value={claimEmail}
                    onChange={(e) => setClaimEmail(e.target.value)}
                    className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                  />
                  <input
                    type="text"
                    placeholder="Contact Phone (optional)"
                    value={claimPhone}
                    onChange={(e) => setClaimPhone(e.target.value)}
                    className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                  />
                  <input
                    type="text"
                    placeholder="Your Lost Report Ref (optional)"
                    value={claimLostRef}
                    onChange={(e) => setClaimLostRef(e.target.value)}
                    className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 font-mono text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                  />
                </div>

                <textarea
                  rows={3}
                  required
                  placeholder="Supporting evidence / details showing why this NIC belongs to you (min. 10 characters) *"
                  value={claimSupporting}
                  onChange={(e) => setClaimSupporting(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                />

                <input
                  type="text"
                  placeholder="Additional evidence notes (optional)"
                  value={claimExtra}
                  onChange={(e) => setClaimExtra(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                />

                <div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs font-medium text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{claimFileName || 'Upload supporting document image (optional, JPG/PNG ≤ 5 MB)'}</span>
                    <input type="file" accept="image/jpeg,image/png" className="hidden" onChange={handleEvidenceFile} />
                  </label>
                </div>

                <label className="flex items-start gap-2 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                  <input
                    type="checkbox"
                    checked={claimConfirmed}
                    onChange={(e) => setClaimConfirmed(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I confirm the information provided is accurate. I understand this is an academic prototype simulation and submission does not confirm ownership.
                  </span>
                </label>

                {claimError && (
                  <div className="rounded-lg border border-[#D9535D]/40 bg-[#D9535D]/10 px-3 py-2 text-xs text-[#171A35] dark:text-white">
                    {claimError}
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setClaimOpen(false)}
                    className="rounded-lg border border-[#E6E4F0] px-4 py-2 text-xs font-medium dark:border-[#2D3260]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={claimBusy}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#F08075] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E56B60] disabled:opacity-50"
                  >
                    {claimBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Submit Recovery Claim
                  </button>
                </div>
              </form>
            )}

            {claimOutcome && (
              <div className="rounded-xl border border-[#2E936A]/40 bg-white p-5 space-y-2 dark:bg-[#171A35]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#171A35] dark:text-white">
                    Recovery Claim Submitted ({claimOutcome.status})
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(claimOutcome.referenceNumber).catch(() => null);
                      setCopiedClaimId(true);
                      setTimeout(() => setCopiedClaimId(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-[#E6E4F0] px-2.5 py-1 text-xs font-medium dark:border-[#2D3260]"
                  >
                    <Copy className="h-3 w-3" /> {copiedClaimId ? 'Copied' : 'Copy Claim ID'}
                  </button>
                </div>
                <div className="font-mono text-lg font-bold text-[#24265B] dark:text-[#F08075]">
                  {claimOutcome.referenceNumber}
                </div>
                <p className="text-xs text-[#5C5E78] dark:text-[#A6A9C7]">{claimOutcome.notice}</p>
                <button
                  type="button"
                  onClick={() => onNavigate('guest-track')}
                  className="mt-2 rounded-lg bg-[#24265B] px-4 py-2 text-xs font-semibold text-white"
                >
                  Open Recovery Tracking
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function HowItWorksPage({
  dict,
  simpleMode,
  onNavigate,
}: {
  dict: TranslationDict;
  simpleMode: boolean;
  onNavigate: (r: PublicRoute) => void;
}) {
  const steps = [
    ['01', 'Owner submits a Lost NIC report', 'Photocopy upload is optional. Select Normal or Urgent (Stage 1 preference).'],
    ['02', 'Finder submits a Found NIC report', 'No registration required. Front and back images accept photos, photocopies, or scans.'],
    ['03', 'OCR extracts readable fields', 'English, Sinhala, and Tamil fields are read safely; unreadable images go to manual review.'],
    ['04', 'Automated potential matching', 'Confidence is labeled High, Medium, or Low from actual field matches.'],
    ['05', 'Two-Stage Urgency triggers', 'If marked Urgent, priority alerts activate only now after a match exists.'],
    ['06', 'Notifications delivered', 'Both Owner and Finder see in-app updates without exposing private contact details.'],
    ['07', 'Owner submits a recovery claim', 'Linked to the Lost Report and Match references with accuracy confirmation.'],
    ['08', 'Finder responds flexibly', 'Choose personal handover, authorized alternative, need more time, or wrong match.'],
    ['09', 'Coordinate an approved location', 'Pick a formally confirmed handover desk with flexible date/time scheduling.'],
    ['10', 'Authorized recipient receives card', 'Selecting a location never marks handover complete until receipt is confirmed.'],
    ['11', 'Identity verification (simulated)', 'Prototype simulates authorized human verification before releasing the card.'],
    ['12', 'Recovery completed & audited', 'Reports update status and preserve audit logs without keeping unnecessary public data.'],
  ];

  return (
    <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-bold text-[#171A35] sm:text-3xl dark:text-white">
        {dict.howItWorksTitle}
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-[#5C5E78] dark:text-[#A6A9C7]">
        {simpleMode
          ? 'These 12 simple steps show how a lost card gets back to its real owner safely.'
          : 'Every transition is tracked and audited. No single party can falsely mark a recovery as completed.'}
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map(([num, title, desc]) => (
          <div key={num} className="rounded-xl border border-[#E6E4F0] bg-white p-5 dark:border-[#2D3260] dark:bg-[#171A35]">
            <span className="font-mono text-xs font-semibold text-[#F08075] tabular-nums">{num}</span>
            <h3 className="mt-2 text-sm font-semibold text-[#171A35] dark:text-white">{title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#5C5E78] dark:text-[#A6A9C7]">{desc}</p>
          </div>
        ))}
      </div>

      <div className="mt-10 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => onNavigate('report-found-guest')}
          className="rounded-lg bg-[#F08075] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E56B60]"
        >
          {dict.nav.reportFound}
        </button>
        <button
          type="button"
          onClick={() => onNavigate('register')}
          className="rounded-lg bg-[#24265B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#41468B]"
        >
          {dict.hero.primaryCta}
        </button>
        <button
          type="button"
          onClick={() => onNavigate('search')}
          className="rounded-lg border border-[#E6E4F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#24265B] dark:border-[#2D3260] dark:bg-[#171A35] dark:text-white"
        >
          {dict.nav.search}
        </button>
      </div>
    </section>
  );
}

function AboutPage({
  dict,
  onNavigate,
  onOpenAdminLogin,
}: {
  dict: TranslationDict;
  onNavigate: (r: PublicRoute) => void;
  onOpenAdminLogin: () => void;
}) {
  return (
    <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-bold text-[#171A35] sm:text-3xl dark:text-white">{dict.aboutTitle}</h1>
      <div className="mt-6 space-y-6 rounded-xl border border-[#E6E4F0] bg-white p-6 sm:p-8 dark:border-[#2D3260] dark:bg-[#171A35]">
        <p className="text-sm leading-relaxed text-[#5C5E78] dark:text-[#A6A9C7]">
          FindBack SL is an individual undergraduate Software Engineering academic prototype demonstrating how a secure, multilingual Lost and Found National Identity Card (NIC) recovery workflow can operate responsibly in Sri Lanka.
        </p>
        <div className="border-t border-[#E6E4F0] pt-5 dark:border-[#2D3260]">
          <h2 className="text-base font-semibold text-[#171A35] dark:text-white">Important Academic Disclosure</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#5C5E78] dark:text-[#A6A9C7]">
            {dict.academicNotice} All sample records, handover desk entries, and verification outcomes shown in this prototype use fictional demonstration data.
          </p>
        </div>
        <div className="border-t border-[#E6E4F0] pt-5 dark:border-[#2D3260]">
          <h2 className="text-base font-semibold text-[#171A35] dark:text-white">About Administrative Review</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#5C5E78] dark:text-[#A6A9C7]">
            Administrative actions — including recovery claim review (Pending, Under Review, Additional Information Required, Approved, Rejected), OCR manual fallback, report removal, verified handover desk updates, and audit logs — are restricted to a separate passcode-protected Admin Console. Public registration never creates admin accounts, and all admin decisions represent simulated application-level review rather than official government verification.
          </p>
          <button
            type="button"
            onClick={onOpenAdminLogin}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3.5 py-2 text-xs font-semibold text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#F08075]" />
            Open Protected Admin Login
          </button>
        </div>
        <div className="border-t border-[#E6E4F0] pt-5 dark:border-[#2D3260]">
          <h2 className="text-base font-semibold text-[#171A35] dark:text-white">Key Engineering Capabilities</h2>
          <ul className="mt-3 grid gap-2 text-sm text-[#5C5E78] sm:grid-cols-2 dark:text-[#A6A9C7]">
            <li>· Trilingual interface (English, Tamil, Sinhala)</li>
            <li>· Multilingual Web Speech voice input</li>
            <li>· Server-side OCR extraction & fallback review</li>
            <li>· Quick Translation preserving identity tokens</li>
            <li>· Two-Stage Urgency coordination</li>
            <li>· Role-based access control & private uploads</li>
          </ul>
        </div>
        <div>
          <button
            type="button"
            onClick={() => onNavigate('safety')}
            className="text-sm font-semibold text-[#F08075] hover:underline"
          >
            Read Safety & Privacy Guidelines →
          </button>
        </div>
      </div>
    </section>
  );
}

function SafetyPage({ dict }: { dict: TranslationDict }) {
  const rules = [
    'No public chat — only structured, moderated handover coordination messages.',
    'No public NIC listings and no public front/back image display.',
    'No public display of complete NIC numbers, full names, dates of birth, or phone numbers.',
    'No automatic identity verification or claim approval based solely on OCR similarity.',
    'No unverified courier delivery or unsafe handover to unknown third parties.',
    'No assumption that a generic map listing accepts found identity cards.',
    'No automatic recovery completion merely because a location or date was picked.',
    'No fake OCR success, fake translation output, or fake email delivery claims.',
  ];
  return (
    <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-bold text-[#171A35] sm:text-3xl dark:text-white">{dict.safetyTitle}</h1>
      <p className="mt-2 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">
        Strict non-negotiable privacy and safety rules enforced across every workflow.
      </p>
      <div className="mt-8 rounded-xl border border-[#E6E4F0] bg-white divide-y divide-[#E6E4F0] dark:border-[#2D3260] dark:bg-[#171A35] dark:divide-[#2D3260]">
        {rules.map((rule, i) => (
          <div key={rule} className="flex items-start gap-4 p-5">
            <span className="font-mono text-xs font-semibold text-[#F08075] tabular-nums pt-0.5">
              {String(i + 1).padStart(2, '0')}
            </span>
            <p className="text-sm text-[#171A35] dark:text-[#F2F3FC]">{rule}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function FaqPage({ dict }: { dict: TranslationDict }) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const items = [
    {
      q: 'Do I have to upload a NIC photocopy to report a Lost NIC?',
      a: 'No. Photocopy upload is completely optional for Lost NIC reports because many owners do not have a copy. Found NIC reports do require both front and back images.',
    },
    {
      q: 'Are photocopies and scans accepted for Found NIC reports?',
      a: 'Yes. Clear photocopies, scanned copies, and original photographs in JPG, JPEG, or PNG format (up to 5 MB) are accepted.',
    },
    {
      q: 'What happens if OCR cannot read a blurry Found NIC image?',
      a: 'Your report is never rejected or deleted solely due to OCR failure. The status is honestly marked "Manual Review Required" or "OCR Failed" and preserved securely for human review.',
    },
    {
      q: 'How does the Two-Stage Urgency System work?',
      a: 'Stage 1 saves your Urgent preference when submitting a Lost report without sending alert spam to Finders. Stage 2 activates priority coordination only after a potential match is actually found.',
    },
    {
      q: 'Does Quick Translation alter NIC numbers or names?',
      a: 'No. NIC numbers, report references, dates of birth, and proper names are strictly kept unchanged.',
    },
    {
      q: 'Is this website officially run by the Sri Lankan government or Police?',
      a: 'No. This is an individual undergraduate Software Engineering prototype using fictional data.',
    },
  ];
  return (
    <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-bold text-[#171A35] sm:text-3xl dark:text-white">{dict.faqTitle}</h1>
      <div className="mt-8 divide-y divide-[#E6E4F0] rounded-xl border border-[#E6E4F0] bg-white dark:divide-[#2D3260] dark:border-[#2D3260] dark:bg-[#171A35]">
        {items.map((item, idx) => (
          <div key={item.q}>
            <button
              type="button"
              onClick={() => setOpenIdx(openIdx === idx ? null : idx)}
              className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left"
            >
              <span className="text-sm font-semibold text-[#171A35] dark:text-white">{item.q}</span>
              {openIdx === idx ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-[#F08075]" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-[#74758C]" />
              )}
            </button>
            {openIdx === idx && (
              <div className="px-6 pb-5 text-sm leading-relaxed text-[#5C5E78] dark:text-[#A6A9C7]">
                {item.a}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function ContactSupportPage({ dict }: { dict: TranslationDict }) {
  const [tab, setTab] = useState<'support' | 'suspicious'>('support');
  const [category, setCategory] = useState('contact');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [relatedRef, setRelatedRef] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSupportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const url = tab === 'support' ? '/api/support' : '/api/suspicious';
      const body =
        tab === 'support'
          ? { category, subject, message, contactEmail }
          : { relatedRef, reason, details: message };
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setFeedback({ ok: false, text: data.error || 'Could not submit request.' });
        return;
      }
      setFeedback({
        ok: true,
        text:
          tab === 'support'
            ? 'Your support request has been recorded. Do not include full NIC numbers in support messages.'
            : 'Suspicious activity report saved for authorized review.',
      });
      setSubject('');
      setMessage('');
      setReason('');
      setRelatedRef('');
    } catch {
      setFeedback({ ok: false, text: 'Network error. Please retry.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-bold text-[#171A35] sm:text-3xl dark:text-white">{dict.supportTitle}</h1>
      <p className="mt-2 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">
        Never include sensitive full NIC numbers or identity images inside support messages.
      </p>

      <div className="mt-6 inline-flex rounded-lg bg-[#ECEAF6] p-1 dark:bg-[#21254A]">
        <button
          type="button"
          onClick={() => {
            setTab('support');
            setFeedback(null);
          }}
          className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
            tab === 'support' ? 'bg-white text-[#24265B] shadow-sm dark:bg-[#171A35] dark:text-white' : 'text-[#5C5E78] dark:text-[#A6A9C7]'
          }`}
        >
          Support & Feedback
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('suspicious');
            setFeedback(null);
          }}
          className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
            tab === 'suspicious' ? 'bg-white text-[#24265B] shadow-sm dark:bg-[#171A35] dark:text-white' : 'text-[#5C5E78] dark:text-[#A6A9C7]'
          }`}
        >
          Report Suspicious Activity
        </button>
      </div>

      <form
        onSubmit={handleSupportSubmit}
        className="mt-4 space-y-4 rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]"
      >
        {tab === 'support' ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                >
                  <option value="contact">Contact Support</option>
                  <option value="technical">Report a Technical Problem</option>
                  <option value="feedback">General Feedback</option>
                  <option value="recovery_feedback">Recovery Feedback</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                  Contact Email (optional)
                </label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                Subject
              </label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
              />
            </div>
          </>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                Related Reference (optional)
              </label>
              <input
                type="text"
                value={relatedRef}
                onChange={(e) => setRelatedRef(e.target.value)}
                placeholder="e.g. FBSL-M-2026-..."
                className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 font-mono text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                Reason
              </label>
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Unsafe request, spam, duplicate misuse…"
                className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
              />
            </div>
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
            Details
          </label>
          <textarea
            rows={4}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
          />
        </div>

        {feedback && (
          <div
            className={`rounded-lg border px-4 py-3 text-sm ${
              feedback.ok
                ? 'border-[#2E936A]/40 bg-[#2E936A]/10 text-[#171A35] dark:text-white'
                : 'border-[#D9535D]/40 bg-[#D9535D]/10 text-[#171A35] dark:text-white'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-lg bg-[#24265B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#41468B] disabled:opacity-50 dark:bg-[#F08075]"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {dict.common.submit}
        </button>
      </form>
    </section>
  );
}

function LoginPage({
  dict,
  onNavigate,
  onAuthSuccess,
  onOpenAdminLogin,
}: {
  dict: TranslationDict;
  onNavigate: (r: PublicRoute) => void;
  onAuthSuccess: (token: string, user: AuthUser) => void;
  onOpenAdminLogin: () => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const rawText = await resp.text();
      let data: { error?: string; token?: string; user?: AuthUser } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        setError(`Server returned an unexpected error (HTTP ${resp.status}). Please check Vercel function logs.`);
        return;
      }
      if (!resp.ok || !data.token || !data.user) {
        setError(data.error || `Unable to sign in (HTTP ${resp.status}).`);
        return;
      }
      onAuthSuccess(data.token, data.user);
    } catch {
      setError('Network error while signing in.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      const cred = await signInWithGoogle();
      const idToken = await cred.user.getIdToken();
      const resp = await fetch('/api/auth/firebase-sync', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
      });
      const rawText = await resp.text();
      let data: { error?: string; token?: string; user?: AuthUser } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        setError(`Server returned an unexpected response (HTTP ${resp.status}) while completing Google Sign-In.`);
        return;
      }
      if (!resp.ok || !data.token || !data.user) {
        setError(data.error || `Unable to complete Google Sign-In (HTTP ${resp.status}).`);
        return;
      }
      onAuthSuccess(data.token, data.user);
    } catch (err) {
      console.error('Google Sign-In error:', err);
      setError(formatFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 sm:p-8 dark:border-[#2D3260] dark:bg-[#171A35]">
        <h1 className="text-xl font-bold text-[#171A35] dark:text-white">{dict.auth.loginTitle}</h1>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              {dict.auth.email}
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3.5 py-2.5 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              {dict.auth.password}
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3.5 py-2.5 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-[#D9535D]/40 bg-[#D9535D]/10 px-3 py-2 text-xs text-[#171A35] dark:text-white">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#F08075] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#E56B60] disabled:opacity-50"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {dict.auth.loginBtn}
          </button>
        </form>

        <div className="my-4 flex items-center gap-3 text-[11px] text-[#5C5E78] dark:text-[#A6A9C7]">
          <span className="h-px flex-1 bg-[#E6E4F0] dark:bg-[#2D3260]" />
          <span>or</span>
          <span className="h-px flex-1 bg-[#E6E4F0] dark:bg-[#2D3260]" />
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleGoogleSignIn}
          className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-4 py-2.5 text-sm font-semibold text-[#171A35] hover:bg-[#EAE8F5] disabled:opacity-50 dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white dark:hover:bg-[#1E2246]"
        >
          Continue with Google
        </button>

        <p className="mt-4 text-center text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
          {dict.auth.noAccount}{' '}
          <button
            type="button"
            onClick={() => onNavigate('register')}
            className="font-semibold text-[#24265B] hover:text-[#F08075] dark:text-white"
          >
            {dict.nav.register}
          </button>
        </p>

        {/* Academic Demo Quick Fill (Owner & Finder only — NO Admin exposure) */}
        <div className="mt-6 border-t border-[#E6E4F0] pt-5 dark:border-[#2D3260]">
          <h2 className="text-xs font-semibold text-[#24265B] dark:text-white">{dict.auth.demoHeading}</h2>
          <p className="mt-1 text-xs text-[#74758C] dark:text-[#A6A9C7]">{dict.auth.demoNote}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setEmail('owner@demo.findback.lk');
                setPassword('OwnerDemo#2026');
              }}
              className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs font-medium text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            >
              {dict.auth.fillOwner}
            </button>
            <button
              type="button"
              onClick={() => {
                setEmail('finder@demo.findback.lk');
                setPassword('FinderDemo#2026');
              }}
              className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs font-medium text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            >
              {dict.auth.fillFinder}
            </button>
          </div>
        </div>
        <div className="mt-5 border-t border-[#E6E4F0] pt-4 text-center dark:border-[#2D3260]">
          <button
            type="button"
            onClick={onOpenAdminLogin}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#41468B] hover:text-[#F08075] dark:text-[#C5C8E6]"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Administrator Login (Protected)
          </button>
          <p className="mt-1 text-[11px] text-[#74758C] dark:text-[#A6A9C7]">
            Separate passcode-protected console · No public admin registration
          </p>
        </div>
      </div>
    </section>
  );
}

function RegisterPage({
  dict,
  lang,
  onNavigate,
  onAuthSuccess,
}: {
  dict: TranslationDict;
  lang: WebsiteLang;
  onNavigate: (r: PublicRoute) => void;
  onAuthSuccess: (token: string, user: AuthUser) => void;
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const resp = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, password, websiteLang: lang }),
      });
      const rawText = await resp.text();
      let data: { error?: string; token?: string; user?: AuthUser } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        setError(`Server returned an unexpected error (HTTP ${resp.status}). Please check Vercel function logs.`);
        return;
      }
      if (!resp.ok || !data.token || !data.user) {
        setError(data.error || `Could not create account (HTTP ${resp.status}).`);
        return;
      }
      onAuthSuccess(data.token, data.user);
    } catch {
      setError('Network error while creating account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 sm:p-8 dark:border-[#2D3260] dark:bg-[#171A35]">
        <h1 className="text-xl font-bold text-[#171A35] dark:text-white">{dict.auth.registerTitle}</h1>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              {dict.auth.fullName}
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3.5 py-2.5 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              {dict.auth.email}
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3.5 py-2.5 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              {dict.auth.password} (min. 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3.5 py-2.5 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-[#D9535D]/40 bg-[#D9535D]/10 px-3 py-2 text-xs text-[#171A35] dark:text-white">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#F08075] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#E56B60] disabled:opacity-50"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {dict.auth.registerBtn}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
          {dict.auth.haveAccount}{' '}
          <button
            type="button"
            onClick={() => onNavigate('login')}
            className="font-semibold text-[#24265B] hover:text-[#F08075] dark:text-white"
          >
            {dict.nav.login}
          </button>
        </p>
      </div>
    </section>
  );
}
