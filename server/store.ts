import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { isSqlConfigured, loadStoreFromPostgres, persistStoreToPostgres } from '../src/db/sync.ts';
import { hashPassword, maskEmail, normalizeNic } from './security.ts';
import type {
  AdminNotificationItem,
  AuditLogItem,
  EmailLogItem,
  FoundReport,
  HandoverLocation,
  LostReport,
  MatchConfidence,
  NotificationItem,
  PotentialMatch,
  ReportStatus,
  StoreDatabase,
  TrackingEvent,
  UserRecord,
} from './types.ts';

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'findback-data')
  : path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'findback-store.json');

export const REPORT_VALIDITY_DAYS = Math.max(
  14,
  parseInt(process.env.REPORT_VALIDITY_DAYS || '90', 10) || 90,
);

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

function addDaysIso(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

export function generateReference(prefix: 'L' | 'F' | 'M' | 'C'): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(1000, 9999);
  const tag = crypto.randomBytes(1).toString('hex').toUpperCase();
  return `FBSL-${prefix}-${year}-${suffix}${tag}`;
}

export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

const DEFAULT_LOCATIONS: HandoverLocation[] = [
  {
    id: 'loc-colombo-fort',
    name: 'Colombo Fort Handover Desk (Demo)',
    category: 'Police Station',
    address: 'No. 142 Olcott Mawatha, Colombo 01 (Fictional Academic Prototype Entry)',
    district: 'Colombo',
    lat: 6.9336,
    lng: 79.8501,
    contactDetails: '011-000-0101 (Demo)',
    acceptanceInfo: 'Accepts found NIC documents during weekday desk hours in this simulation.',
    isDemoAuthorized: true,
    hours: 'Mon–Sun, 08:00–20:00',
  },
  {
    id: 'loc-colombo-rail',
    name: 'Fort Railway Enquiry Counter (Demo)',
    category: 'Railway Station Master / Enquiry Office',
    address: 'Main Concourse East Wing, Colombo 01 (Fictional Academic Prototype Entry)',
    district: 'Colombo',
    lat: 6.9344,
    lng: 79.8508,
    contactDetails: '011-000-0102 (Demo)',
    acceptanceInfo: 'Simulated station master office approved to hold identity cards pending verification.',
    isDemoAuthorized: true,
    hours: 'Daily, 07:00–19:00',
  },
  {
    id: 'loc-kandy-central',
    name: 'Kandy Central Recovery Desk (Demo)',
    category: 'Police Station',
    address: 'No. 28 Dalada Veediya, Kandy (Fictional Academic Prototype Entry)',
    district: 'Kandy',
    lat: 7.2931,
    lng: 80.635,
    contactDetails: '081-000-0201 (Demo)',
    acceptanceInfo: 'Academic prototype authorized handover point for Kandy District.',
    isDemoAuthorized: true,
    hours: 'Mon–Sat, 08:30–18:00',
  },
  {
    id: 'loc-galle-main',
    name: 'Galle Station Master Office (Demo)',
    category: 'Railway Station Master / Enquiry Office',
    address: 'Main Terminal, Galle Town (Fictional Academic Prototype Entry)',
    district: 'Galle',
    lat: 6.0329,
    lng: 80.217,
    contactDetails: '091-000-0301 (Demo)',
    acceptanceInfo: 'Simulated formally confirmed drop-off point for Galle District.',
    isDemoAuthorized: true,
    hours: 'Daily, 07:30–19:30',
  },
  {
    id: 'loc-jaffna-hub',
    name: 'Jaffna District Recovery Centre (Demo)',
    category: 'Authorized Recovery Centre',
    address: 'Hospital Road, Jaffna (Fictional Academic Prototype Entry)',
    district: 'Jaffna',
    lat: 9.6615,
    lng: 80.0255,
    contactDetails: '021-000-0401 (Demo)',
    acceptanceInfo: 'Academic prototype trilingual support handover counter (EN / TA / SI).',
    isDemoAuthorized: true,
    hours: 'Mon–Fri, 08:30–16:30',
  },
  {
    id: 'loc-gampaha-desk',
    name: 'Gampaha Town Handover Desk (Demo)',
    category: 'Police Station',
    address: 'Colombo Road, Gampaha (Fictional Academic Prototype Entry)',
    district: 'Gampaha',
    lat: 7.0873,
    lng: 79.9929,
    contactDetails: '033-000-0501 (Demo)',
    acceptanceInfo: 'Simulated authorized desk accepting found identity cards.',
    isDemoAuthorized: true,
    hours: 'Mon–Sun, 08:00–18:00',
  },
  {
    id: 'loc-kurunegala-desk',
    name: 'Kurunegala Recovery Point (Demo)',
    category: 'Authorized Recovery Centre',
    address: 'Dambulla Road, Kurunegala (Fictional Academic Prototype Entry)',
    district: 'Kurunegala',
    lat: 7.4863,
    lng: 80.3623,
    contactDetails: '037-000-0601 (Demo)',
    acceptanceInfo: 'Fictional demo centre for North Western Province coordination.',
    isDemoAuthorized: true,
    hours: 'Mon–Fri, 09:00–17:00',
  },
];

function createSeedDatabase(): StoreDatabase {
  const now = new Date().toISOString();
  const earlier = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
  const demoOwnerId = 'user-demo-owner';
  const demoFinderId = 'user-demo-finder';

  const owner: UserRecord = {
    id: demoOwnerId,
    fullName: 'Nadeesha Perera (Demo Owner)',
    email: 'owner@demo.findback.lk',
    passwordHash: hashPassword('OwnerDemo#2026'),
    role: 'user',
    createdAt: earlier,
    closureRequested: false,
    preferences: {
      websiteLang: 'en',
      communicationLang: 'English',
      theme: 'light',
      textSize: 'normal',
      highContrast: false,
      simpleLanguageMode: false,
      inAppNotifications: true,
      emailNotifications: true,
    },
  };

  const finder: UserRecord = {
    id: demoFinderId,
    fullName: 'Arjun Selvam (Demo Finder)',
    email: 'finder@demo.findback.lk',
    passwordHash: hashPassword('FinderDemo#2026'),
    role: 'user',
    createdAt: earlier,
    closureRequested: false,
    preferences: {
      websiteLang: 'ta',
      communicationLang: 'Tamil',
      theme: 'light',
      textSize: 'normal',
      highContrast: false,
      simpleLanguageMode: false,
      inAppNotifications: true,
      emailNotifications: true,
    },
  };

  const lost1: LostReport = {
    id: 'lost-seed-1',
    referenceNumber: 'FBSL-L-2026-1001A',
    userId: demoOwnerId,
    fullName: 'Nadeesha Perera',
    nicNumber: '199654321098',
    dateOfBirth: '1996-05-14',
    dateLost: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    locationLost: 'Colombo Fort Bus Stand (near Platform 3)',
    district: 'Colombo',
    description: 'Black slim cardholder dropped while boarding the morning bus.',
    preferredLanguage: 'English',
    contactInfo: 'In-app controlled messaging only',
    urgency: 'urgent',
    urgencyReason: 'Needed for upcoming university examination registration.',
    desiredTimeframe: 'Within 5 days',
    stage2UrgencyActive: true,
    status: 'Potential Match Found',
    createdAt: earlier,
    updatedAt: now,
    expiresAt: addDaysIso(REPORT_VALIDITY_DAYS),
    renewalCount: 0,
  };

  const found1: FoundReport = {
    id: 'found-seed-1',
    referenceNumber: 'FBSL-F-2026-2001B',
    userId: demoFinderId,
    foundDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    foundLocation: 'Colombo Fort Railway Walkway',
    district: 'Colombo',
    additionalInfo: 'Found inside a dark wallet sleeve near the pedestrian bridge. (Academic fictional sample)',
    frontDocId: 'doc-seed-front-1',
    backDocId: 'doc-seed-back-1',
    finderContactInfo: 'Available weekdays after 17:30 via platform messaging',
    preferredLanguage: 'Tamil',
    handoverAvailability: 'Weekdays after 17:30, Saturday morning',
    handoverPreference: 'Authorized handover desk in Colombo Fort',
    ocrStatus: 'OCR Completed',
    ocrResultId: 'ocr-seed-1',
    status: 'Potential Match Found',
    createdAt: earlier,
    updatedAt: now,
    expiresAt: addDaysIso(REPORT_VALIDITY_DAYS),
    renewalCount: 0,
  };

  const match1: PotentialMatch = {
    id: 'match-seed-1',
    referenceNumber: 'FBSL-M-2026-3001C',
    lostReportId: lost1.id,
    foundReportId: found1.id,
    confidence: 'High',
    matchedFields: ['NIC Number (exact)', 'Full Name (token match)', 'Date of Birth (exact)', 'District (Colombo)'],
    explanation: 'Extracted fictional OCR fields aligned across NIC number, name, date of birth, and district. Manual identity verification is still required.',
    stage2UrgentActive: true,
    finderResponse: 'pending',
    finderResponseNote: '',
    status: 'Active',
    createdAt: now,
    updatedAt: now,
  };

  return {
    users: [owner, finder],
    lostReports: [lost1],
    foundReports: [found1],
    documents: [],
    ocrResults: [
      {
        id: 'ocr-seed-1',
        reportId: found1.id,
        documentId: 'doc-seed-front-1',
        status: 'OCR Completed',
        extractedText: 'FICTIONAL SAMPLE NIC · Name: Nadeesha Perera · NIC: 199654321098 · DOB: 1996-05-14',
        fields: {
          nicNumber: '199654321098',
          fullName: 'Nadeesha Perera',
          dateOfBirth: '1996-05-14',
          detectedLanguage: 'English',
        },
        warnings: ['Fictional academic prototype sample record for demonstrating OCR-to-match workflow.'],
        processedAt: earlier,
      },
    ],
    drafts: [
      {
        id: 'draft-seed-1',
        userId: demoOwnerId,
        type: 'lost',
        data: {
          fullName: 'Kasun Jayawardena (Draft Sample)',
          district: 'Kandy',
          locationLost: 'Peradeniya Road bus stop',
          urgency: 'normal',
        },
        updatedAt: earlier,
      },
    ],
    matches: [match1],
    claims: [],
    handoverLocations: DEFAULT_LOCATIONS,
    handovers: [],
    messages: [
      {
        id: 'msg-seed-1',
        matchId: match1.id,
        senderUserId: demoFinderId,
        senderRole: 'finder',
        templateType: 'availability_update',
        originalText: 'நான் வார நாட்களில் மாலை 5:30 மணிக்குப் பிறகு கொழும்பு கோட்டை மையத்தில் ஒப்படைக்க முடியும்.',
        originalLang: 'Tamil',
        translatedText: 'I can hand it over at the Colombo Fort centre on weekdays after 5:30 PM.',
        targetLang: 'English',
        createdAt: now,
      },
    ],
    notifications: [
      {
        id: 'notif-seed-1',
        userId: demoOwnerId,
        category: 'urgent',
        title: 'Urgent Potential Match Identified',
        message: 'Stage 2 priority coordination is now active for FBSL-L-2026-1001A. Match reference FBSL-M-2026-3001C is ready for your recovery claim.',
        relatedRef: match1.referenceNumber,
        relatedRoute: 'matches',
        read: false,
        createdAt: now,
      },
      {
        id: 'notif-seed-2',
        userId: demoFinderId,
        category: 'urgent',
        title: 'Priority Coordination Request',
        message: 'A lost report matching FBSL-F-2026-2001B was marked urgent by the Owner. Please review your flexible handover options when convenient.',
        relatedRef: match1.referenceNumber,
        relatedRoute: 'matches',
        read: false,
        createdAt: now,
      },
    ],
    emailLogs: [
      {
        id: 'email-seed-1',
        recipientUserId: demoOwnerId,
        recipientMasked: maskEmail(owner.email),
        subject: 'Potential Match Found — FBSL-M-2026-3001C',
        relatedRef: match1.referenceNumber,
        language: 'English',
        status: 'Not Configured',
        reason: 'SMTP server credentials are not configured in the server environment. In-app notification delivered.',
        createdAt: now,
      },
    ],
    trackingEvents: [
      {
        id: 'trk-1',
        reportId: lost1.id,
        stage: 'Report Submitted',
        title: 'Lost NIC Report Submitted',
        detail: 'Saved with urgency preference "Urgent" (Stage 1: no priority alert sent until match found).',
        createdAt: earlier,
      },
      {
        id: 'trk-2',
        reportId: lost1.id,
        stage: 'Searching for Potential Matches',
        title: 'Automated Matching Enabled',
        detail: 'Monitoring incoming Found NIC reports across districts.',
        createdAt: earlier,
      },
      {
        id: 'trk-3',
        reportId: lost1.id,
        stage: 'Potential Match Found',
        title: 'High-Confidence Potential Match (Stage 2 Urgent Active)',
        detail: `Connected to match reference ${match1.referenceNumber}. Owner can submit a recovery claim.`,
        createdAt: now,
      },
      {
        id: 'trk-4',
        reportId: found1.id,
        stage: 'Report Submitted',
        title: 'Found NIC Report Submitted',
        detail: 'Front and back document records stored securely.',
        createdAt: earlier,
      },
      {
        id: 'trk-5',
        reportId: found1.id,
        stage: 'OCR Processing',
        title: 'OCR Extraction Completed',
        detail: 'Fictional sample fields extracted safely for matching.',
        createdAt: earlier,
      },
      {
        id: 'trk-6',
        reportId: found1.id,
        stage: 'Potential Match Found',
        title: 'Potential Match Connected',
        detail: `Match ${match1.referenceNumber} created. Finder response requested.`,
        createdAt: now,
      },
    ],
    supportRequests: [
      {
        id: 'sup-seed-1',
        userId: demoOwnerId,
        category: 'technical',
        subject: 'Sample Technical Note — Tamil OCR test',
        message: 'Testing blurry photocopy warning flow in academic prototype.',
        status: 'Open',
        createdAt: earlier,
      },
    ],
    suspiciousReports: [],
    auditLogs: [
      {
        id: 'aud-seed-1',
        actorId: 'system',
        actorRole: 'system',
        action: 'SEED_PROTOTYPE',
        detail: 'Initialized fictional academic prototype database (no real identity data).',
        createdAt: earlier,
      },
    ],
    translationCallCount: 0,
  };
}

let cachedDb: StoreDatabase | null = null;
let sqlHydrated = false;
let hydrationPromise: Promise<StoreDatabase> | null = null;
let persistQueued = false;
let persistInFlight: Promise<void> | null = null;

function ensureDefaults(store: StoreDatabase): StoreDatabase {
  if (!store.adminNotifications) store.adminNotifications = [];
  if (!store.adminPasswordResets) store.adminPasswordResets = [];
  if (!store.appSettings) store.appSettings = { reportExpiryDays: REPORT_VALIDITY_DAYS };
  return store;
}

function writeDiskMirror(store: StoreDatabase): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    if (process.env.VERCEL) {
      console.warn('Skipping local disk mirror on serverless runtime:', err);
      return;
    }
    throw err;
  }
}

function loadLocalOrSeed(): StoreDatabase {
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      return ensureDefaults(JSON.parse(raw) as StoreDatabase);
    } catch {
      // Fallback to fresh seed if corrupted
    }
  }
  const seeded = ensureDefaults(createSeedDatabase());
  writeDiskMirror(seeded);
  return seeded;
}

export async function ensureDbHydrated(): Promise<StoreDatabase> {
  if (!isSqlConfigured()) {
    return getDb();
  }
  if (sqlHydrated && cachedDb) {
    return cachedDb;
  }
  if (!hydrationPromise) {
    hydrationPromise = (async () => {
      const remote = await loadStoreFromPostgres();
      if (remote) {
        cachedDb = ensureDefaults(remote);
        writeDiskMirror(cachedDb);
        sqlHydrated = true;
        return cachedDb;
      }
      const initial = loadLocalOrSeed();
      await persistStoreToPostgres(initial);
      cachedDb = initial;
      sqlHydrated = true;
      return cachedDb;
    })().catch((err) => {
      hydrationPromise = null;
      throw err;
    });
  }
  return hydrationPromise;
}

function schedulePostgresPersist(): void {
  if (!isSqlConfigured() || !sqlHydrated || !cachedDb) return;
  if (persistInFlight) {
    persistQueued = true;
    return;
  }
  const snapshot = cachedDb;
  persistInFlight = persistStoreToPostgres(snapshot)
    .catch((err) => {
      console.error('Background PostgreSQL persistence failed:', err);
    })
    .finally(() => {
      persistInFlight = null;
      if (persistQueued) {
        persistQueued = false;
        schedulePostgresPersist();
      }
    });
}

export async function flushPostgresPersist(): Promise<void> {
  if (!isSqlConfigured() || !sqlHydrated || !cachedDb) return;
  if (persistInFlight) {
    await persistInFlight;
  }
  await persistStoreToPostgres(cachedDb);
}

export function getDb(): StoreDatabase {
  if (cachedDb) return cachedDb;
  cachedDb = loadLocalOrSeed();
  return cachedDb;
}

export function getReportExpiryDays(): number {
  const db = getDb();
  const days = db.appSettings?.reportExpiryDays;
  return typeof days === 'number' && days >= 7 && days <= 365 ? days : REPORT_VALIDITY_DAYS;
}

export function addAdminNotification(
  category: AdminNotificationItem['category'],
  title: string,
  message: string,
  relatedRef?: string,
): void {
  const db = getDb();
  if (!db.adminNotifications) db.adminNotifications = [];
  db.adminNotifications.unshift({
    id: crypto.randomUUID(),
    category,
    title,
    message,
    relatedRef,
    read: false,
    createdAt: new Date().toISOString(),
  });
  if (db.adminNotifications.length > 200) {
    db.adminNotifications = db.adminNotifications.slice(0, 200);
  }
}

export function saveDb(): void {
  if (!cachedDb) return;
  writeDiskMirror(cachedDb);
  schedulePostgresPersist();
}

export function addAuditLog(entry: Omit<AuditLogItem, 'id' | 'createdAt'>): void {
  const db = getDb();
  db.auditLogs.unshift({
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    ...entry,
  });
  if (db.auditLogs.length > 400) db.auditLogs.length = 400;
}

export function addTrackingEvent(
  reportId: string,
  stage: ReportStatus,
  title: string,
  detail: string,
): void {
  const db = getDb();
  const ev: TrackingEvent = {
    id: crypto.randomUUID(),
    reportId,
    stage,
    title,
    detail,
    createdAt: new Date().toISOString(),
  };
  db.trackingEvents.push(ev);
}

export function notifyUser(
  userId: string,
  category: NotificationItem['category'],
  title: string,
  message: string,
  relatedRef?: string,
  relatedRoute?: string,
  emailSubject?: string,
): void {
  const db = getDb();
  const user = db.users.find((u) => u.id === userId);
  if (!user) return;
  if (user.preferences.inAppNotifications) {
    db.notifications.unshift({
      id: crypto.randomUUID(),
      userId,
      category,
      title,
      message,
      relatedRef,
      relatedRoute,
      read: false,
      createdAt: new Date().toISOString(),
    });
  }

  // Record accurate email log (NEVER fake delivery when SMTP is absent)
  if (emailSubject && user.preferences.emailNotifications) {
    const configured = isSmtpConfigured();
    const log: EmailLogItem = {
      id: crypto.randomUUID(),
      recipientUserId: userId,
      recipientMasked: maskEmail(user.email),
      subject: emailSubject,
      relatedRef,
      language: user.preferences.communicationLang || 'English',
      status: configured ? 'Pending' : 'Not Configured',
      reason: configured
        ? 'Queued for SMTP dispatch (acceptance does not imply inbox delivery).'
        : 'SMTP server is not configured. In-app notification was recorded.',
      createdAt: new Date().toISOString(),
    };
    db.emailLogs.unshift(log);
  }
}

export function notifyGuestFinder(
  found: FoundReport,
  category: 'match' | 'urgent' | 'claim' | 'handover' | 'report',
  title: string,
  message: string,
  relatedRef?: string,
  emailSubject?: string,
): void {
  const db = getDb();
  if (!found.guestNotifications) found.guestNotifications = [];
  found.guestNotifications.unshift({
    id: crypto.randomUUID(),
    category,
    title,
    message,
    relatedRef,
    read: false,
    createdAt: new Date().toISOString(),
  });
  if (emailSubject && found.guestEmail) {
    const configured = isSmtpConfigured();
    db.emailLogs.unshift({
      id: crypto.randomUUID(),
      recipientUserId: found.id,
      recipientMasked: maskEmail(found.guestEmail),
      subject: emailSubject,
      relatedRef,
      language: found.preferredLanguage || 'English',
      status: configured ? 'Pending' : 'Not Configured',
      reason: configured
        ? 'Queued for guest Finder SMTP dispatch.'
        : 'SMTP server is not configured. Notification saved inside secure guest tracking.',
      createdAt: new Date().toISOString(),
    });
  }
}

function tokenizeName(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

export function evaluateMatch(
  lost: LostReport,
  found: FoundReport,
  extractedFields: { nicNumber?: string; fullName?: string; dateOfBirth?: string },
): { confidence: MatchConfidence; matchedFields: string[]; explanation: string } | null {
  const matchedFields: string[] = [];
  let weight = 0;

  const lostNic = normalizeNic(lost.nicNumber);
  const foundNic = normalizeNic(extractedFields.nicNumber || '');

  if (lostNic && foundNic) {
    if (lostNic === foundNic) {
      matchedFields.push('NIC Number (exact)');
      weight += 6;
    } else if (lostNic.slice(-6) === foundNic.slice(-6) && lostNic.length >= 6) {
      matchedFields.push('NIC Number (partial ending match)');
      weight += 3;
    }
  }

  if (lost.fullName && extractedFields.fullName) {
    const a = tokenizeName(lost.fullName);
    const b = new Set(tokenizeName(extractedFields.fullName));
    const overlap = a.filter((tok) => b.has(tok));
    if (overlap.length >= 2 || (a.length === 1 && overlap.length === 1)) {
      matchedFields.push(`Full Name (${overlap.length} token${overlap.length > 1 ? 's' : ''} matched)`);
      weight += 4;
    } else if (overlap.length === 1) {
      matchedFields.push('Full Name (partial match)');
      weight += 2;
    }
  }

  if (lost.dateOfBirth && extractedFields.dateOfBirth) {
    if (lost.dateOfBirth.trim() === extractedFields.dateOfBirth.trim()) {
      matchedFields.push('Date of Birth (exact)');
      weight += 3;
    }
  }

  if (lost.district && found.district && lost.district.toLowerCase() === found.district.toLowerCase()) {
    matchedFields.push(`District (${lost.district})`);
    weight += 1;
  }

  // Require at least one identity signal beyond district alone
  const hasIdentitySignal = matchedFields.some((f) => !f.startsWith('District'));
  if (!hasIdentitySignal || weight < 2) {
    return null;
  }

  const confidence: MatchConfidence = weight >= 7 ? 'High' : weight >= 4 ? 'Medium' : 'Low';
  return {
    confidence,
    matchedFields,
    explanation:
      'Calculated from actual field comparisons between the Lost report and extracted Found report fields. Automated similarity is never proof of identity.',
  };
}

/**
 * Runs matching across active Lost reports when a Found report is created/OCR'd,
 * OR across active Found reports when a Lost report is created.
 * Activates Two-Stage Urgency ONLY when a potential match is created.
 */
export function runAutoMatchingForLost(lost: LostReport): PotentialMatch[] {
  const db = getDb();
  if (lost.status === 'Closed' || lost.status === 'Archived' || lost.status === 'Expired' || lost.status === 'Recovery Completed') {
    return [];
  }
  const created: PotentialMatch[] = [];

  for (const found of db.foundReports) {
    if (found.userId === lost.userId) continue;
    if (found.status === 'Closed' || found.status === 'Archived' || found.status === 'Expired' || found.status === 'Recovery Completed') continue;
    const alreadyExists = db.matches.some(
      (m) => m.lostReportId === lost.id && m.foundReportId === found.id && m.status !== 'Cancelled',
    );
    if (alreadyExists) continue;

    const ocr = found.ocrResultId ? db.ocrResults.find((o) => o.id === found.ocrResultId) : undefined;
    const fields = ocr?.fields || {};
    const evalResult = evaluateMatch(lost, found, fields);
    if (!evalResult) continue;

    const match = createMatchRecord(lost, found, evalResult.confidence, evalResult.matchedFields, evalResult.explanation);
    created.push(match);
  }
  return created;
}

export function runAutoMatchingForFound(found: FoundReport): PotentialMatch[] {
  const db = getDb();
  if (found.status === 'Closed' || found.status === 'Archived' || found.status === 'Expired' || found.status === 'Recovery Completed') {
    return [];
  }
  const ocr = found.ocrResultId ? db.ocrResults.find((o) => o.id === found.ocrResultId) : undefined;
  const fields = ocr?.fields || {};
  const created: PotentialMatch[] = [];

  for (const lost of db.lostReports) {
    if (lost.userId === found.userId) continue;
    if (lost.status === 'Closed' || lost.status === 'Archived' || lost.status === 'Expired' || lost.status === 'Recovery Completed') continue;
    const alreadyExists = db.matches.some(
      (m) => m.lostReportId === lost.id && m.foundReportId === found.id && m.status !== 'Cancelled',
    );
    if (alreadyExists) continue;

    const evalResult = evaluateMatch(lost, found, fields);
    if (!evalResult) continue;

    const match = createMatchRecord(lost, found, evalResult.confidence, evalResult.matchedFields, evalResult.explanation);
    created.push(match);
  }
  return created;
}

function createMatchRecord(
  lost: LostReport,
  found: FoundReport,
  confidence: MatchConfidence,
  matchedFields: string[],
  explanation: string,
): PotentialMatch {
  const db = getDb();
  const now = new Date().toISOString();
  const isUrgentStage2 = lost.urgency === 'urgent';

  const match: PotentialMatch = {
    id: crypto.randomUUID(),
    referenceNumber: generateReference('M'),
    lostReportId: lost.id,
    foundReportId: found.id,
    confidence,
    matchedFields,
    explanation,
    stage2UrgentActive: isUrgentStage2,
    finderResponse: 'pending',
    finderResponseNote: '',
    status: 'Active',
    createdAt: now,
    updatedAt: now,
  };
  db.matches.unshift(match);

  if (isUrgentStage2) {
    lost.stage2UrgencyActive = true;
  }
  if (lost.status === 'Report Submitted' || lost.status === 'Searching for Potential Matches') {
    lost.status = 'Potential Match Found';
  }
  lost.updatedAt = now;

  if (
    found.status === 'Report Submitted' ||
    found.status === 'OCR Processing' ||
    found.status === 'Searching for Potential Matches'
  ) {
    found.status = 'Potential Match Found';
  }
  found.updatedAt = now;

  addTrackingEvent(
    lost.id,
    'Potential Match Found',
    isUrgentStage2 ? 'Urgent Potential Match Found (Stage 2 Active)' : 'Potential Match Found',
    `Match ${match.referenceNumber} (${confidence} confidence) linked for review. Identity verification is still required.`,
  );
  addTrackingEvent(
    found.id,
    'Potential Match Found',
    isUrgentStage2 ? 'Priority Coordination Match Found' : 'Potential Match Found',
    `Match ${match.referenceNumber} created. Finder response requested.`,
  );

  notifyUser(
    lost.userId,
    isUrgentStage2 ? 'urgent' : 'match',
    isUrgentStage2 ? 'Urgent Potential Match Found' : 'Potential Match Found',
    isUrgentStage2
      ? `Stage 2 priority coordination is now active for ${lost.referenceNumber}. Match ${match.referenceNumber} (${confidence} confidence) is ready for your claim.`
      : `A potential match (${match.referenceNumber}, ${confidence} confidence) was identified for ${lost.referenceNumber}.`,
    match.referenceNumber,
    'matches',
    `${isUrgentStage2 ? '[Urgent] ' : ''}Potential Match Found — ${match.referenceNumber}`,
  );

  if (found.isGuestReport) {
    notifyGuestFinder(
      found,
      isUrgentStage2 ? 'urgent' : 'match',
      isUrgentStage2 ? 'Urgent Potential Match — Flexible Handover Requested' : 'Potential Match Found',
      isUrgentStage2
        ? `A matching Lost report (${lost.referenceNumber}) was marked urgent by its Owner. Open your secure tracking link to coordinate the earliest mutually convenient handover.`
        : `A potential match (${match.referenceNumber}) was identified for your Found report ${found.referenceNumber}.`,
      match.referenceNumber,
      `${isUrgentStage2 ? '[Priority] ' : ''}Potential Match for ${found.referenceNumber}`,
    );
  } else {
    notifyUser(
      found.userId,
      isUrgentStage2 ? 'urgent' : 'match',
      isUrgentStage2 ? 'Urgent Potential Match — Flexible Handover Requested' : 'Potential Match Found',
      isUrgentStage2
        ? `A matching Lost report (${lost.referenceNumber}) was marked urgent by its Owner. Please coordinate the earliest mutually convenient handover without rushing unsafe transfers.`
        : `A potential match (${match.referenceNumber}) was identified for your Found report ${found.referenceNumber}.`,
      match.referenceNumber,
      'matches',
      `${isUrgentStage2 ? '[Priority] ' : ''}Potential Match for ${found.referenceNumber}`,
    );
  }

  addAuditLog({
    actorId: 'system',
    actorRole: 'system',
    action: 'AUTO_MATCH_CREATED',
    targetRef: match.referenceNumber,
    detail: `Matched ${lost.referenceNumber} with ${found.referenceNumber} (${confidence}, urgentStage2=${isUrgentStage2}).`,
  });

  return match;
}

export function detectDuplicateLost(
  userId: string,
  nicNumber: string,
  fullName: string,
  district: string,
  dateLost: string,
): LostReport | null {
  const db = getDb();
  const normNic = normalizeNic(nicNumber);
  const normName = fullName.trim().toLowerCase();

  return (
    db.lostReports.find((r) => {
      if (r.status === 'Closed' || r.status === 'Archived' || r.status === 'Expired') return false;
      if (normNic && normalizeNic(r.nicNumber) === normNic) return true;
      if (
        r.userId === userId &&
        normName &&
        r.fullName.trim().toLowerCase() === normName &&
        r.district === district &&
        r.dateLost === dateLost
      ) {
        return true;
      }
      return false;
    }) || null
  );
}

export function detectDuplicateFound(
  userId: string,
  district: string,
  foundDate: string,
  foundLocation: string,
): FoundReport | null {
  const db = getDb();
  const loc = foundLocation.trim().toLowerCase();
  return (
    db.foundReports.find((r) => {
      if (r.status === 'Closed' || r.status === 'Archived' || r.status === 'Expired') return false;
      return (
        r.userId === userId &&
        r.district === district &&
        r.foundDate === foundDate &&
        r.foundLocation.trim().toLowerCase() === loc
      );
    }) || null
  );
}

export function toPublicUser(user: UserRecord) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
    closureRequested: user.closureRequested,
    preferences: user.preferences,
  };
}
