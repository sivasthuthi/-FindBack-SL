export type WebsiteLang = 'en' | 'ta' | 'si';
export type TextSize = 'normal' | 'large' | 'xlarge';
export type ThemeMode = 'light' | 'dark';

export interface UserPreferences {
  websiteLang: WebsiteLang;
  communicationLang: string;
  theme: ThemeMode;
  textSize: TextSize;
  highContrast: boolean;
  simpleLanguageMode: boolean;
  inAppNotifications: boolean;
  emailNotifications: boolean;
}

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: 'user' | 'admin';
  createdAt: string;
  closureRequested: boolean;
  preferences: UserPreferences;
}

export interface HandoverLocation {
  id: string;
  name: string;
  category: 'Police Station' | 'Railway Station Master / Enquiry Office' | 'Authorized Recovery Centre';
  address: string;
  district: string;
  lat: number;
  lng: number;
  contactDetails: string;
  acceptanceInfo: string;
  isDemoAuthorized: boolean;
  hours: string;
  distanceKm?: number | null;
}

export interface LostReportItem {
  id: string;
  referenceNumber: string;
  fullName: string;
  nicNumberMasked: string;
  dateOfBirth: string;
  dateLost: string;
  locationLost: string;
  district: string;
  description: string;
  preferredLanguage: string;
  urgency: 'normal' | 'urgent';
  urgencyReason: string;
  desiredTimeframe: string;
  stage2UrgencyActive: boolean;
  status: string;
  createdAt: string;
  expiresAt: string;
  renewalCount: number;
  closureReason?: string;
}

export interface FoundReportItem {
  id: string;
  referenceNumber: string;
  foundDate: string;
  foundLocation: string;
  district: string;
  additionalInfo: string;
  preferredLanguage: string;
  handoverAvailability: string;
  handoverPreference: string;
  ocrStatus: string;
  ocrWarnings?: string[];
  status: string;
  createdAt: string;
  expiresAt: string;
  renewalCount: number;
  closureReason?: string;
}

export interface DraftItem {
  id: string;
  type: 'lost' | 'found';
  data: Record<string, string>;
  updatedAt: string;
}

export interface EnrichedMatch {
  id: string;
  referenceNumber: string;
  lostReportId: string;
  foundReportId: string;
  confidence: 'High' | 'Medium' | 'Low';
  matchedFields: string[];
  explanation: string;
  stage2UrgentActive: boolean;
  finderResponse:
    | 'pending'
    | 'can_handover_personally'
    | 'cannot_handover_personally'
    | 'need_more_time'
    | 'not_correct_match';
  finderResponseNote: string;
  status: string;
  createdAt: string;
  viewerRole: 'owner' | 'finder';
  counterpartLanguage: string;
  lostSummary: {
    referenceNumber: string;
    district: string;
    dateLost: string;
    urgency: 'normal' | 'urgent';
    urgencyReason: string;
    desiredTimeframe: string;
    preferredLanguage: string;
    nicMasked: string;
  } | null;
  foundSummary: {
    referenceNumber: string;
    district: string;
    foundDate: string;
    handoverAvailability: string;
    handoverPreference: string;
    preferredLanguage: string;
    ocrStatus: string;
  } | null;
  claim: {
    id: string;
    referenceNumber: string;
    status: string;
    statusNote: string;
    createdAt: string;
  } | null;
  handover: {
    id: string;
    locationId: string;
    locationName: string;
    preferredDate: string;
    preferredTime: string;
    alternativeDateTime: string;
    method: 'personal' | 'authorized_alternative';
    notes: string;
    status: string;
  } | null;
}

export interface ControlledMessageItem {
  id: string;
  matchId: string;
  senderUserId: string;
  senderRole: 'owner' | 'finder' | 'admin';
  templateType: string;
  originalText: string;
  originalLang: string;
  translatedText?: string;
  targetLang?: string;
  translationCorrected?: boolean;
  redactedWarning?: boolean;
  createdAt: string;
}

export interface ClaimItem {
  id: string;
  referenceNumber: string;
  matchId: string;
  lostReportId: string;
  lostRef?: string;
  matchRef?: string;
  supportingInfo: string;
  additionalEvidence: string;
  status: string;
  statusNote: string;
  publicInstruction?: string;
  decisionAt?: string;
  simulatedVerificationLabel: string;
  createdAt: string;
  updatedAt: string;
  claimHistory?: Array<{ status: string; message: string; createdAt: string }>;
}

export interface ClaimTrackingResponse {
  referenceNumber: string;
  createdAt: string;
  updatedAt: string;
  decisionAt?: string;
  status: string;
  publicInstruction: string;
  history: Array<{ status: string; message: string; createdAt: string }>;
  simulatedVerificationLabel: string;
}

export interface NotificationItem {
  id: string;
  category: 'match' | 'urgent' | 'claim' | 'handover' | 'report' | 'system';
  title: string;
  message: string;
  relatedRef?: string;
  relatedRoute?: string;
  read: boolean;
  createdAt: string;
}

export interface TrackingResponse {
  reportType: 'lost' | 'found';
  report: {
    id: string;
    referenceNumber: string;
    district: string;
    status: string;
    createdAt: string;
    expiresAt: string;
    urgency?: 'normal' | 'urgent';
    stage2UrgencyActive?: boolean;
    ocrStatus?: string;
    closureReason?: string;
  };
  events: Array<{
    id: string;
    stage: string;
    title: string;
    detail: string;
    createdAt: string;
  }>;
  relatedNotifications: NotificationItem[];
}

export const SRI_LANKA_DISTRICTS = [
  'Colombo',
  'Gampaha',
  'Kalutara',
  'Kandy',
  'Matale',
  'Nuwara Eliya',
  'Galle',
  'Matara',
  'Hambantota',
  'Jaffna',
  'Kilinochchi',
  'Mannar',
  'Vavuniya',
  'Mullaitivu',
  'Batticaloa',
  'Ampara',
  'Trincomalee',
  'Kurunegala',
  'Puttalam',
  'Anuradhapura',
  'Polonnaruwa',
  'Badulla',
  'Monaragala',
  'Ratnapura',
  'Kegalle',
];

export const SPOKEN_LANGUAGES = [
  { code: 'auto', label: 'Auto-detect (browser default)' },
  { code: 'en-US', label: 'English' },
  { code: 'ta-LK', label: 'Tamil (தமிழ்)' },
  { code: 'si-LK', label: 'Sinhala (සිංහල)' },
  { code: 'hi-IN', label: 'Hindi (हिन्दी)' },
  { code: 'ar-SA', label: 'Arabic (العربية)' },
  { code: 'ur-PK', label: 'Urdu (اردو)' },
  { code: 'fr-FR', label: 'French (Français)' },
  { code: 'de-DE', label: 'German (Deutsch)' },
  { code: 'es-ES', label: 'Spanish (Español)' },
  { code: 'zh-CN', label: 'Mandarin Chinese (中文)' },
  { code: 'ja-JP', label: 'Japanese (日本語)' },
  { code: 'ko-KR', label: 'Korean (한국어)' },
  { code: 'ms-MY', label: 'Malay (Bahasa Melayu)' },
  { code: 'pt-BR', label: 'Portuguese (Português)' },
  { code: 'ru-RU', label: 'Russian (Русский)' },
  { code: 'it-IT', label: 'Italian (Italiano)' },
  { code: 'nl-NL', label: 'Dutch (Nederlands)' },
];

export const TRANSLATION_LANGUAGES = [
  'English',
  'Tamil',
  'Sinhala',
  'Hindi',
  'Arabic',
  'Urdu',
  'French',
  'German',
  'Spanish',
  'Mandarin Chinese',
  'Japanese',
  'Korean',
  'Malay',
  'Portuguese',
  'Russian',
  'Italian',
];

export function formatShortDate(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
