import { useState, useEffect, type FormEvent, type ChangeEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  MapPin,
  MessageSquare,
  Send,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { TranslationDict } from '../i18n/en';
import type { PublicRoute } from '../components/PublicLayout';
import {
  SRI_LANKA_DISTRICTS,
  TRANSLATION_LANGUAGES,
  formatDateTime,
  formatShortDate,
  type ControlledMessageItem,
  type HandoverLocation,
} from '../types';
import { VoiceInputButton } from '../components/VoiceInputButton';

interface GuestSubmissionResult {
  referenceNumber: string;
  trackingToken: string;
  expiresAt: string;
  ocrResult: {
    status: string;
    detectedLanguage?: string;
    warnings: string[];
    quality?: {
      readable: boolean;
      blurWarning: boolean;
      darknessWarning: boolean;
      orientationNote: string;
      appearsToBeDocument: boolean;
    };
  };
  newMatchesCount: number;
  smtpConfigured: boolean;
  notice: string;
}

export function GuestReportFoundPage({
  dict,
  formState,
  setFormState,
  onOpenGuestTrack,
  onNavigate,
}: {
  dict: TranslationDict;
  formState: Record<string, string>;
  setFormState: (next: Record<string, string>) => void;
  onOpenGuestTrack: (ref: string, token: string) => void;
  onNavigate: (r: PublicRoute) => void;
}) {
  const [contactMethod, setContactMethod] = useState<'email' | 'phone' | 'other'>(
    (formState.contactMethod as 'email' | 'phone' | 'other') || 'email',
  );
  const [frontImageData, setFrontImageData] = useState('');
  const [frontName, setFrontName] = useState('');
  const [backImageData, setBackImageData] = useState('');
  const [backName, setBackName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [outcome, setOutcome] = useState<GuestSubmissionResult | null>(null);
  const [copiedField, setCopiedField] = useState<'ref' | 'tok' | 'link' | null>(null);

  const update = (key: string, val: string) => {
    setFormState({ ...formState, [key]: val });
  };

  const readImageFile = (e: ChangeEvent<HTMLInputElement>, side: 'front' | 'back') => {
    const file = e.target.files?.[0];
    setError('');
    if (!file) return;
    if (!['image/jpeg', 'image/jpg', 'image/png'].includes(file.type)) {
      setError(`Only JPG, JPEG, or PNG files are supported (${side} image).`);
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError(`${side === 'front' ? 'Front' : 'Back'} image exceeds 5 MB limit.`);
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (side === 'front') {
        setFrontImageData(dataUrl);
        setFrontName(file.name);
      } else {
        setBackImageData(dataUrl);
        setBackName(file.name);
      }
    };
    reader.onerror = () => setError('Could not read the image file. Please try again.');
    reader.readAsDataURL(file);
  };

  const copyText = async (value: string, field: 'ref' | 'tok' | 'link') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!frontImageData || !backImageData) {
      setError('Both front and back NIC images are required.');
      return;
    }
    setSubmitting(true);
    try {
      const resp = await fetch('/api/public/reports/found', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formState,
          contactMethod,
          frontImageData,
          backImageData,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Submission failed. Your form entries were preserved — please retry.');
        return;
      }
      setOutcome(data as GuestSubmissionResult);
    } catch {
      setError('Network error while submitting. Your form entries were preserved — please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  if (outcome) {
    const directLink = `${window.location.origin}/#guest-track/${encodeURIComponent(outcome.referenceNumber)}/${encodeURIComponent(outcome.trackingToken)}`;
    return (
      <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 sm:p-8 dark:border-[#2D3260] dark:bg-[#171A35]">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#2E936A]" />
            <div className="flex-1 min-w-0">
              <h1 className="text-xl font-bold text-[#171A35] dark:text-white">
                Found NIC Report Submitted (No Account Needed)
              </h1>
              <p className="mt-1.5 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">{outcome.notice}</p>

              {/* One-time credentials */}
              <div className="mt-5 space-y-3 rounded-xl border border-[#E8A34A]/50 bg-[#E8A34A]/10 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#171A35] dark:text-white">
                  <KeyRound className="h-4 w-4 text-[#E8A34A]" />
                  Save both values now — your private Tracking Token is shown only once
                </div>

                <div>
                  <div className="text-[11px] font-medium text-[#5C5E78] dark:text-[#A6A9C7]">Found Report Reference Number</div>
                  <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-[#E6E4F0] bg-white px-3 py-2 dark:border-[#2D3260] dark:bg-[#0F1124]">
                    <span className="font-mono text-sm font-bold text-[#24265B] dark:text-white truncate">
                      {outcome.referenceNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(outcome.referenceNumber, 'ref')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#41468B] hover:text-[#F08075] shrink-0 dark:text-[#C5C8E6]"
                    >
                      {copiedField === 'ref' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedField === 'ref' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-medium text-[#5C5E78] dark:text-[#A6A9C7]">Private Cryptographic Tracking Token</div>
                  <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-[#E6E4F0] bg-white px-3 py-2 dark:border-[#2D3260] dark:bg-[#0F1124]">
                    <span className="font-mono text-xs font-semibold text-[#24265B] dark:text-white break-all">
                      {outcome.trackingToken}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(outcome.trackingToken, 'tok')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#41468B] hover:text-[#F08075] shrink-0 dark:text-[#C5C8E6]"
                    >
                      {copiedField === 'tok' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedField === 'tok' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => copyText(directLink, 'link')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#24265B] hover:text-[#F08075] dark:text-white"
                >
                  {copiedField === 'link' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedField === 'link' ? 'Tracking link copied!' : 'Copy private tracking link'}
                </button>
              </div>

              <div className="mt-4 rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] p-4 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]">
                <div className="font-semibold text-[#171A35] dark:text-white">
                  OCR Status: {outcome.ocrResult.status}
                  {outcome.ocrResult.detectedLanguage ? ` · ${outcome.ocrResult.detectedLanguage}` : ''}
                </div>
                {outcome.ocrResult.warnings.length > 0 && (
                  <p className="mt-1 text-[#5C5E78] dark:text-[#A6A9C7]">{outcome.ocrResult.warnings[0]}</p>
                )}
                <p className="mt-2 text-[#171A35] dark:text-white">
                  {outcome.newMatchesCount > 0
                    ? `${outcome.newMatchesCount} potential match(es) detected immediately! Open Guest Tracking to respond.`
                    : 'No match found yet. Your report stays active until ' + formatShortDate(outcome.expiresAt) + '.'}
                </p>
                <p className="mt-1 text-[#74758C] dark:text-[#A6A9C7]">
                  Email dispatch: {outcome.smtpConfigured ? 'Queued via SMTP' : 'Not Configured (use your secure tracking link to view alerts)'}.
                </p>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onOpenGuestTrack(outcome.referenceNumber, outcome.trackingToken)}
                  className="rounded-lg bg-[#F08075] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E56B60]"
                >
                  Open Secure Guest Tracking
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('register')}
                  className="rounded-lg border border-[#E6E4F0] px-4 py-2.5 text-sm font-medium text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:text-white"
                >
                  Optional: Create Account Later
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#171A35] sm:text-3xl dark:text-white">
            {dict.foundForm.title}
          </h1>
          <p className="mt-1.5 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">
            No registration or login required. Submit securely and receive a private tracking token.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('guest-track')}
          className="rounded-lg border border-[#E6E4F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#171A35] dark:text-white"
        >
          Already reported? {dict.nav.trackGuest}
        </button>
      </div>

      <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-[#41468B]/25 bg-white p-3.5 text-xs text-[#24265B] dark:border-[#2D3260] dark:bg-[#171A35] dark:text-[#C5C8E6]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2E936A]" />
        <span>
          Same protection as registered accounts: images are validated by actual file type, stored privately outside public URLs, and never displayed publicly.
        </span>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-6 space-y-5 rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              {dict.foundForm.foundDate} *
            </label>
            <input
              type="date"
              required
              value={formState.foundDate || ''}
              onChange={(e) => update('foundDate', e.target.value)}
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              {dict.common.district} *
            </label>
            <select
              required
              value={formState.district || ''}
              onChange={(e) => update('district', e.target.value)}
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            >
              <option value="">Select district</option>
              {SRI_LANKA_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              {dict.foundForm.foundLocation} *
            </label>
            <VoiceInputButton
              label={dict.common.voiceInput}
              onConfirmText={(txt) =>
                update('foundLocation', formState.foundLocation ? `${formState.foundLocation} ${txt}` : txt)
              }
            />
          </div>
          <input
            type="text"
            required
            value={formState.foundLocation || ''}
            onChange={(e) => update('foundLocation', e.target.value)}
            placeholder="Approximate place where the card was found"
            className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
          />
        </div>

        {/* Mandatory Front & Back NIC images */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#171A35] dark:text-white">
              {dict.foundForm.frontImage}
            </label>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#41468B]/40 bg-[#F4F3FA] p-4 text-center text-xs text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#C5C8E6]">
              <Upload className="h-5 w-5 text-[#F08075]" />
              <span className="font-medium truncate max-w-full">{frontName || 'Upload Front Image'}</span>
              <span className="text-[11px] text-[#74758C] dark:text-[#A6A9C7]">Photo, photocopy, or scan</span>
              <input type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" className="hidden" onChange={(e) => readImageFile(e, 'front')} />
            </label>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#171A35] dark:text-white">
              {dict.foundForm.backImage}
            </label>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#41468B]/40 bg-[#F4F3FA] p-4 text-center text-xs text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#C5C8E6]">
              <Upload className="h-5 w-5 text-[#F08075]" />
              <span className="font-medium truncate max-w-full">{backName || 'Upload Back Image'}</span>
              <span className="text-[11px] text-[#74758C] dark:text-[#A6A9C7]">Photo, photocopy, or scan</span>
              <input type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" className="hidden" onChange={(e) => readImageFile(e, 'back')} />
            </label>
          </div>
        </div>
        <p className="-mt-3 text-xs text-[#74758C] dark:text-[#A6A9C7]">{dict.foundForm.imageHelp}</p>

        {/* Minimal Contact Info */}
        <div className="border-t border-[#E6E4F0] pt-5 space-y-3 dark:border-[#2D3260]">
          <div className="text-sm font-semibold text-[#171A35] dark:text-white">
            Minimum Contact for Handover Coordination
          </div>
          <div className="inline-flex rounded-lg bg-[#ECEAF6] p-1 dark:bg-[#21254A]">
            {([
              ['email', 'Email (Recommended)'],
              ['phone', 'Phone'],
              ['other', 'Other'],
            ] as const).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setContactMethod(m);
                  update('contactMethod', m);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                  contactMethod === m
                    ? 'bg-white text-[#24265B] shadow-sm dark:bg-[#171A35] dark:text-white'
                    : 'text-[#5C5E78] dark:text-[#A6A9C7]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {contactMethod === 'email' ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                  Email Address * (never shown publicly)
                </label>
                <input
                  type="email"
                  required
                  value={formState.guestEmail || ''}
                  onChange={(e) => update('guestEmail', e.target.value)}
                  placeholder="finder@example.com"
                  className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                />
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                  {contactMethod === 'phone' ? 'Contact Number *' : 'Preferred Contact Method *'}
                </label>
                <input
                  type="text"
                  required
                  value={formState.finderContactInfo || ''}
                  onChange={(e) => update('finderContactInfo', e.target.value)}
                  placeholder="Private — never shown to public visitors"
                  className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                {dict.common.preferredLanguage}
              </label>
              <select
                value={formState.preferredLanguage || 'English'}
                onChange={(e) => update('preferredLanguage', e.target.value)}
                className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
              >
                {TRANSLATION_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              {dict.foundForm.availability} ({dict.common.optional})
            </label>
            <input
              type="text"
              value={formState.handoverAvailability || ''}
              onChange={(e) => update('handoverAvailability', e.target.value)}
              placeholder="e.g. Weekdays after 17:30"
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              {dict.foundForm.preference} ({dict.common.optional})
            </label>
            <input
              type="text"
              value={formState.handoverPreference || ''}
              onChange={(e) => update('handoverPreference', e.target.value)}
              placeholder="e.g. Nearest authorized handover desk"
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-[#D9535D]/40 bg-[#D9535D]/10 px-4 py-3 text-sm text-[#171A35] dark:text-white">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9535D]" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <span className="text-xs text-[#74758C] dark:text-[#A6A9C7]">
            Want to manage multiple reports?{' '}
            <button type="button" onClick={() => onNavigate('register')} className="underline hover:text-[#F08075]">
              Registration is optional
            </button>
          </span>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F08075] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E56B60] disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? 'Validating & Running OCR…' : dict.foundForm.submitBtn}
          </button>
        </div>
      </form>
    </section>
  );
}

interface GuestLookupPayload {
  report: {
    id: string;
    referenceNumber: string;
    foundDate: string;
    foundLocation: string;
    district: string;
    preferredLanguage: string;
    ocrStatus: string;
    status: string;
    createdAt: string;
    expiresAt: string;
    closureReason?: string;
  };
  events: Array<{ id: string; stage: string; title: string; detail: string; createdAt: string }>;
  notifications: Array<{ id: string; category: string; title: string; message: string; createdAt: string }>;
  match: {
    id: string;
    referenceNumber: string;
    confidence: string;
    matchedFields: string[];
    stage2UrgentActive: boolean;
    urgencyReason: string;
    status: string;
    finderResponse: string;
    finderResponseNote: string;
    ownerPreferredLanguage: string;
    claimStatus: string | null;
    handover: {
      locationName: string;
      preferredDate: string;
      preferredTime: string;
      status: string;
    } | null;
  } | null;
  messages: ControlledMessageItem[];
  smtpConfigured: boolean;
}

export function GuestTrackPage({
  initialRef,
  initialToken,
  onNavigate,
}: {
  initialRef: string;
  initialToken: string;
  onNavigate: (r: PublicRoute) => void;
}) {
  const [referenceNumber, setReferenceNumber] = useState(initialRef);
  const [trackingToken, setTrackingToken] = useState(initialToken);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [data, setData] = useState<GuestLookupPayload | null>(null);

  const [finderOption, setFinderOption] = useState('can_handover_personally');
  const [finderNote, setFinderNote] = useState('');
  const [locations, setLocations] = useState<HandoverLocation[]>([]);
  const [selectedLocId, setSelectedLocId] = useState('');
  const [prefDate, setPrefDate] = useState('');
  const [prefTime, setPrefTime] = useState('17:30');
  const [mode, setMode] = useState<'found' | 'unified'>(initialToken ? 'found' : 'unified');
  const [claimIdInput, setClaimIdInput] = useState(initialRef && !initialToken ? initialRef : '');
  const [claimLoading, setClaimLoading] = useState(false);
  const [claimError, setClaimError] = useState('');
  const [trackData, setTrackData] = useState<{
    kind: 'claim' | 'lost_report' | 'found_report';
    referenceNumber: string;
    status: string;
    createdAt: string;
    updatedAt: string;
    nextAction: string;
    publicMessage: string;
    history: Array<{ status: string; message: string; createdAt: string }>;
  } | null>(null);

  const [msgText, setMsgText] = useState('');
  const [closeReason, setCloseReason] = useState('No longer holding document / mistake');

  const handleUnifiedTrackSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setClaimError('');
    setTrackData(null);
    setClaimLoading(true);
    try {
      const resp = await fetch('/api/public/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ referenceNumber: claimIdInput.trim() }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setClaimError(json.error || 'Could not locate that report or claim reference.');
        return;
      }
      setTrackData(json);
    } catch {
      setClaimError('Network error while checking status.');
    } finally {
      setClaimLoading(false);
    }
  };

  const fetchLookup = async (refVal: string, tokVal: string) => {
    setError('');
    setLoading(true);
    try {
      const resp = await fetch('/api/public/guest-track/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ referenceNumber: refVal, trackingToken: tokVal }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setData(null);
        setError(json.error || 'Unable to verify guest tracking credentials.');
        return;
      }
      setData(json as GuestLookupPayload);
      if (json.match?.finderResponse && json.match.finderResponse !== 'pending') {
        setFinderOption(json.match.finderResponse);
      }
      if (json.report?.district) {
        fetch(`/api/locations?district=${encodeURIComponent(json.report.district)}`)
          .then((r) => r.json())
          .then((d) => setLocations(d.locations || []))
          .catch(() => null);
      }
    } catch {
      setError('Network error while checking guest report.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialRef && initialToken) {
      setMode('found');
      setReferenceNumber(initialRef);
      setTrackingToken(initialToken);
      fetchLookup(initialRef, initialToken);
    }
  }, [initialRef, initialToken]);

  const handleLookupSubmit = (e: FormEvent) => {
    e.preventDefault();
    fetchLookup(referenceNumber, trackingToken);
  };

  const submitFinderResponse = async () => {
    if (!data?.match) return;
    const resp = await fetch('/api/public/guest-track/finder-response', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        referenceNumber,
        trackingToken,
        matchId: data.match.id,
        option: finderOption,
        note: finderNote,
      }),
    });
    if (resp.ok) {
      setToast('Handover response saved and Owner notified.');
      fetchLookup(referenceNumber, trackingToken);
    }
  };

  const submitHandoverPlan = async (e: FormEvent) => {
    e.preventDefault();
    if (!data?.match || !selectedLocId) return;
    const resp = await fetch('/api/public/guest-track/handover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        referenceNumber,
        trackingToken,
        matchId: data.match.id,
        locationId: selectedLocId,
        preferredDate: prefDate,
        preferredTime: prefTime,
        method: finderOption === 'cannot_handover_personally' ? 'authorized_alternative' : 'personal',
      }),
    });
    if (resp.ok) {
      setToast('Authorized handover plan saved. Receipt confirmation is still required to finish recovery.');
      fetchLookup(referenceNumber, trackingToken);
    }
  };

  const sendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!data?.match || !msgText.trim()) return;
    const resp = await fetch('/api/public/guest-track/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ referenceNumber, trackingToken, matchId: data.match.id, text: msgText }),
    });
    if (resp.ok) {
      setMsgText('');
      fetchLookup(referenceNumber, trackingToken);
    }
  };

  const requestClosure = async () => {
    const resp = await fetch('/api/public/guest-track/close', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ referenceNumber, trackingToken, reason: closeReason }),
    });
    if (resp.ok) {
      setToast('Guest Found report closed. Audit trail preserved.');
      fetchLookup(referenceNumber, trackingToken);
    }
  };

  return (
    <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#171A35] sm:text-3xl dark:text-white">
          {mode === 'found' ? 'Secure Guest Found Report Tracking' : 'Track Report or Recovery Claim'}
        </h1>
        <p className="mt-1.5 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">
          {mode === 'found'
            ? 'Both your Found Report Reference Number and private Tracking Token are required. A reference number alone never grants Finder access.'
            : 'Enter a Lost Report Ref (FBSL-L-...), Found Report Ref (FBSL-F-...), or Recovery Claim ID (FBSL-C-...) to view status updates. Private admin notes and personal information are never exposed.'}
        </p>
      </div>

      <div className="inline-flex rounded-lg bg-[#ECEAF6] p-1 dark:bg-[#21254A]">
        <button
          type="button"
          onClick={() => setMode('unified')}
          className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
            mode === 'unified' ? 'bg-white text-[#24265B] shadow-sm dark:bg-[#171A35] dark:text-white' : 'text-[#5C5E78] dark:text-[#A6A9C7]'
          }`}
        >
          Track Report or Claim ID
        </button>
        <button
          type="button"
          onClick={() => setMode('found')}
          className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
            mode === 'found' ? 'bg-white text-[#24265B] shadow-sm dark:bg-[#171A35] dark:text-white' : 'text-[#5C5E78] dark:text-[#A6A9C7]'
          }`}
        >
          Track Found Report (Token)
        </button>
      </div>

      {mode === 'unified' ? (
        <div className="space-y-4">
          <form
            onSubmit={handleUnifiedTrackSubmit}
            className="flex flex-wrap gap-3 rounded-xl border border-[#E6E4F0] bg-white p-5 dark:border-[#2D3260] dark:bg-[#171A35]"
          >
            <input
              type="text"
              required
              value={claimIdInput}
              onChange={(e) => setClaimIdInput(e.target.value)}
              placeholder="FBSL-L-2026-..., FBSL-F-2026-..., or FBSL-C-2026-..."
              className="flex-1 min-w-[220px] rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3.5 py-2.5 font-mono text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
            <button
              type="submit"
              disabled={claimLoading}
              className="inline-flex items-center gap-2 rounded-lg bg-[#F08075] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E56B60] disabled:opacity-50"
            >
              {claimLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              Check Status
            </button>
          </form>

          {claimError && (
            <div className="flex items-start gap-2 rounded-lg border border-[#D9535D]/40 bg-[#D9535D]/10 px-4 py-3 text-sm text-[#171A35] dark:text-white">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9535D]" />
              <span>{claimError}</span>
            </div>
          )}

          {trackData && (
            <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 space-y-4 dark:border-[#2D3260] dark:bg-[#171A35]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E4F0] pb-4 dark:border-[#2D3260]">
                <div>
                  <div className="font-mono text-base font-bold text-[#24265B] dark:text-white">
                    {trackData.referenceNumber}
                  </div>
                  <div className="text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                    {trackData.kind === 'claim'
                      ? 'Recovery Claim'
                      : trackData.kind === 'lost_report'
                        ? 'Lost NIC Report'
                        : 'Found NIC Report'}{' '}
                    · Submitted {formatShortDate(trackData.createdAt)} · Updated {formatDateTime(trackData.updatedAt)}
                  </div>
                </div>
                <span className="text-sm font-semibold text-[#F08075]">{trackData.status}</span>
              </div>

              <div className="rounded-lg bg-[#F4F3FA] p-4 dark:bg-[#0F1124]">
                <div className="text-xs font-semibold text-[#24265B] dark:text-white">
                  Public Status Note
                </div>
                <p className="mt-1 text-sm text-[#171A35] dark:text-white">{trackData.publicMessage}</p>
                <p className="mt-2 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                  <strong>Next Action:</strong> {trackData.nextAction}
                </p>
              </div>

              {trackData.history.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-[#5C5E78] dark:text-[#A6A9C7]">Status Timeline</h3>
                  <ol className="mt-3 space-y-3">
                    {trackData.history.map((h, i) => (
                      <li key={`${h.createdAt}-${i}`} className="flex gap-3">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#24265B] font-mono text-[10px] font-bold text-white dark:bg-[#F08075]">
                          {i + 1}
                        </span>
                        <div className="text-xs">
                          <div className="font-semibold text-[#171A35] dark:text-white">{h.status}</div>
                          <div className="text-[#5C5E78] dark:text-[#A6A9C7]">{h.message}</div>
                          <div className="font-mono text-[11px] text-[#74758C]">{formatDateTime(h.createdAt)}</div>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              <p className="text-[11px] text-[#74758C]">
                Academic prototype simulation — personal data, private admin notes, and NIC images are never shown publicly.
              </p>
            </div>
          )}
        </div>
      ) : (
      <>
      <form
        onSubmit={handleLookupSubmit}
        className="grid gap-3 rounded-xl border border-[#E6E4F0] bg-white p-5 sm:grid-cols-12 dark:border-[#2D3260] dark:bg-[#171A35]"
      >
        <div className="sm:col-span-4">
          <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">Reference Number</label>
          <input
            type="text"
            required
            value={referenceNumber}
            onChange={(e) => setReferenceNumber(e.target.value)}
            placeholder="FBSL-F-2026-..."
            className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 font-mono text-xs text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
          />
        </div>
        <div className="sm:col-span-6">
          <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">Private Tracking Token</label>
          <input
            type="password"
            required
            value={trackingToken}
            onChange={(e) => setTrackingToken(e.target.value)}
            placeholder="Enter the token issued on submission"
            className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 font-mono text-xs text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
          />
        </div>
        <div className="flex items-end sm:col-span-2">
          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#F08075] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E56B60]"
          >
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Verify
          </button>
        </div>
      </form>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-[#D9535D]/40 bg-[#D9535D]/10 px-4 py-3 text-sm text-[#171A35] dark:text-white">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9535D]" />
          <span>{error}</span>
        </div>
      )}

      {toast && (
        <div className="flex items-center justify-between rounded-lg border border-[#2E936A]/40 bg-[#2E936A]/10 px-4 py-3 text-sm">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast('')} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {data && (
        <div className="space-y-6">
          {/* Status Summary */}
          <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E4F0] pb-4 dark:border-[#2D3260]">
              <div>
                <div className="font-mono text-base font-bold text-[#24265B] dark:text-white">
                  {data.report.referenceNumber}
                </div>
                <div className="text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                  {data.report.district} · Found {data.report.foundDate} · OCR: {data.report.ocrStatus}
                </div>
              </div>
              <span className="text-sm font-semibold text-[#2E936A]">{data.report.status}</span>
            </div>

            {data.match && data.match.stage2UrgentActive && (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-[#E8A34A]/50 bg-[#E8A34A]/10 p-3 text-xs">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#E8A34A]" />
                <span>
                  <strong>Stage 2 Urgent Coordination Active:</strong> The matched Owner marked their report urgent. Please coordinate the earliest mutually convenient authorized handover.
                </span>
              </div>
            )}

            <ol className="mt-5 space-y-3">
              {data.events.map((ev, idx) => (
                <li key={ev.id} className="flex gap-3 text-xs">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#24265B] font-mono text-[10px] font-bold text-white dark:bg-[#F08075]">
                    {idx + 1}
                  </span>
                  <div>
                    <div className="font-semibold text-[#171A35] dark:text-white">{ev.title}</div>
                    <div className="text-[#5C5E78] dark:text-[#A6A9C7]">{ev.detail} · {formatDateTime(ev.createdAt)}</div>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Guest Notifications */}
          {data.notifications.length > 0 && (
            <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#171A35] dark:text-white">
                <Bell className="h-4 w-4 text-[#F08075]" />
                Updates & Alerts
              </h2>
              <div className="mt-3 divide-y divide-[#E6E4F0] dark:divide-[#2D3260]">
                {data.notifications.map((n) => (
                  <div key={n.id} className="py-2.5 text-xs">
                    <div className="font-semibold text-[#171A35] dark:text-white">{n.title}</div>
                    <div className="text-[#5C5E78] dark:text-[#A6A9C7]">{n.message}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Match Handover Response & Scheduling */}
          {data.match && data.report.status !== 'Closed' && (
            <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 space-y-5 dark:border-[#2D3260] dark:bg-[#171A35]">
              <div>
                <h2 className="text-base font-semibold text-[#171A35] dark:text-white">
                  Potential Match Coordination ({data.match.referenceNumber})
                </h2>
                <p className="text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                  Confidence: <strong>{data.match.confidence}</strong> · Status: <strong>{data.match.status}</strong> · Zero Owner private contact info is shown.
                </p>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  ['can_handover_personally', 'I can hand over personally'],
                  ['cannot_handover_personally', 'I cannot hand over personally'],
                  ['need_more_time', 'I need more time'],
                  ['not_correct_match', 'This is not the correct match'],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFinderOption(id)}
                    className={`rounded-lg border px-3 py-2 text-left text-xs font-semibold ${
                      finderOption === id
                        ? 'border-[#F08075] bg-[#F08075]/10 text-[#171A35] dark:text-white'
                        : 'border-[#E6E4F0] text-[#5C5E78] dark:border-[#2D3260] dark:text-[#A6A9C7]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  value={finderNote}
                  onChange={(e) => setFinderNote(e.target.value)}
                  placeholder="Optional note for scheduling…"
                  className="flex-1 min-w-[200px] rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]"
                />
                <button
                  type="button"
                  onClick={submitFinderResponse}
                  className="rounded-lg bg-[#24265B] px-4 py-2 text-xs font-semibold text-white"
                >
                  Save Response
                </button>
              </div>

              <form onSubmit={submitHandoverPlan} className="border-t border-[#E6E4F0] pt-4 space-y-3 dark:border-[#2D3260]">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#171A35] dark:text-white">
                  <MapPin className="h-4 w-4 text-[#F08075]" />
                  Select Verified Handover Desk
                </h3>
                <select
                  required
                  value={selectedLocId}
                  onChange={(e) => setSelectedLocId(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]"
                >
                  <option value="">Choose an approved location in {data.report.district}…</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name} — {loc.address}
                    </option>
                  ))}
                </select>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input type="date" required value={prefDate} onChange={(e) => setPrefDate(e.target.value)} className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]" />
                  <input type="time" required value={prefTime} onChange={(e) => setPrefTime(e.target.value)} className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]" />
                </div>
                <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F08075] px-4 py-2 text-xs font-semibold text-white">
                  <CalendarClock className="h-3.5 w-3.5" />
                  Save Handover Plan
                </button>
              </form>

              <div className="border-t border-[#E6E4F0] pt-4 space-y-3 dark:border-[#2D3260]">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#171A35] dark:text-white">
                  <MessageSquare className="h-4 w-4 text-[#41468B] dark:text-[#F08075]" />
                  Controlled Translated Messages
                </h3>
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {data.messages.map((m) => (
                    <div key={m.id} className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] p-3 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]">
                      <div className="font-semibold capitalize">{m.senderRole} · {m.originalLang}</div>
                      <p className="mt-1 text-sm">{m.originalText}</p>
                      {m.translatedText && (
                        <p className="mt-1 text-xs text-[#5C5E78] dark:text-[#C5C8E6]">
                          ({m.targetLang}): {m.translatedText}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
                <form onSubmit={sendMessage} className="flex gap-2">
                  <input
                    value={msgText}
                    onChange={(e) => setMsgText(e.target.value)}
                    placeholder="Send a handover update…"
                    className="flex-1 rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]"
                  />
                  <button type="submit" className="inline-flex items-center gap-1 rounded-lg bg-[#24265B] px-3.5 py-2 text-xs font-semibold text-white">
                    <Send className="h-3.5 w-3.5" />
                    Send
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Optional account link & closure */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[#E6E4F0] bg-white p-5 text-xs dark:border-[#2D3260] dark:bg-[#171A35]">
              <h3 className="font-semibold text-[#171A35] dark:text-white">Link to a Registered Account Later</h3>
              <p className="mt-1 text-[#5C5E78] dark:text-[#A6A9C7]">
                If you create an account with the same email, you can link this report securely from your dashboard using this Reference Number and Tracking Token.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="mt-3 rounded-lg bg-[#24265B] px-3.5 py-1.5 font-semibold text-white"
              >
                Optional: Create Account
              </button>
            </div>

            {data.report.status !== 'Closed' && (
              <div className="rounded-xl border border-[#D9535D]/30 bg-white p-5 text-xs dark:bg-[#171A35]">
                <h3 className="font-semibold text-[#171A35] dark:text-white">Request Report Closure</h3>
                <input
                  value={closeReason}
                  onChange={(e) => setCloseReason(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-1.5 dark:border-[#2D3260] dark:bg-[#0F1124]"
                />
                <button
                  type="button"
                  onClick={requestClosure}
                  className="mt-2.5 rounded-lg bg-[#D9535D] px-3.5 py-1.5 font-semibold text-white"
                >
                  Close Guest Report
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      </>
      )}
    </section>
  );
}

interface GuestLostSubmissionResult {
  referenceNumber: string;
  status: string;
  expiresAt: string;
  ocrStatus: string;
  ocrWarnings: string[];
  possibleDuplicateWarning: boolean;
  potentialMatchesFound: number;
}

export function GuestReportLostPage({
  dict,
  formState,
  setFormState,
  onOpenTrackRef,
  onNavigate,
}: {
  dict: TranslationDict;
  formState: Record<string, string>;
  setFormState: (next: Record<string, string>) => void;
  onOpenTrackRef: (ref: string) => void;
  onNavigate: (r: PublicRoute) => void;
}) {
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [frontImageData, setFrontImageData] = useState('');
  const [frontName, setFrontName] = useState('');
  const [backImageData, setBackImageData] = useState('');
  const [backName, setBackName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [outcome, setOutcome] = useState<GuestLostSubmissionResult | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  const update = (key: string, val: string) => setFormState({ ...formState, [key]: val });

  const readImageFile = (e: ChangeEvent<HTMLInputElement>, side: 'front' | 'back') => {
    const file = e.target.files?.[0];
    setError('');
    if (!file) return;
    if (!['image/jpeg', 'image/jpg', 'image/png'].includes(file.type)) {
      setError(`Only JPG, JPEG, or PNG files are accepted (${side} image).`);
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError(`${side === 'front' ? 'Front' : 'Back'} image exceeds 5 MB limit.`);
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (side === 'front') {
        setFrontImageData(dataUrl);
        setFrontName(file.name);
      } else {
        setBackImageData(dataUrl);
        setBackName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!privacyAccepted) {
      setError('Please read and accept the privacy notice before uploading NIC images.');
      return;
    }
    if (!frontImageData || !backImageData) {
      setError('Both front and back NIC images are required.');
      return;
    }
    setSubmitting(true);
    try {
      const resp = await fetch('/api/public/reports/lost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formState,
          privacyAccepted,
          frontImageData,
          backImageData,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Could not submit Lost NIC report. Your entries were preserved.');
        return;
      }
      setOutcome(data as GuestLostSubmissionResult);
    } catch {
      setError('Network error while submitting. Your entries were preserved — please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  if (outcome) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 sm:p-8 dark:border-[#2D3260] dark:bg-[#171A35]">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#2E936A]" />
            <div className="flex-1 min-w-0">
              <h1 className="text-xl font-bold text-[#171A35] dark:text-white">
                Lost NIC Report Submitted
              </h1>
              <p className="mt-1 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">
                Your report has been saved securely without requiring registration. Keep your reference number to track status updates.
              </p>

              <div className="mt-5 rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] p-4 dark:border-[#2D3260] dark:bg-[#0F1124]">
                <div className="text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">Lost Report Reference Number</div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="font-mono text-lg font-bold text-[#24265B] dark:text-white">{outcome.referenceNumber}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(outcome.referenceNumber).catch(() => null);
                      setCopiedRef(true);
                      setTimeout(() => setCopiedRef(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#41468B] hover:text-[#F08075] dark:text-[#C5C8E6]"
                  >
                    {copiedRef ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedRef ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>

              {outcome.possibleDuplicateWarning && (
                <div className="mt-4 flex items-start gap-2 rounded-lg border border-[#E8A34A]/50 bg-[#E8A34A]/10 p-3 text-xs">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#E8A34A]" />
                  <span>A similar Lost NIC report may already exist. Administrators may review it for duplication (no accusation of misuse).</span>
                </div>
              )}

              <div className="mt-4 rounded-lg border border-[#E6E4F0] bg-white p-4 text-xs space-y-1 dark:border-[#2D3260] dark:bg-[#0F1124]">
                <div><strong>Status:</strong> {outcome.status}</div>
                <div><strong>OCR Status:</strong> {outcome.ocrStatus}</div>
                <div><strong>Active Until:</strong> {formatShortDate(outcome.expiresAt)}</div>
                <div>
                  <strong>Potential Matches Detected:</strong>{' '}
                  {outcome.potentialMatchesFound > 0
                    ? `${outcome.potentialMatchesFound} potential match(es)! Check Search Potential Matches to submit a Recovery Claim.`
                    : 'None yet — automatic matching stays active.'}
                </div>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onOpenTrackRef(outcome.referenceNumber)}
                  className="rounded-lg bg-[#F08075] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E56B60]"
                >
                  Track This Report
                </button>
                {outcome.potentialMatchesFound > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('search')}
                    className="rounded-lg bg-[#24265B] px-5 py-2.5 text-sm font-semibold text-white"
                  >
                    Search & Claim Recovery
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#171A35] sm:text-3xl dark:text-white">
            Report Lost NIC (No Login Required)
          </h1>
          <p className="mt-1.5 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">
            Submit both front and back NIC images privately to enable OCR matching. Personal details and images are never displayed publicly.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('guest-track')}
          className="rounded-lg border border-[#E6E4F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#171A35] dark:text-white"
        >
          Track Existing Report
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-6 space-y-5 rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]"
      >
        {/* Privacy Notice before upload */}
        <label className="flex items-start gap-2.5 rounded-lg border border-[#41468B]/30 bg-[#F4F3FA] p-4 text-xs text-[#24265B] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#C5C8E6]">
          <input
            type="checkbox"
            checked={privacyAccepted}
            onChange={(e) => setPrivacyAccepted(e.target.checked)}
            className="mt-0.5 shrink-0"
          />
          <span>
            <strong>Privacy Notice:</strong> I understand this is an academic prototype using dummy/fictional test records. Uploaded front and back NIC images are stored privately outside public URLs and are never shown on public pages. Standard browsers cannot completely prevent screenshots.
          </span>
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">Contact Name *</label>
            <input
              type="text"
              required
              value={formState.fullName || ''}
              onChange={(e) => update('fullName', e.target.value)}
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">Contact Number *</label>
            <input
              type="tel"
              required
              value={formState.contactNumber || ''}
              onChange={(e) => update('contactNumber', e.target.value)}
              placeholder="Private — never shown publicly"
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">Email ({dict.common.optional})</label>
            <input
              type="email"
              value={formState.email || ''}
              onChange={(e) => update('email', e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">NIC Number ({dict.common.optional})</label>
            <input
              type="text"
              value={formState.nicNumber || ''}
              onChange={(e) => update('nicNumber', e.target.value)}
              placeholder="Fictional test NIC (e.g. 199654321098)"
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 font-mono text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">Lost Date *</label>
            <input
              type="date"
              required
              value={formState.dateLost || ''}
              onChange={(e) => update('dateLost', e.target.value)}
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">{dict.common.district} *</label>
            <select
              required
              value={formState.district || ''}
              onChange={(e) => update('district', e.target.value)}
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            >
              <option value="">Select district</option>
              {SRI_LANKA_DISTRICTS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">Lost Location *</label>
            <VoiceInputButton
              label={dict.common.voiceInput}
              onConfirmText={(txt) =>
                update('locationLost', formState.locationLost ? `${formState.locationLost} ${txt}` : txt)
              }
            />
          </div>
          <input
            type="text"
            required
            value={formState.locationLost || ''}
            onChange={(e) => update('locationLost', e.target.value)}
            placeholder="Approximate area where the NIC was lost"
            className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">Additional Description ({dict.common.optional})</label>
          <textarea
            rows={2}
            value={formState.description || ''}
            onChange={(e) => update('description', e.target.value)}
            placeholder="Optional context such as pouch colour or bus route"
            className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
          />
        </div>

        {/* Mandatory Front & Back images */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#171A35] dark:text-white">NIC Front Image *</label>
            <label className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed p-4 text-center text-xs ${
              privacyAccepted
                ? 'border-[#41468B]/40 bg-[#F4F3FA] text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#C5C8E6]'
                : 'border-[#E6E4F0] bg-[#F4F3FA]/60 text-[#74758C] opacity-70 dark:border-[#2D3260] dark:bg-[#0F1124]/60'
            }`}>
              <Upload className="h-5 w-5 text-[#F08075]" />
              <span className="font-medium truncate max-w-full">{frontName || 'Upload Front Image'}</span>
              <span className="text-[11px]">JPG or PNG, max 5 MB</span>
              <input type="file" disabled={!privacyAccepted} accept=".jpg,.jpeg,.png,image/jpeg,image/png" className="hidden" onChange={(e) => readImageFile(e, 'front')} />
            </label>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#171A35] dark:text-white">NIC Back Image *</label>
            <label className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed p-4 text-center text-xs ${
              privacyAccepted
                ? 'border-[#41468B]/40 bg-[#F4F3FA] text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#C5C8E6]'
                : 'border-[#E6E4F0] bg-[#F4F3FA]/60 text-[#74758C] opacity-70 dark:border-[#2D3260] dark:bg-[#0F1124]/60'
            }`}>
              <Upload className="h-5 w-5 text-[#F08075]" />
              <span className="font-medium truncate max-w-full">{backName || 'Upload Back Image'}</span>
              <span className="text-[11px]">JPG or PNG, max 5 MB</span>
              <input type="file" disabled={!privacyAccepted} accept=".jpg,.jpeg,.png,image/jpeg,image/png" className="hidden" onChange={(e) => readImageFile(e, 'back')} />
            </label>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">{dict.common.preferredLanguage}</label>
          <select
            value={formState.preferredLanguage || 'English'}
            onChange={(e) => update('preferredLanguage', e.target.value)}
            className="w-full max-w-xs rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
          >
            {TRANSLATION_LANGUAGES.map((l) => (
              <option key={l} value={l}>{l}</option>
            ))}
          </select>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-[#D9535D]/40 bg-[#D9535D]/10 px-4 py-3 text-sm text-[#171A35] dark:text-white">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9535D]" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <span className="text-xs text-[#74758C] dark:text-[#A6A9C7]">
            Don&apos;t have a copy of your NIC?{' '}
            <button type="button" onClick={() => onNavigate('register')} className="underline hover:text-[#F08075]">
              Register to report without images
            </button>
          </span>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F08075] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E56B60] disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? 'Validating & Running OCR…' : 'Submit Lost NIC Report'}
          </button>
        </div>
      </form>
    </section>
  );
}
