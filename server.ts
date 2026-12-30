import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { runNicOcrWithGemini, translateWithGemini } from './server/gemini.ts';
import {
  checkAdminLockout,
  checkRateLimit,
  clearAdminLoginFailures,
  createGuestTrackingToken,
  createSession,
  extractBearerToken,
  getSession,
  hashGuestTrackingToken,
  hashPassword,
  haversineKm,
  isValidSriLankanNic,
  maskNic,
  normalizeNic,
  recordAdminLoginFailure,
  redactSensitiveMessageData,
  resolvePrivateUpload,
  revokeOtherAdminSessions,
  revokeSession,
  safeCompareSecret,
  sanitizeText,
  validateAndSaveImage,
  verifyGuestTrackingToken,
  verifyPassword,
  type ActiveSession,
} from './server/security.ts';
import {
  addAdminNotification,
  addAuditLog,
  addTrackingEvent,
  detectDuplicateFound,
  detectDuplicateLost,
  ensureDbHydrated,
  flushPostgresPersist,
  getDb,
  getReportExpiryDays,
  isSmtpConfigured,
  notifyGuestFinder,
  notifyUser,
  REPORT_VALIDITY_DAYS,
  runAutoMatchingForFound,
  runAutoMatchingForLost,
  saveDb,
  generateReference,
  SRI_LANKA_DISTRICTS,
  toPublicUser,
} from './server/store.ts';
import { getLostReportsForFirebaseUid, getOrCreateUser } from './src/db/users.ts';
import { requireAuth as requireFirebaseAuth, type AuthRequest as FirebaseAuthRequest } from './src/middleware/auth.ts';
import type {
  ClaimRecord,
  ClaimStatus,
  ControlledMessage,
  FinderResponseOption,
  FoundReport,
  HandoverLocation,
  HandoverRequest,
  LostReport,
  OcrResult,
  ReportDraft,
  SupportRequest,
  SuspiciousActivityReport,
  UploadedDocument,
  UserRecord,
  WebsiteLang,
} from './server/types.ts';

interface AuthedRequest extends Request {
  session?: ActiveSession;
  currentUser?: UserRecord;
}

const PORT = 3000;
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '16mb' }));

// Security headers (iframe-friendly, no X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Lazy Cloud SQL PostgreSQL hydration on incoming API requests (no eager startup probe)
app.use('/api', async (req, res, next) => {
  if (req.path === '/health') {
    next();
    return;
  }
  try {
    await ensureDbHydrated();
    next();
  } catch (error) {
    console.error('Database hydration failed:', error);
    res.status(500).json({ error: 'Database query failed. Please try again later.' });
  }
});

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req.headers.authorization);
  const session = getSession(token);
  if (!session) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const db = getDb();
  if (session.role === 'admin') {
    req.session = session;
    req.currentUser = {
      id: 'admin-console',
      fullName: 'System Administrator',
      email: 'admin@internal',
      passwordHash: '',
      role: 'admin',
      createdAt: new Date().toISOString(),
      closureRequested: false,
      preferences: {
        websiteLang: 'en',
        communicationLang: 'English',
        theme: 'light',
        textSize: 'normal',
        highContrast: false,
        simpleLanguageMode: false,
        inAppNotifications: true,
        emailNotifications: false,
      },
    };
    next();
    return;
  }
  const user = db.users.find((u) => u.id === session.userId);
  if (!user) {
    revokeSession(token);
    res.status(401).json({ error: 'Session is no longer valid.' });
    return;
  }
  req.session = session;
  req.currentUser = user;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (req.session?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator authorization required.' });
      return;
    }
    next();
  });
}

function clientIpKey(req: Request, scope: string): string {
  const fwd = req.headers['x-forwarded-for'];
  const ip = (Array.isArray(fwd) ? fwd[0] : fwd?.split(',')[0]) || req.socket.remoteAddress || 'local';
  return `${scope}:${ip}`;
}

function addDaysIso(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

// ============================================================
// PUBLIC & META ENDPOINTS
// ============================================================

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, prototype: true, smtpConfigured: isSmtpConfigured() });
});

app.get('/api/public/stats', (_req, res) => {
  const db = getDb();
  const completedRecoveries =
    db.lostReports.filter((r) => r.status === 'Recovery Completed').length +
    db.foundReports.filter((r) => r.status === 'Recovery Completed').length;
  res.json({
    districts: SRI_LANKA_DISTRICTS,
    verifiedDemoLocations: db.handoverLocations.length,
    supportedInterfaceLanguages: 3,
    activeReportsSummary: db.lostReports.length + db.foundReports.length,
    completedRecoveries: Math.floor(completedRecoveries / 2),
    smtpConfigured: isSmtpConfigured(),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'),
  });
});

/**
 * Guest safe search WITHOUT login:
 * NEVER exposes images, full NIC numbers, complete names, DOBs, addresses, or contact details.
 */
app.post('/api/public/search', (req, res) => {
  if (!checkRateLimit(clientIpKey(req, 'guest_search'), 20, 60_000)) {
    res.status(429).json({ error: 'Too many searches. Please wait a moment and try again.' });
    return;
  }

  const nicInput = sanitizeText(req.body?.nicNumber, 32);
  const nameInput = sanitizeText(req.body?.fullName, 100);
  const district = sanitizeText(req.body?.district, 60);

  if (!nicInput && !nameInput) {
    res.status(400).json({ error: 'Please enter a NIC number or full name to check for potential matches.' });
    return;
  }
  if (nicInput && !isValidSriLankanNic(nicInput)) {
    res.status(400).json({ error: 'Please enter a valid Sri Lankan NIC format (9 digits + V/X, or 12 digits).' });
    return;
  }

  const db = getDb();
  const normNic = normalizeNic(nicInput);
  const queryTokens = nameInput
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  let foundMatch = false;
  let matchedDistrict = '';
  let matchedPeriod = '';

  for (const found of db.foundReports) {
    if (found.status === 'Closed' || found.status === 'Archived' || found.status === 'Expired' || found.status === 'Recovery Completed') continue;
    if (district && found.district.toLowerCase() !== district.toLowerCase()) continue;

    const ocr = found.ocrResultId ? db.ocrResults.find((o) => o.id === found.ocrResultId) : undefined;
    if (!ocr) continue;

    const fNic = normalizeNic(ocr.fields.nicNumber || '');
    const fName = (ocr.fields.fullName || '').toLowerCase();

    const matchedByNic = Boolean(normNic && fNic && normNic === fNic);
    const matchedByName =
      queryTokens.length >= 2 && fName
        ? queryTokens.filter((tok) => fName.includes(tok)).length >= 2
        : false;

    if (matchedByNic || matchedByName) {
      foundMatch = true;
      matchedDistrict = found.district;
      const dt = new Date(found.foundDate || found.createdAt);
      matchedPeriod = Number.isNaN(dt.getTime())
        ? ''
        : dt.toLocaleDateString('en-CA', { year: 'numeric', month: 'short' });
      break;
    }
  }

  res.json({
    exists: foundMatch,
    safeResult: foundMatch
      ? 'Potential matching report exists.'
      : 'No potential matching report found.',
    note: foundMatch
      ? 'For privacy protection, original NIC images, full names, NIC numbers, dates of birth, and contact details are never exposed publicly. Submit a Recovery Claim below to start simulated review.'
      : 'You can register and submit a Lost NIC report so the system alerts you automatically if a matching card is reported later.',
    districtChecked: district || 'All districts',
    protectedPreview: foundMatch
      ? {
          districtLabel: matchedDistrict || district || 'Sri Lanka',
          periodLabel: matchedPeriod || 'Recent',
          watermarkText: 'FINDBACK SL · PROTECTED PREVIEW',
          screenshotNote:
            'Standard web browsers cannot completely prevent screenshots; original NIC images remain restricted outside public URLs.',
        }
      : null,
  });
});

// Helper to map legacy claim statuses to consistent display statuses
function normalizeClaimDisplayStatus(status: ClaimStatus): string {
  switch (status) {
    case 'Claim Submitted':
    case 'Pending':
      return 'Pending';
    case 'Claim Under Review':
    case 'Verification Pending':
    case 'Under Review':
      return 'Under Review';
    case 'Additional Information Required':
      return 'Additional Information Required';
    case 'Claim Approved':
    case 'Approved':
      return 'Approved';
    case 'Claim Rejected':
    case 'Rejected':
      return 'Rejected';
    default:
      return status;
  }
}

function maskEmailForLog(email: string): string {
  const clean = email.trim();
  const at = clean.indexOf('@');
  if (at <= 1) return '***';
  return `${clean.slice(0, 2)}***${clean.slice(at)}`;
}

// Public or signed-in Recovery Claim submission from search match ("This is My NIC – Claim Recovery")
app.post('/api/public/claims', (req, res) => {
  if (!checkRateLimit(clientIpKey(req, 'public_claim_submit'), 12, 60_000)) {
    res.status(429).json({ error: 'Too many claim submissions. Please wait a minute and try again.' });
    return;
  }

  const db = getDb();
  const bearer = extractBearerToken(req.headers.authorization);
  const activeSession = bearer ? getSession(bearer) : null;
  const signedInUser =
    activeSession && activeSession.role === 'user'
      ? db.users.find((u) => u.id === activeSession.userId)
      : undefined;

  const claimantName = sanitizeText(req.body?.claimantName || signedInUser?.fullName || '', 120);
  const contactEmail = sanitizeText(req.body?.contactEmail || signedInUser?.email || '', 160).toLowerCase();
  const contactPhone = sanitizeText(req.body?.contactPhone, 40);
  const district = sanitizeText(req.body?.district, 60);
  const relatedLostRef = sanitizeText(req.body?.relatedLostRef, 40).toUpperCase();
  const supportingInfo = sanitizeText(req.body?.supportingInfo, 1000);
  const additionalEvidence = sanitizeText(req.body?.additionalEvidence, 600);
  const accuracyConfirmed = Boolean(req.body?.accuracyConfirmed);
  const evidenceImageData = typeof req.body?.evidenceImageData === 'string' ? req.body.evidenceImageData : '';

  if (!claimantName || claimantName.length < 2) {
    res.status(400).json({ error: 'Please provide your full name for claim verification.' });
    return;
  }
  if (!contactEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    res.status(400).json({ error: 'Please provide a valid email address so we can coordinate updates.' });
    return;
  }
  if (!accuracyConfirmed) {
    res.status(400).json({ error: 'Please confirm that the information you provided is accurate.' });
    return;
  }
  if (supportingInfo.length < 10) {
    res.status(400).json({ error: 'Please provide at least a short explanation or supporting evidence.' });
    return;
  }

  const claimId = crypto.randomUUID();
  const claimRef = generateReference('C');
  const ownerPrincipalId = signedInUser ? signedInUser.id : `guest-claim:${claimId}`;
  let evidenceDocId: string | undefined;

  if (evidenceImageData) {
    const saved = validateAndSaveImage(evidenceImageData);
    if (!saved.ok || !saved.mimeType || !saved.storedFileName) {
      res.status(400).json({ error: saved.error || 'Could not validate evidence image.' });
      return;
    }
    const docRecord: UploadedDocument = {
      id: crypto.randomUUID(),
      reportId: claimId,
      ownerUserId: ownerPrincipalId,
      side: 'claim_evidence',
      mimeType: saved.mimeType,
      storedFileName: saved.storedFileName,
      originalSize: saved.byteLength || 0,
      uploadedAt: new Date().toISOString(),
      qualityCheck: {
        readable: true,
        blurWarning: false,
        darknessWarning: false,
        orientationNote: 'Uploaded supporting evidence image.',
        appearsToBeDocument: true,
      },
    };
    db.documents.push(docRecord);
    evidenceDocId = docRecord.id;
  }

  const linkedLost = relatedLostRef
    ? db.lostReports.find(
        (l) =>
          l.referenceNumber.toUpperCase() === relatedLostRef &&
          (!signedInUser || l.userId === signedInUser.id),
      )
    : undefined;

  const now = new Date().toISOString();
  const initialMessage =
    'Your recovery claim has been received and is Pending simulated application-level review. Submission does not automatically confirm ownership.';

  const claim: ClaimRecord = {
    id: claimId,
    referenceNumber: claimRef,
    matchId: '',
    lostReportId: linkedLost?.id || '',
    ownerUserId: ownerPrincipalId,
    isGuestClaim: !signedInUser,
    claimantName,
    claimantContactEmail: contactEmail,
    claimantContactPhone: contactPhone || undefined,
    district: district || undefined,
    relatedLostRef: relatedLostRef || undefined,
    evidenceDocId,
    supportingInfo,
    additionalEvidence,
    accuracyConfirmed: true,
    status: 'Pending',
    statusNote: initialMessage,
    publicInstruction: initialMessage,
    simulatedVerificationLabel:
      'Academic prototype simulation — not official Sri Lankan government NIC verification.',
    createdAt: now,
    updatedAt: now,
    claimHistory: [{ status: 'Pending', message: initialMessage, createdAt: now }],
  };

  db.claims.unshift(claim);

  if (signedInUser) {
    notifyUser(
      signedInUser.id,
      'claim',
      'Recovery Claim Submitted (Pending)',
      `Claim ${claimRef} was submitted and is awaiting simulated admin review.`,
      claimRef,
      'claims',
      `Recovery Claim Submitted — ${claimRef}`,
    );
  } else {
    db.emailLogs.unshift({
      id: crypto.randomUUID(),
      recipientUserId: ownerPrincipalId,
      recipientMasked: maskEmailForLog(contactEmail),
      subject: `Recovery Claim Submitted — ${claimRef}`,
      relatedRef: claimRef,
      language: 'English',
      status: isSmtpConfigured() ? 'Pending' : 'Not Configured',
      reason: isSmtpConfigured()
        ? 'Queued for SMTP delivery (delivery depends on receiving server).'
        : 'SMTP is not configured in server environment; use Claim ID tracking on the website.',
      createdAt: now,
    });
  }

  addAdminNotification(
    'claim',
    'New Recovery Claim Submitted',
    `Claim ${claimRef} submitted (${signedInUser ? 'registered user' : 'public claimant'}) and awaiting review.`,
    claimRef,
  );
  addAuditLog({
    actorId: ownerPrincipalId,
    actorRole: signedInUser ? 'user' : 'system',
    action: 'CLAIM_SUBMITTED',
    targetRef: claimRef,
    detail: `Recovery claim submitted (${signedInUser ? 'registered user' : 'public claimant'}). Initial status: Pending.`,
  });
  saveDb();

  res.status(201).json({
    claimId: claim.id,
    referenceNumber: claim.referenceNumber,
    status: 'Pending',
    createdAt: claim.createdAt,
    smtpConfigured: isSmtpConfigured(),
    notice:
      'Save your unique Recovery Claim ID to track updates securely. Submission does not automatically confirm ownership.',
  });
});

// Unified Public Report & Claim Tracking (no personal info or private notes exposed)
app.post('/api/public/track', (req, res) => {
  if (!checkRateLimit(clientIpKey(req, 'public_unified_track'), 30, 60_000)) {
    res.status(429).json({ error: 'Too many tracking requests. Please wait a moment.' });
    return;
  }
  const ref = sanitizeText(req.body?.referenceNumber || req.body?.id, 48).toUpperCase();
  if (!ref || !/^FBSL-[LFC]-\d{4}-[A-Z0-9-]+$/i.test(ref)) {
    res.status(400).json({ error: 'Enter a valid Report Reference (FBSL-L-... / FBSL-F-...) or Claim ID (FBSL-C-...).' });
    return;
  }
  const db = getDb();

  if (ref.startsWith('FBSL-C-')) {
    const claim = db.claims.find((c) => c.referenceNumber.toUpperCase() === ref);
    if (!claim) {
      res.status(404).json({ error: 'No recovery claim found matching that Claim ID.' });
      return;
    }
    const displayStatus = normalizeClaimDisplayStatus(claim.status);
    const msg = claim.publicInstruction || claim.statusNote || 'Your claim is awaiting simulated review.';
    res.json({
      kind: 'claim',
      referenceNumber: claim.referenceNumber,
      status: displayStatus,
      createdAt: claim.createdAt,
      updatedAt: claim.updatedAt,
      nextAction:
        displayStatus === 'Additional Information Required'
          ? 'Review the admin instruction below and contact support with your Claim ID.'
          : displayStatus === 'Approved'
            ? 'Follow the authorized handover instructions below. Final verification remains with authorized authorities.'
            : 'Check back periodically using this Claim ID for updates.',
      publicMessage: msg,
      history:
        claim.claimHistory && claim.claimHistory.length > 0
          ? claim.claimHistory
          : [{ status: displayStatus, message: msg, createdAt: claim.updatedAt }],
    });
    return;
  }

  const lost = db.lostReports.find((r) => r.referenceNumber.toUpperCase() === ref);
  if (lost) {
    const events = db.trackingEvents
      .filter((e) => e.reportId === lost.id)
      .map((e) => ({ status: e.stage, message: e.title, createdAt: e.createdAt }));
    res.json({
      kind: 'lost_report',
      referenceNumber: lost.referenceNumber,
      status: lost.status,
      createdAt: lost.createdAt,
      updatedAt: lost.updatedAt,
      nextAction:
        lost.status === 'Potential Match Found'
          ? 'A potential match exists. Submit a Recovery Claim using the public search or your dashboard.'
          : lost.status === 'Expired'
            ? 'This report has expired. Contact support or submit a new report if still missing.'
            : 'No action required right now; keep this reference number safe.',
      publicMessage: `District: ${lost.district}. Personal details and images are strictly hidden.`,
      history: events.length > 0 ? events : [{ status: lost.status, message: 'Report submitted', createdAt: lost.createdAt }],
    });
    return;
  }

  const found = db.foundReports.find((r) => r.referenceNumber.toUpperCase() === ref);
  if (found) {
    const events = db.trackingEvents
      .filter((e) => e.reportId === found.id)
      .map((e) => ({ status: e.stage, message: e.title, createdAt: e.createdAt }));
    res.json({
      kind: 'found_report',
      referenceNumber: found.referenceNumber,
      status: found.status,
      createdAt: found.createdAt,
      updatedAt: found.updatedAt,
      nextAction:
        'For Finder actions (handover scheduling, messaging, closure), use your private Tracking Token under the "Track Found Report (Token)" tab.',
      publicMessage: `District: ${found.district} · OCR: ${found.ocrStatus}. Personal details and images are strictly hidden.`,
      history: events.length > 0 ? events : [{ status: found.status, message: 'Report submitted', createdAt: found.createdAt }],
    });
    return;
  }

  res.status(404).json({ error: 'No report or claim found matching that reference number.' });
});

// Guest Lost NIC Report submission WITHOUT login (both front and back NIC images required)
app.post('/api/public/reports/lost', async (req, res) => {
  if (!checkRateLimit(clientIpKey(req, 'guest_lost_submit'), 12, 60_000)) {
    res.status(429).json({ error: 'Too many report submissions. Please wait a minute.' });
    return;
  }

  const fullName = sanitizeText(req.body?.fullName, 120);
  const contactNumber = sanitizeText(req.body?.contactNumber, 40);
  const email = sanitizeText(req.body?.email, 160).toLowerCase();
  const nicNumber = sanitizeText(req.body?.nicNumber, 32);
  const dateLost = sanitizeText(req.body?.dateLost, 20);
  const locationLost = sanitizeText(req.body?.locationLost, 200);
  const district = sanitizeText(req.body?.district, 60);
  const description = sanitizeText(req.body?.description, 1000);
  const preferredLanguage = sanitizeText(req.body?.preferredLanguage, 40) || 'English';
  const privacyAccepted = Boolean(req.body?.privacyAccepted);
  const frontImageData = typeof req.body?.frontImageData === 'string' ? req.body.frontImageData : '';
  const backImageData = typeof req.body?.backImageData === 'string' ? req.body.backImageData : '';

  if (!privacyAccepted) {
    res.status(400).json({ error: 'Please read and accept the privacy notice before uploading NIC images.' });
    return;
  }
  if (!fullName || !contactNumber || !dateLost || !locationLost || !district) {
    res.status(400).json({ error: 'Contact name, contact number, lost date, lost location, and district are required.' });
    return;
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please provide a valid email address or leave email blank.' });
    return;
  }
  if (nicNumber && !isValidSriLankanNic(nicNumber)) {
    res.status(400).json({ error: 'Please enter a valid Sri Lankan NIC format or leave it blank if unknown.' });
    return;
  }
  if (!frontImageData || !backImageData) {
    res.status(400).json({ error: 'Both front and back NIC images are required for public Lost NIC reports.' });
    return;
  }

  const frontSaved = validateAndSaveImage(frontImageData);
  if (!frontSaved.ok || !frontSaved.mimeType || !frontSaved.storedFileName) {
    res.status(400).json({ error: `Front image error: ${frontSaved.error}` });
    return;
  }
  const backSaved = validateAndSaveImage(backImageData);
  if (!backSaved.ok || !backSaved.mimeType || !backSaved.storedFileName) {
    res.status(400).json({ error: `Back image error: ${backSaved.error}` });
    return;
  }

  const db = getDb();
  const reportId = crypto.randomUUID();
  const guestPrincipalId = `guest-lost:${reportId}`;
  const now = new Date().toISOString();

  const frontDoc: UploadedDocument = {
    id: crypto.randomUUID(),
    reportId,
    ownerUserId: guestPrincipalId,
    side: 'front',
    mimeType: frontSaved.mimeType,
    storedFileName: frontSaved.storedFileName,
    originalSize: frontSaved.byteLength || 0,
    uploadedAt: now,
    qualityCheck: {
      readable: true,
      blurWarning: false,
      darknessWarning: false,
      orientationNote: 'Uploaded via public Lost NIC form.',
      appearsToBeDocument: true,
    },
  };
  const backDoc: UploadedDocument = {
    id: crypto.randomUUID(),
    reportId,
    ownerUserId: guestPrincipalId,
    side: 'back',
    mimeType: backSaved.mimeType,
    storedFileName: backSaved.storedFileName,
    originalSize: backSaved.byteLength || 0,
    uploadedAt: now,
    qualityCheck: {
      readable: true,
      blurWarning: false,
      darknessWarning: false,
      orientationNote: 'Uploaded via public Lost NIC form.',
      appearsToBeDocument: true,
    },
  };
  db.documents.push(frontDoc, backDoc);

  // Run real server-side Gemini OCR on the front image if configured
  const ocrOutcome = await runNicOcrWithGemini(frontSaved.base64Payload || '', frontSaved.mimeType);
  const ocrRecord: OcrResult = {
    id: crypto.randomUUID(),
    reportId,
    documentId: frontDoc.id,
    status: ocrOutcome.status,
    extractedText: ocrOutcome.extractedText,
    fields: {
      nicNumber: ocrOutcome.fields.nicNumber ? normalizeNic(ocrOutcome.fields.nicNumber) : undefined,
      fullName: ocrOutcome.fields.fullName,
      dateOfBirth: ocrOutcome.fields.dateOfBirth,
      detectedLanguage: ocrOutcome.fields.detectedLanguage,
    },
    warnings: ocrOutcome.warnings,
    errorMessage: ocrOutcome.errorMessage,
    processedAt: now,
  };
  db.ocrResults.unshift(ocrRecord);

  const effectiveNic = nicNumber ? normalizeNic(nicNumber) : ocrRecord.fields.nicNumber || '';
  const dup = detectDuplicateLost(guestPrincipalId, effectiveNic, fullName, district, dateLost);
  const expiryDays = getReportExpiryDays();

  const report: LostReport = {
    id: reportId,
    referenceNumber: generateReference('L'),
    userId: guestPrincipalId,
    isGuestReport: true,
    guestEmail: email || undefined,
    frontDocId: frontDoc.id,
    backDocId: backDoc.id,
    ocrStatus: ocrRecord.status,
    ocrResultId: ocrRecord.id,
    isSuspectedDuplicate: Boolean(dup),
    fullName,
    nicNumber: effectiveNic,
    dateOfBirth: ocrRecord.fields.dateOfBirth || '',
    dateLost,
    locationLost,
    district,
    description,
    preferredLanguage,
    contactInfo: contactNumber,
    urgency: 'normal',
    urgencyReason: '',
    desiredTimeframe: '',
    stage2UrgencyActive: false,
    status: 'Searching for Potential Matches',
    createdAt: now,
    updatedAt: now,
    expiresAt: new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000).toISOString(),
    renewalCount: 0,
  };
  db.lostReports.unshift(report);

  addTrackingEvent(
    report.id,
    'Report Submitted',
    'Public Lost NIC Report Submitted',
    `Submitted without login. Front & back images validated and stored privately. OCR status: ${ocrRecord.status}.`,
  );

  const matches = runAutoMatchingForLost(report);
  if (matches.length > 0) {
    report.status = 'Potential Match Found';
    addTrackingEvent(
      report.id,
      'Potential Match Found',
      `${matches.length} Potential Match(es) Detected`,
      'A possible match exists. Submit a Recovery Claim through Search or Tracking.',
    );
  }

  addAdminNotification(
    'lost_report',
    'New Public Lost NIC Report',
    `Report ${report.referenceNumber} (${district}) submitted without login. OCR: ${ocrRecord.status}${dup ? ' · Possible duplicate flagged' : ''}.`,
    report.referenceNumber,
  );
  addAuditLog({
    actorId: guestPrincipalId,
    actorRole: 'system',
    action: 'REPORT_SUBMITTED',
    targetRef: report.referenceNumber,
    detail: `Public Lost NIC report submitted in ${district} (OCR=${ocrRecord.status}, dup=${Boolean(dup)}, matches=${matches.length}).`,
  });
  saveDb();

  res.status(201).json({
    referenceNumber: report.referenceNumber,
    status: report.status,
    expiresAt: report.expiresAt,
    ocrStatus: ocrRecord.status,
    ocrWarnings: ocrRecord.warnings,
    possibleDuplicateWarning: Boolean(dup),
    potentialMatchesFound: matches.length,
    notice:
      'Keep your Report Reference Number to track status updates. Original NIC images are stored privately and never displayed publicly.',
  });
});

// Public Recovery Claim Tracking by Claim ID
// STRICT PRIVACY: Never returns internal admin notes, supporting evidence, or personal contact data.
app.post('/api/public/claims/track', (req, res) => {
  if (!checkRateLimit(clientIpKey(req, 'public_claim_track'), 25, 60_000)) {
    res.status(429).json({ error: 'Too many tracking requests. Please wait a moment and try again.' });
    return;
  }
  const ref = sanitizeText(req.body?.referenceNumber || req.body?.claimId, 48).toUpperCase();
  if (!ref || !/^FBSL-C-\d{4}-[A-Z0-9-]+$/i.test(ref)) {
    res.status(400).json({ error: 'Please enter a valid Recovery Claim ID (e.g. FBSL-C-2026-1001A).' });
    return;
  }
  const db = getDb();
  const claim = db.claims.find((c) => c.referenceNumber.toUpperCase() === ref);
  if (!claim) {
    res.status(404).json({ error: 'No recovery claim found matching that Claim ID.' });
    return;
  }
  const displayStatus = normalizeClaimDisplayStatus(claim.status);
  const publicInstruction =
    claim.publicInstruction ||
    claim.statusNote ||
    'Your claim is in the simulated review queue.';

  res.json({
    referenceNumber: claim.referenceNumber,
    createdAt: claim.createdAt,
    updatedAt: claim.updatedAt,
    decisionAt: claim.decisionAt,
    status: displayStatus,
    publicInstruction,
    history:
      claim.claimHistory && claim.claimHistory.length > 0
        ? claim.claimHistory
        : [{ status: displayStatus, message: publicInstruction, createdAt: claim.updatedAt }],
    simulatedVerificationLabel:
      'Academic prototype simulation — not official Sri Lankan government NIC verification.',
  });
});

app.get('/api/locations', (req, res) => {
  const db = getDb();
  const district = sanitizeText(req.query.district, 60);
  const search = sanitizeText(req.query.q, 100).toLowerCase();
  const lat = typeof req.query.lat === 'string' ? parseFloat(req.query.lat) : NaN;
  const lng = typeof req.query.lng === 'string' ? parseFloat(req.query.lng) : NaN;

  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

  let items = db.handoverLocations.map((loc) => ({
    ...loc,
    distanceKm: hasCoords ? Number(haversineKm(lat, lng, loc.lat, loc.lng).toFixed(1)) : null,
  }));

  if (district && district !== 'All') {
    items = items.filter((loc) => loc.district.toLowerCase() === district.toLowerCase());
  }
  if (search) {
    items = items.filter(
      (loc) =>
        loc.name.toLowerCase().includes(search) ||
        loc.address.toLowerCase().includes(search) ||
        loc.district.toLowerCase().includes(search) ||
        loc.category.toLowerCase().includes(search),
    );
  }
  if (hasCoords) {
    items.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
  }

  res.json({
    locations: items,
    notice:
      'Only formally confirmed locations stored in the platform database are listed as authorized. These entries are fictional demonstration records for academic prototype evaluation.',
  });
});

// ============================================================
// MULTILINGUAL QUICK TRANSLATION (PUBLIC + AUTHED)
// ============================================================

app.post('/api/translate', async (req, res) => {
  if (!checkRateLimit(clientIpKey(req, 'translate'), 25, 60_000)) {
    res.status(429).json({ error: 'Translation rate limit reached. Please wait a moment.' });
    return;
  }

  const text = sanitizeText(req.body?.text, 2000);
  const sourceLang = sanitizeText(req.body?.sourceLang, 40) || 'auto';
  const targetLang = sanitizeText(req.body?.targetLang, 40);

  if (!text) {
    res.status(400).json({ error: 'Please enter text to translate.' });
    return;
  }
  if (!targetLang) {
    res.status(400).json({ error: 'Please select a target language.' });
    return;
  }

  // Extract NIC numbers and reference codes so they are never modified or translated
  const nicMatches = text.match(/\b(?:[0-9]{9}[vVxX]|[0-9]{12})\b/g) || [];
  const refMatches = text.match(/\bFBSL-[LFMC]-\d{4}-[A-Z0-9]+\b/gi) || [];
  const dateMatches = text.match(/\b\d{4}-\d{2}-\d{2}\b/g) || [];
  const protectedTokens = Array.from(new Set([...nicMatches, ...refMatches, ...dateMatches]));

  const result = await translateWithGemini(text, sourceLang, targetLang, protectedTokens);
  if (!result.ok) {
    res.status(503).json({
      error: result.error || 'Translation service unavailable. Original text preserved.',
      originalText: text,
    });
    return;
  }

  const db = getDb();
  db.translationCallCount += 1;
  saveDb();

  res.json({
    originalText: text,
    translatedText: result.translatedText,
    detectedSourceLang: result.detectedSourceLang || sourceLang,
    targetLang,
    preservedTokens: protectedTokens,
  });
});

// ============================================================
// USER AUTHENTICATION
// ============================================================

app.post('/api/auth/register', (req, res) => {
  if (!checkRateLimit(clientIpKey(req, 'register'), 15, 60_000)) {
    res.status(429).json({ error: 'Too many registration attempts. Please try again shortly.' });
    return;
  }
  const fullName = sanitizeText(req.body?.fullName, 120);
  const email = sanitizeText(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const rawLang = sanitizeText(req.body?.websiteLang, 8);
  const websiteLang: WebsiteLang = rawLang === 'ta' || rawLang === 'si' ? rawLang : 'en';

  if (fullName.length < 2) {
    res.status(400).json({ error: 'Please enter your full name.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }

  const db = getDb();
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  // Always force role to 'user' regardless of any extra fields in request body
  const newUser: UserRecord = {
    id: crypto.randomUUID(),
    fullName,
    email,
    passwordHash: hashPassword(password),
    role: 'user',
    createdAt: new Date().toISOString(),
    closureRequested: false,
    preferences: {
      websiteLang,
      communicationLang: websiteLang === 'ta' ? 'Tamil' : websiteLang === 'si' ? 'Sinhala' : 'English',
      theme: 'light',
      textSize: 'normal',
      highContrast: false,
      simpleLanguageMode: false,
      inAppNotifications: true,
      emailNotifications: true,
    },
  };

  db.users.push(newUser);
  addAuditLog({
    actorId: newUser.id,
    actorRole: 'user',
    action: 'USER_REGISTERED',
    detail: `New standard user registered (${email}).`,
  });
  saveDb();

  const session = createSession(newUser.id, 'user');
  res.status(201).json({
    token: session.token,
    user: toPublicUser(newUser),
  });
});

app.post('/api/auth/login', (req, res) => {
  if (!checkRateLimit(clientIpKey(req, 'login'), 20, 60_000)) {
    res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute.' });
    return;
  }
  const email = sanitizeText(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  const db = getDb();
  const user = db.users.find((u) => u.email.toLowerCase() === email && u.role === 'user');
  if (!user || !verifyPassword(password, user.passwordHash)) {
    addAuditLog({
      actorId: 'anonymous',
      actorRole: 'user',
      action: 'LOGIN_FAILED',
      detail: `Failed user login attempt for ${email || 'unknown'}.`,
    });
    saveDb();
    res.status(401).json({ error: 'Invalid email address or password.' });
    return;
  }

  const session = createSession(user.id, 'user');
  addAuditLog({
    actorId: user.id,
    actorRole: 'user',
    action: 'USER_LOGIN',
    detail: 'User signed in successfully.',
  });
  saveDb();

  res.json({ token: session.token, user: toPublicUser(user) });
});

app.post('/api/auth/logout', (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const sess = getSession(token);
  if (sess?.role === 'admin') {
    addAuditLog({
      actorId: sess.userId,
      actorRole: 'admin',
      action: 'ADMIN_LOGOUT',
      detail: 'Administrator signed out from protected console.',
    });
    saveDb();
  }
  revokeSession(token);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: toPublicUser(req.currentUser!) });
});

// Firebase Google Sign-In verification + atomic Cloud SQL user sync
app.post('/api/auth/firebase-sync', requireFirebaseAuth, async (req: FirebaseAuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = (req.user!.email || '').trim().toLowerCase();
    const displayName = sanitizeText(req.user!.name || email.split('@')[0] || 'Member', 100);
    if (!email) {
      res.status(400).json({ error: 'Google account did not provide an email address.' });
      return;
    }

    await getOrCreateUser(uid, email, displayName);

    const db = getDb();
    let user = db.users.find((u) => u.role === 'user' && (u.id === uid || u.email.toLowerCase() === email));
    if (!user) {
      user = {
        id: uid,
        fullName: displayName,
        email,
        passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
        role: 'user',
        createdAt: new Date().toISOString(),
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
      db.users.push(user);
    }
    const session = createSession(user.id, 'user');
    addAuditLog({
      actorId: user.id,
      actorRole: 'user',
      action: 'USER_LOGIN_GOOGLE',
      detail: 'User signed in via Google authentication.',
    });
    saveDb();
    await flushPostgresPersist();

    res.json({ token: session.token, user: toPublicUser(user) });
  } catch (error) {
    console.error('Firebase user sync failed:', error);
    const message = error instanceof Error ? error.message : 'Unable to complete sign in.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/cloud/me', requireFirebaseAuth, async (req: FirebaseAuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const name = typeof req.user!.name === 'string' ? req.user!.name : '';
    const dbUser = await getOrCreateUser(uid, email, name);
    const reports = await getLostReportsForFirebaseUid(uid);
    res.json({ user: { uid: dbUser.uid, email: dbUser.email, fullName: dbUser.fullName }, lostReports: reports });
  } catch (error) {
    console.error('Failed to fetch user cloud records:', error);
    const message = error instanceof Error ? error.message : 'Failed to fetch records.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
  if (req.session!.role !== 'user') {
    res.status(403).json({ error: 'Not available for this account type.' });
    return;
  }
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    return;
  }

  const db = getDb();
  const user = db.users.find((u) => u.id === req.session!.userId);
  if (!user || !verifyPassword(currentPassword, user.passwordHash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }

  user.passwordHash = hashPassword(newPassword);
  addAuditLog({
    actorId: user.id,
    actorRole: 'user',
    action: 'PASSWORD_CHANGED',
    detail: 'User changed account password.',
  });
  saveDb();
  res.json({ ok: true });
});

app.post('/api/auth/request-closure', requireAuth, (req: AuthedRequest, res) => {
  if (req.session!.role !== 'user') {
    res.status(403).json({ error: 'Not available.' });
    return;
  }
  const db = getDb();
  const user = db.users.find((u) => u.id === req.session!.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  user.closureRequested = true;
  addAuditLog({
    actorId: user.id,
    actorRole: 'user',
    action: 'ACCOUNT_CLOSURE_REQUESTED',
    detail: 'User submitted an account closure request.',
  });
  saveDb();
  res.json({ ok: true, user: toPublicUser(user) });
});

app.patch('/api/profile', requireAuth, (req: AuthedRequest, res) => {
  if (req.session!.role !== 'user') {
    res.status(403).json({ error: 'Profile updates are restricted to user accounts.' });
    return;
  }
  const db = getDb();
  const user = db.users.find((u) => u.id === req.session!.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  if (typeof req.body?.fullName === 'string' && req.body.fullName.trim().length >= 2) {
    user.fullName = sanitizeText(req.body.fullName, 120);
  }
  const prefs = req.body?.preferences;
  if (prefs && typeof prefs === 'object') {
    if (prefs.websiteLang === 'en' || prefs.websiteLang === 'ta' || prefs.websiteLang === 'si') {
      user.preferences.websiteLang = prefs.websiteLang;
    }
    if (typeof prefs.communicationLang === 'string') {
      user.preferences.communicationLang = sanitizeText(prefs.communicationLang, 40) || 'English';
    }
    if (prefs.theme === 'light' || prefs.theme === 'dark') {
      user.preferences.theme = prefs.theme;
    }
    if (prefs.textSize === 'normal' || prefs.textSize === 'large' || prefs.textSize === 'xlarge') {
      user.preferences.textSize = prefs.textSize;
    }
    if (typeof prefs.highContrast === 'boolean') user.preferences.highContrast = prefs.highContrast;
    if (typeof prefs.simpleLanguageMode === 'boolean') user.preferences.simpleLanguageMode = prefs.simpleLanguageMode;
    if (typeof prefs.inAppNotifications === 'boolean') user.preferences.inAppNotifications = prefs.inAppNotifications;
    if (typeof prefs.emailNotifications === 'boolean') user.preferences.emailNotifications = prefs.emailNotifications;
  }

  saveDb();
  res.json({ user: toPublicUser(user) });
});

// ============================================================
// HIDDEN PROTECTED ADMIN AUTH (ONE-TIME SETUP, LOGIN, FORGOT/RESET, CHANGE PASSWORD)
// ============================================================

function isAdminConfigured(): boolean {
  const db = getDb();
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  return Boolean(envPasscode || db.adminAccount?.passwordHash || db.adminCredentialHash);
}

app.get('/api/admin/status', (_req, res) => {
  const db = getDb();
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  const configured = isAdminConfigured();
  res.json({
    configured,
    usesEnvSecret: Boolean(envPasscode),
    hasAccountMetadata: Boolean(db.adminAccount),
    needsFirstRunSetup: !configured,
    smtpConfigured: isSmtpConfigured(),
  });
});

app.post('/api/admin/claim', (req, res) => {
  if (!checkRateLimit(clientIpKey(req, 'admin_claim'), 10, 60_000)) {
    res.status(429).json({ error: 'Too many requests.' });
    return;
  }
  const db = getDb();
  if (isAdminConfigured()) {
    res.status(403).json({ error: 'Administrator account is already configured. One-time setup is disabled.' });
    return;
  }
  const username = sanitizeText(req.body?.username || 'findback_admin', 60).toLowerCase();
  const email = sanitizeText(req.body?.email || 'admin@findback.lk', 160).toLowerCase();
  const fullName = sanitizeText(req.body?.fullName || 'System Administrator', 100);
  const password = typeof req.body?.passcode === 'string'
    ? req.body.passcode
    : typeof req.body?.password === 'string'
      ? req.body.password
      : '';

  if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
    res.status(400).json({ error: 'Username must be 3–40 letters, numbers, dots, dashes, or underscores.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please provide a valid administrator email address.' });
    return;
  }
  if (password.length < 10) {
    res.status(400).json({ error: 'Admin password must be at least 10 characters long.' });
    return;
  }
  const now = new Date().toISOString();
  const passwordHash = hashPassword(password);
  db.adminCredentialHash = passwordHash;
  db.adminAccount = {
    id: 'admin-console',
    username,
    email,
    fullName,
    contactInfo: '',
    passwordHash,
    websiteLang: 'en',
    notifyOnNewReports: true,
    notifyOnNewClaims: true,
    createdAt: now,
    updatedAt: now,
  };
  addAuditLog({
    actorId: username,
    actorRole: 'admin',
    action: 'ADMIN_SETUP_CLAIMED',
    detail: 'Initial administrator account claimed via one-time setup (public registration disabled).',
  });
  saveDb();

  const session = createSession(db.adminAccount.id, 'admin');
  res.status(201).json({
    token: session.token,
    role: 'admin',
    adminUsername: db.adminAccount.username,
  });
});

app.post('/api/admin/login', (req, res) => {
  const lockKey = clientIpKey(req, 'admin_login_lock');
  const lockout = checkAdminLockout(lockKey);
  if (lockout.locked) {
    res.status(429).json({
      error: `Too many failed login attempts. Admin login is temporarily locked for ${lockout.retryAfterSec} seconds.`,
    });
    return;
  }
  if (!checkRateLimit(clientIpKey(req, 'admin_login'), 15, 60_000)) {
    res.status(429).json({ error: 'Too many admin sign-in attempts. Please wait.' });
    return;
  }

  const identifier = sanitizeText(req.body?.identifier || req.body?.username || req.body?.email || '', 160).toLowerCase();
  const passcode =
    typeof req.body?.passcode === 'string'
      ? req.body.passcode
      : typeof req.body?.password === 'string'
        ? req.body.password
        : '';

  const db = getDb();
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();

  let ok = false;
  if (envPasscode) {
    ok = safeCompareSecret(passcode, envPasscode);
  } else if (db.adminAccount?.passwordHash) {
    const idMatches =
      Boolean(identifier) &&
      (identifier === db.adminAccount.username.toLowerCase() ||
        identifier === db.adminAccount.email.toLowerCase());
    ok = idMatches && verifyPassword(passcode, db.adminAccount.passwordHash);
  } else if (db.adminCredentialHash) {
    ok = verifyPassword(passcode, db.adminCredentialHash);
  }

  if (!ok) {
    const fail = recordAdminLoginFailure(lockKey);
    addAuditLog({
      actorId: identifier || 'anonymous',
      actorRole: 'system',
      action: 'ADMIN_LOGIN_FAILED',
      detail: fail.lockedNow
        ? 'Failed admin login triggered temporary 5-minute lockout.'
        : 'Rejected administrator authentication attempt.',
    });
    saveDb();
    res.status(fail.lockedNow ? 429 : 401).json({
      error: fail.lockedNow
        ? 'Too many failed attempts. Login temporarily locked for 5 minutes.'
        : `Invalid administrator credentials. (${fail.attemptsLeft} attempt(s) remaining before temporary lockout.)`,
    });
    return;
  }

  clearAdminLoginFailures(lockKey);
  const actorId = db.adminAccount?.id || 'admin-console';
  const session = createSession(actorId, 'admin');
  addAuditLog({
    actorId: db.adminAccount?.username || actorId,
    actorRole: 'admin',
    action: 'ADMIN_LOGIN_SUCCESS',
    detail: 'Administrator signed in to protected console.',
  });
  saveDb();
  res.json({
    token: session.token,
    role: 'admin',
    adminUsername: db.adminAccount?.username || 'admin',
  });
});

// Forgot Password — NEVER reveals whether an email is registered
app.post('/api/admin/forgot-password', (req, res) => {
  if (!checkRateLimit(clientIpKey(req, 'admin_forgot'), 8, 60_000)) {
    res.status(429).json({ error: 'Too many password reset requests. Please wait.' });
    return;
  }
  const email = sanitizeText(req.body?.email, 160).toLowerCase();
  const db = getDb();
  const genericMsg =
    'If that email matches an administrator account, a single-use password reset token (valid for 20 minutes) has been generated.';

  if (email && db.adminAccount && email === db.adminAccount.email.toLowerCase()) {
    const rawToken = createGuestTrackingToken().rawToken;
    const tokenHash = hashGuestTrackingToken(rawToken);
    if (!db.adminPasswordResets) db.adminPasswordResets = [];
    // Invalidate older unused tokens
    for (const t of db.adminPasswordResets) t.used = true;
    db.adminPasswordResets.unshift({
      id: crypto.randomUUID(),
      tokenHash,
      expiresAt: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
      used: false,
      createdAt: new Date().toISOString(),
    });
    addAuditLog({
      actorId: db.adminAccount.username,
      actorRole: 'system',
      action: 'ADMIN_PASSWORD_RESET_REQUESTED',
      detail: 'Generated single-use 20-minute password reset token.',
    });
    db.emailLogs.unshift({
      id: crypto.randomUUID(),
      recipientUserId: db.adminAccount.id,
      recipientMasked: maskEmailForLog(db.adminAccount.email),
      subject: 'FindBack SL Admin Password Reset',
      language: 'English',
      status: isSmtpConfigured() ? 'Pending' : 'Not Configured',
      reason: isSmtpConfigured()
        ? 'Reset token queued for SMTP dispatch.'
        : 'SMTP not configured; reset token printed to server console for local development testing.',
      createdAt: new Date().toISOString(),
    });
    if (!isSmtpConfigured()) {
      console.log(`[FindBack SL DEV ONLY - SMTP Not Configured] Admin reset token (20 min expiry): ${rawToken}`);
    }
    saveDb();
  }

  res.json({
    ok: true,
    smtpConfigured: isSmtpConfigured(),
    message: isSmtpConfigured()
      ? genericMsg
      : `${genericMsg} (Note: SMTP email is not configured on this server; in local development, check the server console for the reset token.)`,
  });
});

app.post('/api/admin/reset-password', (req, res) => {
  if (!checkRateLimit(clientIpKey(req, 'admin_reset'), 10, 60_000)) {
    res.status(429).json({ error: 'Too many requests.' });
    return;
  }
  const rawToken = sanitizeText(req.body?.token, 128);
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (!rawToken || newPassword.length < 10) {
    res.status(400).json({ error: 'A valid reset token and a new password (10+ characters) are required.' });
    return;
  }
  const db = getDb();
  const candidateHash = hashGuestTrackingToken(rawToken);
  const record = (db.adminPasswordResets || []).find(
    (r) => !r.used && r.tokenHash === candidateHash && new Date(r.expiresAt).getTime() > Date.now(),
  );
  if (!record || !db.adminAccount) {
    res.status(400).json({ error: 'Invalid or expired reset token.' });
    return;
  }
  const newHash = hashPassword(newPassword);
  db.adminAccount.passwordHash = newHash;
  db.adminAccount.updatedAt = new Date().toISOString();
  db.adminCredentialHash = newHash;
  record.used = true;
  revokeOtherAdminSessions();
  addAuditLog({
    actorId: db.adminAccount.username,
    actorRole: 'admin',
    action: 'ADMIN_PASSWORD_RESET',
    detail: 'Administrator password reset using single-use token. All previous admin sessions revoked.',
  });
  saveDb();
  res.json({ ok: true, message: 'Password updated successfully. You may now sign in.' });
});

app.post('/api/admin/change-password', requireAdmin, (req: AuthedRequest, res) => {
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
  const db = getDb();

  if (process.env.ADMIN_PASSCODE?.trim()) {
    res.status(400).json({
      error: 'Admin passcode is currently controlled by the ADMIN_PASSCODE environment secret. Update it in your secrets panel.',
    });
    return;
  }
  if (newPassword.length < 10) {
    res.status(400).json({ error: 'New password must be at least 10 characters long.' });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'New password and confirmation do not match.' });
    return;
  }
  const existingHash = db.adminAccount?.passwordHash || db.adminCredentialHash || '';
  if (!verifyPassword(currentPassword, existingHash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  const nextHash = hashPassword(newPassword);
  db.adminCredentialHash = nextHash;
  if (db.adminAccount) {
    db.adminAccount.passwordHash = nextHash;
    db.adminAccount.updatedAt = new Date().toISOString();
  }
  const currentTok = extractBearerToken(req.headers.authorization);
  const revokedCount = revokeOtherAdminSessions(currentTok);

  addAuditLog({
    actorId: db.adminAccount?.username || req.session!.userId,
    actorRole: 'admin',
    action: 'ADMIN_PASSWORD_CHANGED',
    detail: `Administrator changed password (revoked ${revokedCount} other session(s)).`,
  });
  saveDb();
  res.json({ ok: true, message: `Password changed securely. ${revokedCount} other admin session(s) invalidated.` });
});

// ============================================================
// PRIVATE AUTHENTICATED DOCUMENT DELIVERY
// ============================================================

app.get('/api/documents/:id', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const doc = db.documents.find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  // Only uploader or Admin can access stored NIC document images
  if (req.session!.role !== 'admin' && doc.ownerUserId !== req.session!.userId) {
    res.status(403).json({ error: 'You are not authorized to view this document.' });
    return;
  }
  const fullPath = resolvePrivateUpload(doc.storedFileName);
  if (!fullPath) {
    res.status(404).json({ error: 'Document file is unavailable.' });
    return;
  }
  if (req.session!.role === 'admin') {
    addAuditLog({
      actorId: db.adminAccount?.username || req.session!.userId,
      actorRole: 'admin',
      action: 'SENSITIVE_DOCUMENT_ACCESSED',
      targetRef: doc.id,
      detail: `Administrator viewed private ${doc.side} document (${doc.reportId}).`,
    });
    saveDb();
  }
  res.setHeader('Content-Type', doc.mimeType);
  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(fullPath);
});

// ============================================================
// DRAFTS
// ============================================================

app.get('/api/drafts', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const drafts = db.drafts
    .filter((d) => d.userId === req.session!.userId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  res.json({ drafts });
});

app.post('/api/drafts', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const type = req.body?.type === 'found' ? 'found' : 'lost';
  const id = sanitizeText(req.body?.id, 80);
  const rawData = req.body?.data && typeof req.body.data === 'object' ? req.body.data : {};
  const cleanData: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawData)) {
    if (typeof v === 'string' && !k.toLowerCase().includes('image') && !k.toLowerCase().includes('base64')) {
      cleanData[sanitizeText(k, 40)] = sanitizeText(v, 500);
    }
  }

  let draft: ReportDraft | undefined;
  if (id) {
    draft = db.drafts.find((d) => d.id === id && d.userId === req.session!.userId);
  }
  if (draft) {
    draft.data = cleanData;
    draft.updatedAt = new Date().toISOString();
  } else {
    draft = {
      id: crypto.randomUUID(),
      userId: req.session!.userId,
      type,
      data: cleanData,
      updatedAt: new Date().toISOString(),
    };
    db.drafts.unshift(draft);
  }
  saveDb();
  res.json({ draft });
});

app.delete('/api/drafts/:id', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const idx = db.drafts.findIndex((d) => d.id === req.params.id && d.userId === req.session!.userId);
  if (idx === -1) {
    res.status(404).json({ error: 'Draft not found.' });
    return;
  }
  db.drafts.splice(idx, 1);
  saveDb();
  res.json({ ok: true });
});

// ============================================================
// LOST & FOUND REPORTING + OCR + AUTO-MATCHING
// ============================================================

app.post('/api/reports/lost', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const fullName = sanitizeText(req.body?.fullName, 140);
  const nicNumber = sanitizeText(req.body?.nicNumber, 32);
  const dateOfBirth = sanitizeText(req.body?.dateOfBirth, 20);
  const dateLost = sanitizeText(req.body?.dateLost, 20);
  const locationLost = sanitizeText(req.body?.locationLost, 200);
  const district = sanitizeText(req.body?.district, 60);
  const description = sanitizeText(req.body?.description, 1000);
  const preferredLanguage = sanitizeText(req.body?.preferredLanguage, 40) || 'English';
  const contactInfo = sanitizeText(req.body?.contactInfo, 200);
  const urgency = req.body?.urgency === 'urgent' ? 'urgent' : 'normal';
  const urgencyReason = sanitizeText(req.body?.urgencyReason, 300);
  const desiredTimeframe = sanitizeText(req.body?.desiredTimeframe, 80);
  const forceDuplicate = Boolean(req.body?.confirmNotDuplicate);

  if (!fullName || !dateLost || !locationLost || !district) {
    res.status(400).json({ error: 'Full name, date lost, location, and district are required.' });
    return;
  }
  if (nicNumber && !isValidSriLankanNic(nicNumber)) {
    res.status(400).json({ error: 'Invalid Sri Lankan NIC format (use 9 digits + V/X or 12 digits).' });
    return;
  }

  if (!forceDuplicate) {
    const dup = detectDuplicateLost(req.session!.userId, nicNumber, fullName, district, dateLost);
    if (dup) {
      res.status(409).json({
        error: `A similar active Lost NIC report already exists (${dup.referenceNumber}).`,
        duplicateWarning: true,
        existingRef: dup.referenceNumber,
      });
      return;
    }
  }

  let optionalDocId: string | undefined;
  if (typeof req.body?.optionalImageData === 'string' && req.body.optionalImageData.trim()) {
    const saved = validateAndSaveImage(req.body.optionalImageData);
    if (!saved.ok) {
      res.status(400).json({ error: saved.error });
      return;
    }
    const doc: UploadedDocument = {
      id: crypto.randomUUID(),
      reportId: 'pending',
      ownerUserId: req.session!.userId,
      side: 'optional_copy',
      mimeType: saved.mimeType!,
      storedFileName: saved.storedFileName!,
      originalSize: saved.byteLength!,
      uploadedAt: new Date().toISOString(),
      qualityCheck: {
        readable: true,
        blurWarning: false,
        darknessWarning: false,
        orientationNote: 'Uploaded by owner as optional photocopy',
        appearsToBeDocument: true,
      },
    };
    db.documents.push(doc);
    optionalDocId = doc.id;
  }

  const now = new Date().toISOString();
  const report: LostReport = {
    id: crypto.randomUUID(),
    referenceNumber: generateReference('L'),
    userId: req.session!.userId,
    fullName,
    nicNumber: nicNumber ? normalizeNic(nicNumber) : '',
    dateOfBirth,
    dateLost,
    locationLost,
    district,
    description,
    preferredLanguage,
    contactInfo: contactInfo || 'In-app controlled messaging',
    urgency,
    urgencyReason,
    desiredTimeframe,
    stage2UrgencyActive: false, // Stage 1: never activate before a potential match exists
    optionalDocId,
    status: 'Searching for Potential Matches',
    createdAt: now,
    updatedAt: now,
    expiresAt: addDaysIso(REPORT_VALIDITY_DAYS),
    renewalCount: 0,
  };

  if (optionalDocId) {
    const d = db.documents.find((doc) => doc.id === optionalDocId);
    if (d) d.reportId = report.id;
  }

  db.lostReports.unshift(report);
  addTrackingEvent(
    report.id,
    'Report Submitted',
    'Lost NIC Report Submitted',
    urgency === 'urgent'
      ? 'Stored with urgency preference "Urgent" (Stage 1: priority handover alerts remain inactive until a match is found).'
      : 'Stored with standard urgency preference.',
  );
  addTrackingEvent(
    report.id,
    'Searching for Potential Matches',
    'Automated Matching Active',
    'Scanning active Found NIC reports for potential matches.',
  );

  notifyUser(
    req.session!.userId,
    'report',
    'Lost NIC Report Submitted',
    `Your Lost NIC report ${report.referenceNumber} has been saved and is active until ${report.expiresAt.slice(0, 10)}.`,
    report.referenceNumber,
    'reports',
    `Lost NIC Report Confirmation — ${report.referenceNumber}`,
  );

  // Remove linked draft if provided
  if (typeof req.body?.draftId === 'string') {
    db.drafts = db.drafts.filter((d) => !(d.id === req.body.draftId && d.userId === req.session!.userId));
  }

  const newMatches = runAutoMatchingForLost(report);

  addAuditLog({
    actorId: req.session!.userId,
    actorRole: 'user',
    action: 'LOST_REPORT_CREATED',
    targetRef: report.referenceNumber,
    detail: `Created Lost NIC report in ${district} (urgency=${urgency}, matches=${newMatches.length}).`,
  });
  addAdminNotification(
    'lost_report',
    'New Lost NIC Report',
    `Report ${report.referenceNumber} submitted in ${district} (urgency: ${urgency}).`,
    report.referenceNumber,
  );
  saveDb();

  res.status(201).json({
    report: { ...report, nicNumberMasked: maskNic(report.nicNumber) },
    newMatchesCount: newMatches.length,
    matches: newMatches,
  });
});

app.post('/api/reports/found', requireAuth, async (req: AuthedRequest, res) => {
  const db = getDb();
  const foundDate = sanitizeText(req.body?.foundDate, 20);
  const foundLocation = sanitizeText(req.body?.foundLocation, 200);
  const district = sanitizeText(req.body?.district, 60);
  const additionalInfo = sanitizeText(req.body?.additionalInfo, 1000);
  const finderContactInfo = sanitizeText(req.body?.finderContactInfo, 200);
  const preferredLanguage = sanitizeText(req.body?.preferredLanguage, 40) || 'English';
  const handoverAvailability = sanitizeText(req.body?.handoverAvailability, 200);
  const handoverPreference = sanitizeText(req.body?.handoverPreference, 200);
  const frontImageData = typeof req.body?.frontImageData === 'string' ? req.body.frontImageData : '';
  const backImageData = typeof req.body?.backImageData === 'string' ? req.body.backImageData : '';
  const forceDuplicate = Boolean(req.body?.confirmNotDuplicate);

  if (!foundDate || !foundLocation || !district) {
    res.status(400).json({ error: 'Found date, location, and district are required.' });
    return;
  }
  if (!frontImageData || !backImageData) {
    res.status(400).json({ error: 'Both front and back NIC images (photo, photocopy, or scan) are required for Found NIC reports.' });
    return;
  }

  if (!forceDuplicate) {
    const dup = detectDuplicateFound(req.session!.userId, district, foundDate, foundLocation);
    if (dup) {
      res.status(409).json({
        error: `You already submitted a similar Found NIC report (${dup.referenceNumber}) for this date and location.`,
        duplicateWarning: true,
        existingRef: dup.referenceNumber,
      });
      return;
    }
  }

  const frontSaved = validateAndSaveImage(frontImageData);
  if (!frontSaved.ok) {
    res.status(400).json({ error: `Front image: ${frontSaved.error}` });
    return;
  }
  const backSaved = validateAndSaveImage(backImageData);
  if (!backSaved.ok) {
    // Cleanup front file if back fails
    const p = resolvePrivateUpload(frontSaved.storedFileName!);
    if (p) fs.unlinkSync(p);
    res.status(400).json({ error: `Back image: ${backSaved.error}` });
    return;
  }

  const now = new Date().toISOString();
  const reportId = crypto.randomUUID();
  const frontDocId = crypto.randomUUID();
  const backDocId = crypto.randomUUID();

  const frontDoc: UploadedDocument = {
    id: frontDocId,
    reportId,
    ownerUserId: req.session!.userId,
    side: 'front',
    mimeType: frontSaved.mimeType!,
    storedFileName: frontSaved.storedFileName!,
    originalSize: frontSaved.byteLength!,
    uploadedAt: now,
    qualityCheck: {
      readable: true,
      blurWarning: false,
      darknessWarning: false,
      orientationNote: 'Pending OCR evaluation',
      appearsToBeDocument: true,
    },
  };
  const backDoc: UploadedDocument = {
    id: backDocId,
    reportId,
    ownerUserId: req.session!.userId,
    side: 'back',
    mimeType: backSaved.mimeType!,
    storedFileName: backSaved.storedFileName!,
    originalSize: backSaved.byteLength!,
    uploadedAt: now,
    qualityCheck: {
      readable: true,
      blurWarning: false,
      darknessWarning: false,
      orientationNote: 'Stored securely for authorized review',
      appearsToBeDocument: true,
    },
  };

  db.documents.push(frontDoc, backDoc);

  const report: FoundReport = {
    id: reportId,
    referenceNumber: generateReference('F'),
    userId: req.session!.userId,
    foundDate,
    foundLocation,
    district,
    additionalInfo,
    frontDocId,
    backDocId,
    finderContactInfo: finderContactInfo || 'In-app controlled messaging',
    preferredLanguage,
    handoverAvailability: handoverAvailability || 'To be confirmed upon match',
    handoverPreference: handoverPreference || 'Nearest authorized handover desk',
    ocrStatus: 'OCR Processing',
    status: 'OCR Processing',
    createdAt: now,
    updatedAt: now,
    expiresAt: addDaysIso(REPORT_VALIDITY_DAYS),
    renewalCount: 0,
  };

  db.foundReports.unshift(report);
  addTrackingEvent(
    report.id,
    'Report Submitted',
    'Found NIC Report Submitted',
    'Front and back images validated and stored securely outside public hosting.',
  );
  addTrackingEvent(
    report.id,
    'OCR Processing',
    'OCR Processing Started',
    'Analyzing uploaded front image for readable English, Sinhala, or Tamil fields.',
  );

  // Execute real OCR via Gemini server-side (never faking success on failure!)
  const ocrResp = await runNicOcrWithGemini(frontSaved.base64Payload!, frontSaved.mimeType!);
  frontDoc.qualityCheck = ocrResp.quality;

  const ocrRecord: OcrResult = {
    id: crypto.randomUUID(),
    reportId: report.id,
    documentId: frontDoc.id,
    status: ocrResp.status,
    extractedText: ocrResp.extractedText,
    fields: ocrResp.fields,
    warnings: ocrResp.warnings,
    errorMessage: ocrResp.errorMessage,
    processedAt: new Date().toISOString(),
  };

  db.ocrResults.unshift(ocrRecord);
  report.ocrResultId = ocrRecord.id;
  report.ocrStatus = ocrRecord.status;
  report.status = 'Searching for Potential Matches';
  report.updatedAt = new Date().toISOString();

  addTrackingEvent(
    report.id,
    'OCR Processing',
    `OCR Status: ${ocrRecord.status}`,
    ocrRecord.status === 'OCR Completed'
      ? 'Readable text extracted for automated matching. OCR is not proof of identity.'
      : ocrRecord.warnings[0] || 'Saved securely for manual review without rejecting the report.',
  );

  const newMatches = runAutoMatchingForFound(report);

  notifyUser(
    req.session!.userId,
    'report',
    'Found NIC Report Submitted',
    `Report ${report.referenceNumber} saved securely. OCR status: ${ocrRecord.status}.`,
    report.referenceNumber,
    'reports',
    `Found NIC Report Confirmation — ${report.referenceNumber}`,
  );

  if (typeof req.body?.draftId === 'string') {
    db.drafts = db.drafts.filter((d) => !(d.id === req.body.draftId && d.userId === req.session!.userId));
  }

  addAuditLog({
    actorId: req.session!.userId,
    actorRole: 'user',
    action: 'FOUND_REPORT_CREATED',
    targetRef: report.referenceNumber,
    detail: `Created Found NIC report in ${district} (ocrStatus=${ocrRecord.status}, matches=${newMatches.length}).`,
  });
  addAdminNotification(
    'found_report',
    'New Found NIC Report',
    `Report ${report.referenceNumber} submitted in ${district} (OCR: ${ocrRecord.status}).`,
    report.referenceNumber,
  );
  saveDb();

  res.status(201).json({
    report,
    ocrResult: {
      status: ocrRecord.status,
      fields: {
        detectedLanguage: ocrRecord.fields.detectedLanguage,
        hasNic: Boolean(ocrRecord.fields.nicNumber),
        hasName: Boolean(ocrRecord.fields.fullName),
        nicMasked: ocrRecord.fields.nicNumber ? maskNic(ocrRecord.fields.nicNumber) : undefined,
      },
      warnings: ocrRecord.warnings,
      quality: frontDoc.qualityCheck,
    },
    newMatchesCount: newMatches.length,
  });
});

// ============================================================
// GUEST FOUND NIC REPORTING (NO LOGIN) & TOKEN TRACKING
// ============================================================

function resolveGuestReport(referenceNumber: unknown, trackingToken: unknown): FoundReport | null {
  const ref = sanitizeText(referenceNumber, 64).toUpperCase();
  const rawToken = sanitizeText(trackingToken, 128);
  if (!ref || !rawToken) return null;
  const db = getDb();
  const report = db.foundReports.find(
    (r) => r.isGuestReport && r.referenceNumber.toUpperCase() === ref,
  );
  if (!report) return null;
  if (!verifyGuestTrackingToken(rawToken, report.guestTrackingTokenHash)) return null;
  return report;
}

app.post('/api/public/reports/found', async (req, res) => {
  if (!checkRateLimit(clientIpKey(req, 'guest_found_submit'), 12, 60_000)) {
    res.status(429).json({ error: 'Too many submissions from this connection. Please wait a minute and retry.' });
    return;
  }
  const db = getDb();
  const foundDate = sanitizeText(req.body?.foundDate, 20);
  const foundLocation = sanitizeText(req.body?.foundLocation, 200);
  const district = sanitizeText(req.body?.district, 60);
  const additionalInfo = sanitizeText(req.body?.additionalInfo, 1000);
  const preferredLanguage = sanitizeText(req.body?.preferredLanguage, 40) || 'English';
  const handoverAvailability = sanitizeText(req.body?.handoverAvailability, 200);
  const handoverPreference = sanitizeText(req.body?.handoverPreference, 200);
  const contactMethod =
    req.body?.contactMethod === 'phone' || req.body?.contactMethod === 'other'
      ? req.body.contactMethod
      : 'email';
  const guestEmail = sanitizeText(req.body?.guestEmail, 160).toLowerCase();
  const guestContactDetail = sanitizeText(req.body?.finderContactInfo, 200);
  const frontImageData = typeof req.body?.frontImageData === 'string' ? req.body.frontImageData : '';
  const backImageData = typeof req.body?.backImageData === 'string' ? req.body.backImageData : '';

  if (!foundDate || !foundLocation || !district) {
    res.status(400).json({ error: 'Found date, approximate location, and district are required.' });
    return;
  }
  if (contactMethod === 'email') {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) {
      res.status(400).json({ error: 'Please provide a valid email address for recovery coordination notifications.' });
      return;
    }
  } else if (!guestContactDetail || guestContactDetail.length < 6) {
    res.status(400).json({ error: 'Please provide minimal contact details so we can coordinate handover if a match is found.' });
    return;
  }
  if (!frontImageData || !backImageData) {
    res.status(400).json({ error: 'Both front and back NIC images (photo, photocopy, or scan) are required.' });
    return;
  }

  // Exact same validation & private storage as authenticated uploads
  const frontSaved = validateAndSaveImage(frontImageData);
  if (!frontSaved.ok) {
    res.status(400).json({ error: `Front image: ${frontSaved.error}` });
    return;
  }
  const backSaved = validateAndSaveImage(backImageData);
  if (!backSaved.ok) {
    const p = resolvePrivateUpload(frontSaved.storedFileName!);
    if (p) fs.unlinkSync(p);
    res.status(400).json({ error: `Back image: ${backSaved.error}` });
    return;
  }

  const now = new Date().toISOString();
  const reportId = crypto.randomUUID();
  const guestPrincipalId = `guest:${reportId}`;
  const frontDocId = crypto.randomUUID();
  const backDocId = crypto.randomUUID();
  const { rawToken, tokenHash } = createGuestTrackingToken();

  const frontDoc: UploadedDocument = {
    id: frontDocId,
    reportId,
    ownerUserId: guestPrincipalId,
    side: 'front',
    mimeType: frontSaved.mimeType!,
    storedFileName: frontSaved.storedFileName!,
    originalSize: frontSaved.byteLength!,
    uploadedAt: now,
    qualityCheck: {
      readable: true,
      blurWarning: false,
      darknessWarning: false,
      orientationNote: 'Pending OCR evaluation',
      appearsToBeDocument: true,
    },
  };
  const backDoc: UploadedDocument = {
    id: backDocId,
    reportId,
    ownerUserId: guestPrincipalId,
    side: 'back',
    mimeType: backSaved.mimeType!,
    storedFileName: backSaved.storedFileName!,
    originalSize: backSaved.byteLength!,
    uploadedAt: now,
    qualityCheck: {
      readable: true,
      blurWarning: false,
      darknessWarning: false,
      orientationNote: 'Stored securely for authorized review',
      appearsToBeDocument: true,
    },
  };
  db.documents.push(frontDoc, backDoc);

  const report: FoundReport = {
    id: reportId,
    referenceNumber: generateReference('F'),
    userId: guestPrincipalId,
    isGuestReport: true,
    guestEmail: contactMethod === 'email' ? guestEmail : undefined,
    guestContactMethod: contactMethod,
    guestContactVerified: false,
    guestTrackingTokenHash: tokenHash,
    guestNotifications: [],
    foundDate,
    foundLocation,
    district,
    additionalInfo,
    frontDocId,
    backDocId,
    finderContactInfo: contactMethod === 'email' ? 'Guest email (private)' : guestContactDetail,
    preferredLanguage,
    handoverAvailability: handoverAvailability || 'To be confirmed upon match',
    handoverPreference: handoverPreference || 'Nearest authorized handover desk',
    ocrStatus: 'OCR Processing',
    status: 'OCR Processing',
    createdAt: now,
    updatedAt: now,
    expiresAt: addDaysIso(REPORT_VALIDITY_DAYS),
    renewalCount: 0,
  };

  db.foundReports.unshift(report);
  addTrackingEvent(
    report.id,
    'Report Submitted',
    'Guest Found NIC Report Submitted',
    'Submitted without registration. Front and back images stored securely outside public hosting.',
  );
  addTrackingEvent(
    report.id,
    'OCR Processing',
    'OCR Processing Started',
    'Analyzing uploaded front image for readable English, Sinhala, or Tamil fields.',
  );

  const ocrResp = await runNicOcrWithGemini(frontSaved.base64Payload!, frontSaved.mimeType!);
  frontDoc.qualityCheck = ocrResp.quality;

  const ocrRecord: OcrResult = {
    id: crypto.randomUUID(),
    reportId: report.id,
    documentId: frontDoc.id,
    status: ocrResp.status,
    extractedText: ocrResp.extractedText,
    fields: ocrResp.fields,
    warnings: ocrResp.warnings,
    errorMessage: ocrResp.errorMessage,
    processedAt: new Date().toISOString(),
  };
  db.ocrResults.unshift(ocrRecord);
  report.ocrResultId = ocrRecord.id;
  report.ocrStatus = ocrRecord.status;
  report.status = 'Searching for Potential Matches';
  report.updatedAt = new Date().toISOString();

  addTrackingEvent(
    report.id,
    'OCR Processing',
    `OCR Status: ${ocrRecord.status}`,
    ocrRecord.status === 'OCR Completed'
      ? 'Readable text extracted for automated matching. OCR is not proof of identity.'
      : ocrRecord.warnings[0] || 'Saved securely for manual review without rejecting the report.',
  );

  const newMatches = runAutoMatchingForFound(report);

  notifyGuestFinder(
    report,
    'report',
    'Found NIC Report Submitted',
    `Your guest report ${report.referenceNumber} was saved securely. OCR status: ${ocrRecord.status}. Save your private tracking token to check status and coordinate handover.`,
    report.referenceNumber,
    `Guest Found NIC Confirmation — ${report.referenceNumber}`,
  );

  addAuditLog({
    actorId: guestPrincipalId,
    actorRole: 'user',
    action: 'GUEST_FOUND_REPORT_CREATED',
    targetRef: report.referenceNumber,
    detail: `Guest Finder submitted report in ${district} (ocrStatus=${ocrRecord.status}, matches=${newMatches.length}).`,
  });
  addAdminNotification(
    'found_report',
    'New Guest Found NIC Report',
    `Guest report ${report.referenceNumber} submitted in ${district} (OCR: ${ocrRecord.status}).`,
    report.referenceNumber,
  );
  saveDb();

  // Raw tracking token is returned ONCE on creation and NEVER stored in plaintext
  res.status(201).json({
    referenceNumber: report.referenceNumber,
    trackingToken: rawToken,
    expiresAt: report.expiresAt,
    ocrResult: {
      status: ocrRecord.status,
      detectedLanguage: ocrRecord.fields.detectedLanguage,
      warnings: ocrRecord.warnings,
      quality: frontDoc.qualityCheck,
    },
    newMatchesCount: newMatches.length,
    smtpConfigured: isSmtpConfigured(),
    notice:
      'Keep your Reference Number and private Tracking Token safe. Together they authenticate your guest tracking view without requiring an account.',
  });
});

app.post('/api/public/guest-track/lookup', (req, res) => {
  if (!checkRateLimit(clientIpKey(req, 'guest_track_lookup'), 25, 60_000)) {
    res.status(429).json({ error: 'Too many tracking requests. Please wait a moment.' });
    return;
  }
  const report = resolveGuestReport(req.body?.referenceNumber, req.body?.trackingToken);
  if (!report) {
    res.status(401).json({
      error: 'Invalid Reference Number or Tracking Token. Both values are required to view a guest report.',
    });
    return;
  }
  const db = getDb();
  const events = db.trackingEvents
    .filter((e) => e.reportId === report.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const match = db.matches.find((m) => m.foundReportId === report.id && m.status !== 'Dismissed');
  let matchView = null;
  let messages: ControlledMessage[] = [];
  if (match) {
    const lost = db.lostReports.find((l) => l.id === match.lostReportId);
    const handover = db.handovers.find((h) => h.matchId === match.id);
    const ownerUser = lost ? db.users.find((u) => u.id === lost.userId) : undefined;
    const claim = db.claims.find((c) => c.matchId === match.id);
    messages = db.messages.filter((m) => m.matchId === match.id);
    matchView = {
      id: match.id,
      referenceNumber: match.referenceNumber,
      confidence: match.confidence,
      matchedFields: match.matchedFields,
      stage2UrgentActive: match.stage2UrgentActive,
      urgencyReason: match.stage2UrgentActive && lost ? lost.urgencyReason : '',
      status: match.status,
      finderResponse: match.finderResponse,
      finderResponseNote: match.finderResponseNote,
      ownerPreferredLanguage: ownerUser?.preferences.communicationLang || 'English',
      claimStatus: claim?.status || null,
      handover: handover || null,
    };
  }

  res.json({
    report: {
      id: report.id,
      referenceNumber: report.referenceNumber,
      foundDate: report.foundDate,
      foundLocation: report.foundLocation,
      district: report.district,
      preferredLanguage: report.preferredLanguage,
      handoverAvailability: report.handoverAvailability,
      handoverPreference: report.handoverPreference,
      ocrStatus: report.ocrStatus,
      status: report.status,
      createdAt: report.createdAt,
      expiresAt: report.expiresAt,
      closureReason: report.closureReason,
      contactMethod: report.guestContactMethod || 'email',
    },
    events,
    notifications: report.guestNotifications || [],
    match: matchView,
    messages,
    smtpConfigured: isSmtpConfigured(),
  });
});

app.post('/api/public/guest-track/finder-response', (req, res) => {
  const report = resolveGuestReport(req.body?.referenceNumber, req.body?.trackingToken);
  if (!report) {
    res.status(401).json({ error: 'Valid Reference Number and Tracking Token required.' });
    return;
  }
  const db = getDb();
  const match = db.matches.find((m) => m.foundReportId === report.id && m.id === req.body?.matchId);
  if (!match) {
    res.status(404).json({ error: 'Matching record not found for this guest report.' });
    return;
  }
  const allowedOptions: FinderResponseOption[] = [
    'can_handover_personally',
    'cannot_handover_personally',
    'need_more_time',
    'not_correct_match',
  ];
  const option = req.body?.option as FinderResponseOption;
  if (!allowedOptions.includes(option)) {
    res.status(400).json({ error: 'Invalid Finder response option.' });
    return;
  }
  const note = sanitizeText(req.body?.note, 400);
  const now = new Date().toISOString();
  match.finderResponse = option;
  match.finderResponseNote = note;
  match.finderRespondedAt = now;
  match.updatedAt = now;

  const lost = db.lostReports.find((l) => l.id === match.lostReportId);
  if (option === 'not_correct_match') {
    match.status = 'Dismissed';
    addTrackingEvent(report.id, 'Searching for Potential Matches', 'Marked Match Incorrect (Guest Finder)', `Match ${match.referenceNumber} dismissed.`);
    if (lost) {
      addTrackingEvent(lost.id, 'Searching for Potential Matches', 'Finder Marked Match Incorrect', `Match ${match.referenceNumber} dismissed by Finder.`);
    }
  } else {
    report.status = 'Handover Coordination';
    addTrackingEvent(report.id, 'Handover Coordination', 'Guest Finder Response Saved', `Response: ${option.replace(/_/g, ' ')}.`);
    if (lost) {
      lost.status = 'Handover Coordination';
      addTrackingEvent(lost.id, 'Handover Coordination', 'Finder Responded', `Response: ${option.replace(/_/g, ' ')}.`);
    }
  }
  if (lost) {
    notifyUser(
      lost.userId,
      'handover',
      'Finder Response Received',
      `Finder responded to match ${match.referenceNumber}: ${option.replace(/_/g, ' ')}.`,
      match.referenceNumber,
      'matches',
      `Finder Response Received — ${match.referenceNumber}`,
    );
  }
  addAuditLog({
    actorId: report.userId,
    actorRole: 'user',
    action: 'GUEST_FINDER_RESPONSE',
    targetRef: match.referenceNumber,
    detail: `Guest Finder selected ${option}.`,
  });
  saveDb();
  res.json({ match });
});

app.post('/api/public/guest-track/handover', (req, res) => {
  const report = resolveGuestReport(req.body?.referenceNumber, req.body?.trackingToken);
  if (!report) {
    res.status(401).json({ error: 'Valid Reference Number and Tracking Token required.' });
    return;
  }
  const db = getDb();
  const match = db.matches.find((m) => m.foundReportId === report.id && m.id === req.body?.matchId);
  if (!match) {
    res.status(404).json({ error: 'Matching record not found for this guest report.' });
    return;
  }
  const loc = db.handoverLocations.find((l) => l.id === sanitizeText(req.body?.locationId, 80));
  if (!loc) {
    res.status(400).json({ error: 'Please select a formally verified handover location.' });
    return;
  }
  const preferredDate = sanitizeText(req.body?.preferredDate, 20);
  const preferredTime = sanitizeText(req.body?.preferredTime, 20);
  const alternativeDateTime = sanitizeText(req.body?.alternativeDateTime, 80);
  const method = req.body?.method === 'authorized_alternative' ? 'authorized_alternative' : 'personal';
  if (!preferredDate || !preferredTime) {
    res.status(400).json({ error: 'Preferred date and time are required.' });
    return;
  }
  const now = new Date().toISOString();
  let handover = db.handovers.find((h) => h.matchId === match.id);
  if (handover) {
    handover.locationId = loc.id;
    handover.locationName = loc.name;
    handover.preferredDate = preferredDate;
    handover.preferredTime = preferredTime;
    handover.alternativeDateTime = alternativeDateTime;
    handover.method = method;
    handover.status = 'Rescheduled';
    handover.updatedAt = now;
  } else {
    handover = {
      id: crypto.randomUUID(),
      matchId: match.id,
      claimId: db.claims.find((c) => c.matchId === match.id)?.id,
      locationId: loc.id,
      locationName: loc.name,
      preferredDate,
      preferredTime,
      alternativeDateTime,
      method,
      notes: sanitizeText(req.body?.notes, 400),
      status: 'Planned',
      createdAt: now,
      updatedAt: now,
    };
    db.handovers.unshift(handover);
  }
  match.status = 'Handover Planned';
  report.status = 'Handover Planned';
  const lost = db.lostReports.find((l) => l.id === match.lostReportId);
  if (lost) {
    lost.status = 'Handover Planned';
    addTrackingEvent(lost.id, 'Handover Planned', 'Authorized Handover Planned', `${loc.name} · ${preferredDate} at ${preferredTime}.`);
    notifyUser(lost.userId, 'handover', 'Handover Location Selected', `${loc.name} scheduled for ${preferredDate} at ${preferredTime} (${match.referenceNumber}).`, match.referenceNumber, 'matches');
  }
  addTrackingEvent(report.id, 'Handover Planned', 'Authorized Handover Planned (Guest Finder)', `${loc.name} · ${preferredDate} at ${preferredTime}.`);
  saveDb();
  res.status(201).json({ handover });
});

app.post('/api/public/guest-track/messages', async (req, res) => {
  const report = resolveGuestReport(req.body?.referenceNumber, req.body?.trackingToken);
  if (!report) {
    res.status(401).json({ error: 'Valid Reference Number and Tracking Token required.' });
    return;
  }
  const db = getDb();
  const match = db.matches.find((m) => m.foundReportId === report.id && m.id === req.body?.matchId);
  if (!match) {
    res.status(404).json({ error: 'Matching record not found.' });
    return;
  }
  const rawText = sanitizeText(req.body?.text, 800);
  if (!rawText) {
    res.status(400).json({ error: 'Message text cannot be empty.' });
    return;
  }
  const { sanitized, redacted } = redactSensitiveMessageData(rawText);
  const lost = db.lostReports.find((l) => l.id === match.lostReportId);
  const ownerUser = lost ? db.users.find((u) => u.id === lost.userId) : undefined;
  const originalLang = report.preferredLanguage || 'English';
  const targetLang = ownerUser?.preferences.communicationLang || 'English';
  let translatedText: string | undefined;
  if (originalLang.toLowerCase() !== targetLang.toLowerCase()) {
    const tr = await translateWithGemini(sanitized, originalLang, targetLang, [match.referenceNumber]);
    if (tr.ok && tr.translatedText) {
      translatedText = tr.translatedText;
      db.translationCallCount += 1;
    }
  }
  const msg: ControlledMessage = {
    id: crypto.randomUUID(),
    matchId: match.id,
    senderUserId: report.userId,
    senderRole: 'finder',
    templateType: 'handover_note',
    originalText: sanitized,
    originalLang,
    translatedText,
    targetLang: translatedText ? targetLang : undefined,
    redactedWarning: redacted,
    createdAt: new Date().toISOString(),
  };
  db.messages.push(msg);
  if (lost) {
    notifyUser(lost.userId, 'handover', 'New Message from Finder', `You received a structured handover message regarding ${match.referenceNumber}.`, match.referenceNumber, 'matches');
  }
  saveDb();
  res.status(201).json({ message: msg, redacted });
});

app.post('/api/public/guest-track/close', (req, res) => {
  const report = resolveGuestReport(req.body?.referenceNumber, req.body?.trackingToken);
  if (!report) {
    res.status(401).json({ error: 'Valid Reference Number and Tracking Token required.' });
    return;
  }
  const db = getDb();
  const reason = sanitizeText(req.body?.reason, 160) || 'Guest Finder requested closure';
  const now = new Date().toISOString();
  report.status = 'Closed';
  report.closureReason = reason;
  report.closedAt = now;
  report.updatedAt = now;
  for (const m of db.matches) {
    if (m.foundReportId === report.id && m.status !== 'Recovery Completed' && m.status !== 'Cancelled') {
      m.status = 'Cancelled';
      const lost = db.lostReports.find((l) => l.id === m.lostReportId);
      if (lost) {
        notifyUser(lost.userId, 'report', 'Related Found Report Closed', `Match ${m.referenceNumber} was cancelled because the guest Finder closed their report (${reason}).`, m.referenceNumber, 'matches');
      }
    }
  }
  addTrackingEvent(report.id, 'Closed', 'Closure Requested by Guest Finder', `Reason: ${reason}. Audit history preserved.`);
  addAuditLog({
    actorId: report.userId,
    actorRole: 'user',
    action: 'GUEST_REPORT_CLOSED',
    targetRef: report.referenceNumber,
    detail: `Reason: ${reason}`,
  });
  saveDb();
  res.json({ ok: true, status: report.status });
});

// Link a previously submitted guest Found report to an authenticated user account
// ONLY after verifying ownership via the cryptographically secure tracking token (and matching email if present).
app.post('/api/reports/found/link-guest', requireAuth, (req: AuthedRequest, res) => {
  if (req.session!.role !== 'user') {
    res.status(403).json({ error: 'Only standard user accounts can link Found reports.' });
    return;
  }
  const report = resolveGuestReport(req.body?.referenceNumber, req.body?.trackingToken);
  if (!report) {
    res.status(401).json({ error: 'Invalid Reference Number or Tracking Token, or this report has already been linked.' });
    return;
  }
  if (report.guestEmail && req.currentUser!.email.toLowerCase() !== report.guestEmail.toLowerCase()) {
    res.status(403).json({
      error: 'Ownership verification failed: your account email must match the email provided when the guest report was submitted.',
    });
    return;
  }
  const db = getDb();
  const previousOwner = report.userId;
  report.userId = req.session!.userId;
  report.isGuestReport = false;
  report.guestTrackingTokenHash = undefined; // Retire old guest token once claimed
  report.updatedAt = new Date().toISOString();

  // Transfer private document record ownership so authorized viewing stays accurate
  for (const doc of db.documents) {
    if (doc.reportId === report.id && doc.ownerUserId === previousOwner) {
      doc.ownerUserId = req.session!.userId;
    }
  }
  // Transfer past guest notifications into user's inbox
  if (report.guestNotifications?.length) {
    for (const gn of report.guestNotifications) {
      db.notifications.unshift({
        id: gn.id,
        userId: req.session!.userId,
        category: gn.category,
        title: gn.title,
        message: gn.message,
        relatedRef: gn.relatedRef,
        relatedRoute: 'reports',
        read: gn.read,
        createdAt: gn.createdAt,
      });
    }
    report.guestNotifications = [];
  }

  addTrackingEvent(report.id, report.status, 'Report Linked to Registered Account', 'Ownership verified via tracking token. Guest link retired.');
  addAuditLog({
    actorId: req.session!.userId,
    actorRole: 'user',
    action: 'GUEST_REPORT_LINKED',
    targetRef: report.referenceNumber,
    detail: 'Guest Found report verified and transferred to registered user account.',
  });
  saveDb();
  res.json({ ok: true, referenceNumber: report.referenceNumber });
});

app.post('/api/ocr/retry/:reportId', requireAuth, async (req: AuthedRequest, res) => {
  const db = getDb();
  const report = db.foundReports.find((r) => r.id === req.params.reportId);
  if (!report) {
    res.status(404).json({ error: 'Found report not found.' });
    return;
  }
  if (req.session!.role !== 'admin' && report.userId !== req.session!.userId) {
    res.status(403).json({ error: 'Not authorized to retry OCR for this report.' });
    return;
  }
  const frontDoc = db.documents.find((d) => d.id === report.frontDocId);
  if (!frontDoc) {
    res.status(400).json({ error: 'Front image file is not stored on disk for this demonstration record.' });
    return;
  }
  const fullPath = resolvePrivateUpload(frontDoc.storedFileName);
  if (!fullPath) {
    res.status(404).json({ error: 'Uploaded document file is unavailable.' });
    return;
  }

  const base64 = fs.readFileSync(fullPath).toString('base64');
  const ocrResp = await runNicOcrWithGemini(base64, frontDoc.mimeType);
  frontDoc.qualityCheck = ocrResp.quality;

  const ocrRecord: OcrResult = {
    id: crypto.randomUUID(),
    reportId: report.id,
    documentId: frontDoc.id,
    status: ocrResp.status,
    extractedText: ocrResp.extractedText,
    fields: ocrResp.fields,
    warnings: ocrResp.warnings,
    errorMessage: ocrResp.errorMessage,
    processedAt: new Date().toISOString(),
  };
  db.ocrResults.unshift(ocrRecord);
  report.ocrResultId = ocrRecord.id;
  report.ocrStatus = ocrRecord.status;
  report.updatedAt = new Date().toISOString();

  const newMatches = runAutoMatchingForFound(report);
  addTrackingEvent(
    report.id,
    'OCR Processing',
    `OCR Retry: ${ocrRecord.status}`,
    ocrRecord.warnings[0] || 'OCR re-evaluation completed.',
  );
  saveDb();

  res.json({
    ocrStatus: ocrRecord.status,
    warnings: ocrRecord.warnings,
    quality: frontDoc.qualityCheck,
    newMatchesCount: newMatches.length,
  });
});

app.get('/api/reports/mine', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const uid = req.session!.userId;
  const lost = db.lostReports
    .filter((r) => r.userId === uid)
    .map((r) => ({ ...r, nicNumberMasked: maskNic(r.nicNumber) }));
  const found = db.foundReports
    .filter((r) => r.userId === uid)
    .map((r) => {
      const ocr = r.ocrResultId ? db.ocrResults.find((o) => o.id === r.ocrResultId) : undefined;
      return {
        ...r,
        ocrWarnings: ocr?.warnings || [],
      };
    });
  res.json({ lost, found });
});

app.post('/api/reports/:id/renew', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const uid = req.session!.userId;
  const lost = db.lostReports.find((r) => r.id === req.params.id && r.userId === uid);
  const found = db.foundReports.find((r) => r.id === req.params.id && r.userId === uid);
  const report = lost || found;
  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  if (report.status === 'Closed' || report.status === 'Recovery Completed') {
    res.status(400).json({ error: 'Closed or completed reports cannot be renewed.' });
    return;
  }

  report.expiresAt = addDaysIso(REPORT_VALIDITY_DAYS);
  report.renewalCount += 1;
  report.updatedAt = new Date().toISOString();
  addTrackingEvent(
    report.id,
    report.status,
    'Report Renewed',
    `Validity extended by ${REPORT_VALIDITY_DAYS} days (Renewal #${report.renewalCount}).`,
  );
  notifyUser(
    uid,
    'report',
    'Report Renewed',
    `${report.referenceNumber} has been renewed until ${report.expiresAt.slice(0, 10)}.`,
    report.referenceNumber,
    'reports',
  );
  addAuditLog({
    actorId: uid,
    actorRole: 'user',
    action: 'REPORT_RENEWED',
    targetRef: report.referenceNumber,
    detail: `Extended expiry to ${report.expiresAt.slice(0, 10)}.`,
  });
  saveDb();
  res.json({ report });
});

app.post('/api/reports/:id/close', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const uid = req.session!.userId;
  const reason = sanitizeText(req.body?.reason, 160) || 'User-requested closure';
  const lost = db.lostReports.find((r) => r.id === req.params.id && r.userId === uid);
  const found = db.foundReports.find((r) => r.id === req.params.id && r.userId === uid);
  const report = lost || found;
  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }

  const now = new Date().toISOString();
  report.status = 'Closed';
  report.closureReason = reason;
  report.closedAt = now;
  report.updatedAt = now;

  // Cancel any pending matches & handovers and notify the counterpart
  for (const m of db.matches) {
    if ((lost && m.lostReportId === lost.id) || (found && m.foundReportId === found.id)) {
      if (m.status !== 'Recovery Completed' && m.status !== 'Cancelled') {
        m.status = 'Cancelled';
        m.updatedAt = now;

        for (const h of db.handovers) {
          if (h.matchId === m.id && (h.status === 'Planned' || h.status === 'Rescheduled')) {
            h.status = 'Cancelled';
            h.updatedAt = now;
          }
        }

        if (lost) {
          const otherFound = db.foundReports.find((f) => f.id === m.foundReportId);
          if (otherFound?.isGuestReport) {
            notifyGuestFinder(
              otherFound,
              'report',
              'Related Lost Report Closed',
              `Match ${m.referenceNumber} has been cancelled because the Owner closed the Lost report (${reason}).`,
              m.referenceNumber,
            );
          } else if (otherFound) {
            notifyUser(
              otherFound.userId,
              'report',
              'Related Report Closed',
              `Match ${m.referenceNumber} has been cancelled because the linked report was closed (${reason}). Any pending handover arrangement is cancelled.`,
              m.referenceNumber,
              'matches',
            );
          }
        } else {
          const otherUserId = db.lostReports.find((l) => l.id === m.lostReportId)?.userId;
          if (otherUserId) {
            notifyUser(
              otherUserId,
              'report',
              'Related Report Closed',
              `Match ${m.referenceNumber} has been cancelled because the linked report was closed (${reason}). Any pending handover arrangement is cancelled.`,
              m.referenceNumber,
              'matches',
            );
          }
        }
      }
    }
  }

  addTrackingEvent(report.id, 'Closed', 'Report Closed', `Closed with reason: ${reason}. Audit history preserved.`);
  addAuditLog({
    actorId: uid,
    actorRole: 'user',
    action: 'REPORT_CLOSED',
    targetRef: report.referenceNumber,
    detail: `Reason: ${reason}`,
  });
  saveDb();
  res.json({ report });
});

// ============================================================
// MATCHES, FINDER RESPONSE, HANDOVERS, CONTROLLED MESSAGING
// ============================================================

function canUserAccessMatch(userId: string, role: string, matchId: string): {
  allowed: boolean;
  match?: ReturnType<typeof getDb>['matches'][number];
  lost?: LostReport;
  found?: FoundReport;
  viewerRole?: 'owner' | 'finder' | 'admin';
} {
  const db = getDb();
  const match = db.matches.find((m) => m.id === matchId);
  if (!match) return { allowed: false };
  const lost = db.lostReports.find((l) => l.id === match.lostReportId);
  const found = db.foundReports.find((f) => f.id === match.foundReportId);
  if (role === 'admin') return { allowed: true, match, lost, found, viewerRole: 'admin' };
  if (lost && lost.userId === userId) return { allowed: true, match, lost, found, viewerRole: 'owner' };
  if (found && found.userId === userId) return { allowed: true, match, lost, found, viewerRole: 'finder' };
  return { allowed: false };
}

app.get('/api/matches', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const uid = req.session!.userId;
  const enriched = db.matches
    .map((m) => {
      const lost = db.lostReports.find((l) => l.id === m.lostReportId);
      const found = db.foundReports.find((f) => f.id === m.foundReportId);
      const isOwner = lost?.userId === uid;
      const isFinder = found?.userId === uid;
      if (!isOwner && !isFinder) return null;

      const claim = db.claims.find((c) => c.matchId === m.id);
      const handover = db.handovers.find((h) => h.matchId === m.id);
      const otherUser = isOwner
        ? db.users.find((u) => u.id === found?.userId)
        : db.users.find((u) => u.id === lost?.userId);

      return {
        ...m,
        viewerRole: isOwner ? 'owner' : 'finder',
        lostSummary: lost
          ? {
              referenceNumber: lost.referenceNumber,
              district: lost.district,
              dateLost: lost.dateLost,
              urgency: lost.urgency,
              urgencyReason: isOwner ? lost.urgencyReason : m.stage2UrgentActive ? lost.urgencyReason : '',
              desiredTimeframe: lost.desiredTimeframe,
              preferredLanguage: lost.preferredLanguage,
              nicMasked: isOwner ? maskNic(lost.nicNumber) : 'Protected',
            }
          : null,
        foundSummary: found
          ? {
              referenceNumber: found.referenceNumber,
              district: found.district,
              foundDate: found.foundDate,
              handoverAvailability: found.handoverAvailability,
              handoverPreference: found.handoverPreference,
              preferredLanguage: found.preferredLanguage,
              ocrStatus: found.ocrStatus,
              // Never expose Finder's exact GPS/private contact details to Owner
            }
          : null,
        counterpartLanguage: isOwner
          ? (found?.isGuestReport ? found.preferredLanguage : otherUser?.preferences.communicationLang) || 'English'
          : otherUser?.preferences.communicationLang || 'English',
        claim: claim
          ? {
              id: claim.id,
              referenceNumber: claim.referenceNumber,
              status: claim.status,
              statusNote: claim.statusNote,
              createdAt: claim.createdAt,
            }
          : null,
        handover: handover || null,
      };
    })
    .filter(Boolean);

  res.json({ matches: enriched });
});

app.post('/api/matches/:id/finder-response', requireAuth, (req: AuthedRequest, res) => {
  const access = canUserAccessMatch(req.session!.userId, req.session!.role, req.params.id);
  if (!access.allowed || !access.match || !access.lost || !access.found) {
    res.status(403).json({ error: 'You are not authorized to respond to this match.' });
    return;
  }
  if (access.viewerRole !== 'finder') {
    res.status(403).json({ error: 'Only the Finder can submit a Finder response.' });
    return;
  }

  const allowedOptions: FinderResponseOption[] = [
    'can_handover_personally',
    'cannot_handover_personally',
    'need_more_time',
    'not_correct_match',
  ];
  const option = req.body?.option as FinderResponseOption;
  if (!allowedOptions.includes(option)) {
    res.status(400).json({ error: 'Invalid Finder response option.' });
    return;
  }
  const note = sanitizeText(req.body?.note, 400);
  const now = new Date().toISOString();

  access.match.finderResponse = option;
  access.match.finderResponseNote = note;
  access.match.finderRespondedAt = now;
  access.match.updatedAt = now;

  if (option === 'not_correct_match') {
    access.match.status = 'Dismissed';
    addTrackingEvent(access.lost.id, 'Searching for Potential Matches', 'Finder Marked Match Incorrect', `Match ${access.match.referenceNumber} dismissed by Finder.`);
    addTrackingEvent(access.found.id, 'Searching for Potential Matches', 'Marked Match Incorrect', `Match ${access.match.referenceNumber} dismissed.`);
  } else {
    access.lost.status = 'Handover Coordination';
    access.found.status = 'Handover Coordination';
    addTrackingEvent(access.lost.id, 'Handover Coordination', 'Finder Responded', `Response: ${option.replace(/_/g, ' ')}.`);
    addTrackingEvent(access.found.id, 'Handover Coordination', 'Finder Response Saved', `Response: ${option.replace(/_/g, ' ')}.`);
  }

  notifyUser(
    access.lost.userId,
    'handover',
    'Finder Response Received',
    `Finder responded to match ${access.match.referenceNumber}: ${option.replace(/_/g, ' ')}.`,
    access.match.referenceNumber,
    'matches',
    `Finder Response Received — ${access.match.referenceNumber}`,
  );
  addAuditLog({
    actorId: req.session!.userId,
    actorRole: 'user',
    action: 'FINDER_RESPONSE',
    targetRef: access.match.referenceNumber,
    detail: `Option=${option}`,
  });
  saveDb();

  res.json({ match: access.match });
});

app.post('/api/handovers', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const matchId = sanitizeText(req.body?.matchId, 80);
  const access = canUserAccessMatch(req.session!.userId, req.session!.role, matchId);
  if (!access.allowed || !access.match || !access.lost || !access.found) {
    res.status(403).json({ error: 'Not authorized to arrange handover for this match.' });
    return;
  }

  const locationId = sanitizeText(req.body?.locationId, 80);
  const loc = db.handoverLocations.find((l) => l.id === locationId);
  if (!loc) {
    res.status(400).json({ error: 'Please select a formally verified handover location from the approved list.' });
    return;
  }

  const preferredDate = sanitizeText(req.body?.preferredDate, 20);
  const preferredTime = sanitizeText(req.body?.preferredTime, 20);
  const alternativeDateTime = sanitizeText(req.body?.alternativeDateTime, 80);
  const method = req.body?.method === 'authorized_alternative' ? 'authorized_alternative' : 'personal';
  const notes = sanitizeText(req.body?.notes, 400);

  if (!preferredDate || !preferredTime) {
    res.status(400).json({ error: 'Please select a preferred date and time.' });
    return;
  }

  const now = new Date().toISOString();
  let handover = db.handovers.find((h) => h.matchId === matchId);
  if (handover) {
    handover.locationId = loc.id;
    handover.locationName = loc.name;
    handover.preferredDate = preferredDate;
    handover.preferredTime = preferredTime;
    handover.alternativeDateTime = alternativeDateTime;
    handover.method = method;
    handover.notes = notes;
    handover.status = 'Rescheduled';
    handover.updatedAt = now;
  } else {
    handover = {
      id: crypto.randomUUID(),
      matchId,
      claimId: db.claims.find((c) => c.matchId === matchId)?.id,
      locationId: loc.id,
      locationName: loc.name,
      preferredDate,
      preferredTime,
      alternativeDateTime,
      method,
      notes,
      status: 'Planned',
      createdAt: now,
      updatedAt: now,
    };
    db.handovers.unshift(handover);
  }

  access.match.status = 'Handover Planned';
  access.match.updatedAt = now;
  access.lost.status = 'Handover Planned';
  access.found.status = 'Handover Planned';

  addTrackingEvent(
    access.lost.id,
    'Handover Planned',
    'Authorized Handover Planned',
    `${loc.name} · ${preferredDate} at ${preferredTime}. (Selecting a location does not confirm handover completion.)`,
  );
  addTrackingEvent(
    access.found.id,
    'Handover Planned',
    'Authorized Handover Planned',
    `${loc.name} · ${preferredDate} at ${preferredTime}.`,
  );

  const notifyOther = access.viewerRole === 'owner' ? access.found.userId : access.lost.userId;
  if (access.viewerRole === 'owner' && access.found.isGuestReport) {
    notifyGuestFinder(
      access.found,
      'handover',
      handover.status === 'Rescheduled' ? 'Handover Date/Time Updated' : 'Handover Location Selected',
      `${loc.name} scheduled for ${preferredDate} at ${preferredTime} (${access.match.referenceNumber}).`,
      access.match.referenceNumber,
      `Handover Arrangement Updated — ${access.match.referenceNumber}`,
    );
  } else {
    notifyUser(
      notifyOther,
      'handover',
      handover.status === 'Rescheduled' ? 'Handover Date/Time Updated' : 'Handover Location Selected',
      `${loc.name} scheduled for ${preferredDate} at ${preferredTime} (${access.match.referenceNumber}).`,
      access.match.referenceNumber,
      'matches',
      `Handover Arrangement Updated — ${access.match.referenceNumber}`,
    );
  }
  addAuditLog({
    actorId: req.session!.userId,
    actorRole: 'user',
    action: 'HANDOVER_PLANNED',
    targetRef: access.match.referenceNumber,
    detail: `Location=${loc.name}, date=${preferredDate} ${preferredTime}, method=${method}.`,
  });
  saveDb();

  res.status(201).json({ handover });
});

app.get('/api/matches/:id/messages', requireAuth, (req: AuthedRequest, res) => {
  const access = canUserAccessMatch(req.session!.userId, req.session!.role, req.params.id);
  if (!access.allowed) {
    res.status(403).json({ error: 'Not authorized to view these messages.' });
    return;
  }
  const db = getDb();
  const messages = db.messages.filter((m) => m.matchId === req.params.id);
  res.json({ messages });
});

app.post('/api/matches/:id/messages', requireAuth, async (req: AuthedRequest, res) => {
  const access = canUserAccessMatch(req.session!.userId, req.session!.role, req.params.id);
  if (!access.allowed || !access.match || !access.lost || !access.found) {
    res.status(403).json({ error: 'Not authorized to send messages for this match.' });
    return;
  }
  const rawText = sanitizeText(req.body?.text, 800);
  if (!rawText) {
    res.status(400).json({ error: 'Message text cannot be empty.' });
    return;
  }

  const templateType: ControlledMessage['templateType'] =
    req.body?.templateType === 'scheduling_request' ||
    req.body?.templateType === 'reschedule_request' ||
    req.body?.templateType === 'status_update' ||
    req.body?.templateType === 'availability_update'
      ? req.body.templateType
      : 'handover_note';

  const { sanitized, redacted } = redactSensitiveMessageData(rawText);
  const db = getDb();
  const senderUser = db.users.find((u) => u.id === req.session!.userId);
  const recipientId = access.viewerRole === 'owner' ? access.found.userId : access.lost.userId;
  const recipientUser = db.users.find((u) => u.id === recipientId);

  const originalLang = sanitizeText(req.body?.sourceLang, 40) || senderUser?.preferences.communicationLang || 'English';
  const targetLang =
    access.viewerRole === 'owner' && access.found.isGuestReport
      ? access.found.preferredLanguage || 'English'
      : recipientUser?.preferences.communicationLang || 'English';

  let translatedText: string | undefined;
  if (originalLang.toLowerCase() !== targetLang.toLowerCase()) {
    const tr = await translateWithGemini(sanitized, originalLang, targetLang, [access.match.referenceNumber]);
    if (tr.ok && tr.translatedText) {
      translatedText = tr.translatedText;
      db.translationCallCount += 1;
    }
  }

  const msg: ControlledMessage = {
    id: crypto.randomUUID(),
    matchId: access.match.id,
    senderUserId: req.session!.userId,
    senderRole: access.viewerRole!,
    templateType,
    originalText: sanitized,
    originalLang,
    translatedText,
    targetLang: translatedText ? targetLang : undefined,
    redactedWarning: redacted,
    createdAt: new Date().toISOString(),
  };

  db.messages.push(msg);
  if (access.viewerRole === 'owner' && access.found.isGuestReport) {
    notifyGuestFinder(
      access.found,
      'handover',
      'New Coordination Message',
      `You received a structured handover message regarding ${access.match.referenceNumber}.`,
      access.match.referenceNumber,
    );
  } else {
    notifyUser(
      recipientId,
      'handover',
      'New Coordination Message',
      `You received a structured handover message regarding ${access.match.referenceNumber}.`,
      access.match.referenceNumber,
      'matches',
    );
  }
  saveDb();

  res.status(201).json({ message: msg, redacted });
});

app.patch('/api/matches/:matchId/messages/:msgId/translation', requireAuth, (req: AuthedRequest, res) => {
  const access = canUserAccessMatch(req.session!.userId, req.session!.role, req.params.matchId);
  if (!access.allowed) {
    res.status(403).json({ error: 'Not authorized.' });
    return;
  }
  const db = getDb();
  const msg = db.messages.find((m) => m.id === req.params.msgId && m.matchId === req.params.matchId);
  if (!msg) {
    res.status(404).json({ error: 'Message not found.' });
    return;
  }
  const corrected = sanitizeText(req.body?.translatedText, 800);
  if (!corrected) {
    res.status(400).json({ error: 'Corrected translation cannot be empty.' });
    return;
  }
  msg.translatedText = redactSensitiveMessageData(corrected).sanitized;
  msg.translationCorrected = true;
  saveDb();
  res.json({ message: msg });
});

// ============================================================
// OWNER CLAIMS
// ============================================================

app.get('/api/claims', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const claims = db.claims
    .filter((c) => c.ownerUserId === req.session!.userId)
    .map((c) => {
      const lost = db.lostReports.find((l) => l.id === c.lostReportId);
      const match = db.matches.find((m) => m.id === c.matchId);
      return {
        ...c,
        lostRef: lost?.referenceNumber,
        matchRef: match?.referenceNumber,
      };
    });
  res.json({ claims });
});

app.post('/api/claims', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const matchId = sanitizeText(req.body?.matchId, 80);
  const supportingInfo = sanitizeText(req.body?.supportingInfo, 1000);
  const additionalEvidence = sanitizeText(req.body?.additionalEvidence, 600);
  const accuracyConfirmed = Boolean(req.body?.accuracyConfirmed);

  if (!accuracyConfirmed) {
    res.status(400).json({ error: 'Please confirm that the information provided is accurate.' });
    return;
  }
  if (supportingInfo.length < 10) {
    res.status(400).json({ error: 'Please provide supporting information to help verify your claim.' });
    return;
  }

  const match = db.matches.find((m) => m.id === matchId);
  if (!match) {
    res.status(404).json({ error: 'Potential match not found.' });
    return;
  }
  const lost = db.lostReports.find((l) => l.id === match.lostReportId);
  const found = db.foundReports.find((f) => f.id === match.foundReportId);
  if (!lost || lost.userId !== req.session!.userId) {
    res.status(403).json({ error: 'Only the Owner of the linked Lost NIC report can submit a claim.' });
    return;
  }
  if (db.claims.some((c) => c.matchId === match.id)) {
    res.status(409).json({ error: 'A recovery claim has already been submitted for this match.' });
    return;
  }

  const now = new Date().toISOString();
  const claim: ClaimRecord = {
    id: crypto.randomUUID(),
    referenceNumber: generateReference('C'),
    matchId: match.id,
    lostReportId: lost.id,
    ownerUserId: req.session!.userId,
    supportingInfo,
    additionalEvidence,
    accuracyConfirmed: true,
    status: 'Claim Submitted',
    statusNote:
      'Your claim has been queued for human review. OCR similarity and urgency never automatically approve a claim.',
    simulatedVerificationLabel: 'Academic prototype simulation — no real government verification claimed.',
    createdAt: now,
    updatedAt: now,
  };

  db.claims.unshift(claim);
  match.status = 'Claim Submitted';
  match.updatedAt = now;
  lost.status = 'Claim Submitted';
  lost.updatedAt = now;

  addTrackingEvent(
    lost.id,
    'Claim Submitted',
    'Recovery Claim Submitted',
    `Claim ${claim.referenceNumber} submitted and awaiting authorized human review.`,
  );

  notifyUser(
    lost.userId,
    'claim',
    'Recovery Claim Submitted',
    `Claim ${claim.referenceNumber} has been submitted for match ${match.referenceNumber}.`,
    claim.referenceNumber,
    'claims',
    `Claim Submitted — ${claim.referenceNumber}`,
  );
  if (found) {
    if (found.isGuestReport) {
      notifyGuestFinder(
        found,
        'claim',
        'Owner Submitted a Claim',
        `A recovery claim was submitted for match ${match.referenceNumber}. Please open your secure tracking link to respond with your handover preference.`,
        match.referenceNumber,
      );
    } else {
      notifyUser(
        found.userId,
        'claim',
        'Owner Submitted a Claim',
        `A recovery claim was submitted for match ${match.referenceNumber}. Please select your preferred handover option when ready.`,
        match.referenceNumber,
        'matches',
      );
    }
  }

  addAuditLog({
    actorId: req.session!.userId,
    actorRole: 'user',
    action: 'CLAIM_SUBMITTED',
    targetRef: claim.referenceNumber,
    detail: `Submitted against match ${match.referenceNumber}.`,
  });
  saveDb();

  res.status(201).json({ claim });
});

// ============================================================
// NOTIFICATIONS & TRACKING
// ============================================================

app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const list = db.notifications.filter((n) => n.userId === req.session!.userId);
  const unreadCount = list.filter((n) => !n.read).length;
  res.json({ notifications: list, unreadCount, smtpConfigured: isSmtpConfigured() });
});

app.post('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const n = db.notifications.find((item) => item.id === req.params.id && item.userId === req.session!.userId);
  if (!n) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  n.read = true;
  saveDb();
  res.json({ ok: true });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  for (const n of db.notifications) {
    if (n.userId === req.session!.userId) n.read = true;
  }
  saveDb();
  res.json({ ok: true });
});

app.get('/api/tracking/:ref', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const ref = sanitizeText(req.params.ref, 80).toUpperCase();
  const lost = db.lostReports.find((r) => r.referenceNumber.toUpperCase() === ref || r.id.toUpperCase() === ref);
  const found = db.foundReports.find((r) => r.referenceNumber.toUpperCase() === ref || r.id.toUpperCase() === ref);
  const report = lost || found;

  if (!report) {
    res.status(404).json({ error: 'No report found matching that reference number.' });
    return;
  }
  // Strict access check: users CANNOT view another user's private report by changing URL/reference
  if (req.session!.role !== 'admin' && report.userId !== req.session!.userId) {
    res.status(403).json({ error: 'Access denied. You can only track your own reports.' });
    return;
  }

  const events = db.trackingEvents
    .filter((e) => e.reportId === report.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const relatedNotifications = db.notifications.filter(
    (n) => n.userId === report.userId && (n.relatedRef === report.referenceNumber || n.message.includes(report.referenceNumber)),
  );

  res.json({
    reportType: lost ? 'lost' : 'found',
    report: {
      id: report.id,
      referenceNumber: report.referenceNumber,
      district: report.district,
      status: report.status,
      createdAt: report.createdAt,
      expiresAt: report.expiresAt,
      urgency: lost?.urgency,
      stage2UrgencyActive: lost?.stage2UrgencyActive,
      ocrStatus: found?.ocrStatus,
      closureReason: report.closureReason,
    },
    events,
    relatedNotifications,
  });
});

// ============================================================
// SUPPORT & SUSPICIOUS ACTIVITY
// ============================================================

app.post('/api/support', (req: AuthedRequest, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = getSession(token);
  const category = req.body?.category;
  const validCat: SupportRequest['category'] =
    category === 'technical' || category === 'feedback' || category === 'recovery_feedback' ? category : 'contact';
  const subject = sanitizeText(req.body?.subject, 160);
  const message = sanitizeText(req.body?.message, 1500);
  const contactEmail = sanitizeText(req.body?.contactEmail, 160);

  if (!subject || !message) {
    res.status(400).json({ error: 'Subject and message are required.' });
    return;
  }

  const db = getDb();
  const entry: SupportRequest = {
    id: crypto.randomUUID(),
    userId: session?.userId,
    category: validCat,
    subject,
    message,
    contactEmail: contactEmail || undefined,
    status: 'Open',
    createdAt: new Date().toISOString(),
  };
  db.supportRequests.unshift(entry);
  saveDb();
  res.status(201).json({ request: entry });
});

app.post('/api/suspicious', (req: AuthedRequest, res) => {
  const token = extractBearerToken(req.headers.authorization);
  const session = getSession(token);
  const relatedRef = sanitizeText(req.body?.relatedRef, 80);
  const reason = sanitizeText(req.body?.reason, 160);
  const details = sanitizeText(req.body?.details, 1000);

  if (!reason || !details) {
    res.status(400).json({ error: 'Reason and details are required to report suspicious activity.' });
    return;
  }

  const db = getDb();
  const item: SuspiciousActivityReport = {
    id: crypto.randomUUID(),
    reporterUserId: session?.userId,
    relatedRef: relatedRef || 'Not specified',
    reason,
    details,
    status: 'Open',
    createdAt: new Date().toISOString(),
  };
  db.suspiciousReports.unshift(item);
  addAuditLog({
    actorId: session?.userId || 'anonymous',
    actorRole: session?.role || 'user',
    action: 'SUSPICIOUS_REPORT_FILED',
    targetRef: item.relatedRef,
    detail: `Flagged for authorized review: ${reason}`,
  });
  saveDb();
  res.status(201).json({ report: item });
});

// ============================================================
// PROTECTED ADMIN CONSOLE ROUTES
// ============================================================

app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const db = getDb();
  const norm = (s: ClaimStatus) => normalizeClaimDisplayStatus(s);
  const pendingClaims = db.claims.filter((c) => norm(c.status) === 'Pending').length;
  const claimsUnderReview = db.claims.filter((c) => norm(c.status) === 'Under Review' || norm(c.status) === 'Additional Information Required').length;
  const approvedClaims = db.claims.filter((c) => norm(c.status) === 'Approved').length;
  const rejectedClaims = db.claims.filter((c) => norm(c.status) === 'Rejected').length;
  const nowMs = Date.now();
  const activeReports =
    db.lostReports.filter((r) => r.status !== 'Closed' && r.status !== 'Archived' && r.status !== 'Expired' && r.status !== 'Recovery Completed').length +
    db.foundReports.filter((r) => r.status !== 'Closed' && r.status !== 'Archived' && r.status !== 'Expired' && r.status !== 'Recovery Completed').length;
  const expiredReports =
    db.lostReports.filter((r) => r.status === 'Expired' || new Date(r.expiresAt).getTime() < nowMs).length +
    db.foundReports.filter((r) => r.status === 'Expired' || new Date(r.expiresAt).getTime() < nowMs).length;

  res.json({
    counts: {
      users: db.users.length,
      lostReports: db.lostReports.length,
      foundReports: db.foundReports.length,
      guestFoundReports: db.foundReports.filter((f) => Boolean(f.isGuestReport)).length,
      pendingClaims,
      claimsUnderReview,
      approvedClaims,
      rejectedClaims,
      activeReports,
      expiredReports,
      openClaims: pendingClaims + claimsUnderReview,
      ocrFailures: db.ocrResults.filter((o) => o.status === 'OCR Failed' || o.status === 'Manual Review Required').length,
      activeMatches: db.matches.filter((m) => m.status !== 'Cancelled' && m.status !== 'Dismissed').length,
      pendingHandovers: db.handovers.filter((h) => h.status !== 'Recovery Completed' && h.status !== 'Cancelled').length,
      openSuspicious: db.suspiciousReports.filter((s) => s.status === 'Open').length,
      openSupport: db.supportRequests.filter((s) => s.status === 'Open').length,
      verifiedLocations: db.handoverLocations.length,
      unreadAdminNotifications: (db.adminNotifications || []).filter((n) => !n.read).length,
      translationCalls: db.translationCallCount,
    },
    recentActivities: db.auditLogs.slice(0, 10),
    smtpConfigured: isSmtpConfigured(),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'),
  });
});

app.get('/api/admin/workspace', requireAdmin, (_req, res) => {
  const db = getDb();
  res.json({
    adminAccount: db.adminAccount
      ? {
          id: db.adminAccount.id,
          username: db.adminAccount.username,
          email: db.adminAccount.email,
          fullName: db.adminAccount.fullName,
          contactInfo: db.adminAccount.contactInfo,
          websiteLang: db.adminAccount.websiteLang,
          notifyOnNewReports: db.adminAccount.notifyOnNewReports,
          notifyOnNewClaims: db.adminAccount.notifyOnNewClaims,
        }
      : {
          id: 'admin-console',
          username: 'admin',
          email: '',
          fullName: 'Administrator',
          contactInfo: '',
          websiteLang: 'en',
          notifyOnNewReports: true,
          notifyOnNewClaims: true,
        },
    appSettings: { reportExpiryDays: getReportExpiryDays() },
    adminNotifications: db.adminNotifications || [],
    users: db.users.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      role: u.role,
      createdAt: u.createdAt,
      closureRequested: u.closureRequested,
      websiteLang: u.preferences.websiteLang,
      lostCount: db.lostReports.filter((l) => l.userId === u.id).length,
      foundCount: db.foundReports.filter((f) => f.userId === u.id).length,
    })),
    lostReports: db.lostReports.map((r) => ({ ...r, nicNumberMasked: maskNic(r.nicNumber) })),
    foundReports: db.foundReports.map(({ guestTrackingTokenHash: _stripped, ...safeFound }) => safeFound),
    ocrResults: db.ocrResults,
    matches: db.matches,
    claims: db.claims.map((c) => ({
      ...c,
      displayStatus: normalizeClaimDisplayStatus(c.status),
    })),
    handovers: db.handovers,
    locations: db.handoverLocations,
    supportRequests: db.supportRequests,
    suspiciousReports: db.suspiciousReports,
    auditLogs: db.auditLogs.slice(0, 180),
    emailLogs: db.emailLogs.slice(0, 100),
  });
});

app.patch('/api/admin/claims/:id', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  const claim = db.claims.find((c) => c.id === req.params.id);
  if (!claim) {
    res.status(404).json({ error: 'Claim not found.' });
    return;
  }
  const allowed: ClaimStatus[] = [
    'Pending',
    'Under Review',
    'Additional Information Required',
    'Approved',
    'Rejected',
    'Recovery Completed',
    'Closed',
    'Claim Submitted',
    'Claim Under Review',
    'Verification Pending',
    'Claim Approved',
    'Claim Rejected',
  ];
  const nextStatus = req.body?.status as ClaimStatus;
  if (!allowed.includes(nextStatus)) {
    res.status(400).json({ error: 'Invalid claim status.' });
    return;
  }
  const displayStatus = normalizeClaimDisplayStatus(nextStatus);
  const publicInstruction = sanitizeText(
    req.body?.publicInstruction ?? req.body?.statusNote ?? '',
    500,
  );
  const internalAdminNote =
    typeof req.body?.internalAdminNote === 'string'
      ? sanitizeText(req.body.internalAdminNote, 600)
      : undefined;
  const decisionReason =
    typeof req.body?.decisionReason === 'string'
      ? sanitizeText(req.body.decisionReason, 400)
      : undefined;

  const now = new Date().toISOString();
  claim.status = displayStatus as ClaimStatus;
  claim.publicInstruction =
    publicInstruction ||
    `Updated to ${displayStatus} (simulated application-level review).`;
  claim.statusNote = claim.publicInstruction;
  if (internalAdminNote !== undefined) claim.internalAdminNote = internalAdminNote;
  if (decisionReason !== undefined) claim.decisionReason = decisionReason;
  claim.reviewedBy = db.adminAccount?.username || req.session!.userId;
  claim.updatedAt = now;
  if (['Approved', 'Rejected', 'Recovery Completed', 'Closed'].includes(displayStatus)) {
    claim.decisionAt = now;
  }
  if (!claim.claimHistory) claim.claimHistory = [];
  claim.claimHistory.push({
    status: displayStatus,
    message: claim.publicInstruction,
    createdAt: now,
  });

  // On Recovery Completed, close linked Found report while keeping audit history
  if (displayStatus === 'Recovery Completed') {
    const linkedMatch = claim.matchId ? db.matches.find((m) => m.id === claim.matchId) : undefined;
    const foundId = claim.foundReportId || linkedMatch?.foundReportId;
    const found = foundId ? db.foundReports.find((f) => f.id === foundId) : undefined;
    if (found && found.status !== 'Closed') {
      found.status = 'Closed';
      found.closureReason = `Recovery completed via claim ${claim.referenceNumber}`;
      found.closedAt = now;
      found.updatedAt = now;
      addTrackingEvent(found.id, 'Closed', 'Report Closed — Recovery Completed', found.closureReason);
      addAdminNotification('closure', 'Found Report Closed (Recovery Completed)', `${found.referenceNumber} closed after claim ${claim.referenceNumber} completed.`, found.referenceNumber);
    }
  }

  const lost = claim.lostReportId ? db.lostReports.find((l) => l.id === claim.lostReportId) : undefined;
  if (lost && (displayStatus === 'Under Review' || displayStatus === 'Approved' || displayStatus === 'Rejected' || displayStatus === 'Recovery Completed')) {
    const mappedStage = displayStatus === 'Under Review' ? 'Claim Under Review' : displayStatus === 'Recovery Completed' ? 'Recovery Completed' : lost.status;
    lost.status = mappedStage;
    lost.updatedAt = now;
    addTrackingEvent(lost.id, mappedStage, `Claim Status: ${displayStatus}`, claim.publicInstruction);
  }

  if (!claim.isGuestClaim && !claim.ownerUserId.startsWith('guest-claim:')) {
    notifyUser(
      claim.ownerUserId,
      'claim',
      `Claim ${displayStatus}: ${claim.referenceNumber}`,
      `Claim ${claim.referenceNumber} status changed to "${displayStatus}". ${claim.publicInstruction}`,
      claim.referenceNumber,
      'claims',
      `Claim Status Update — ${claim.referenceNumber}`,
    );
  } else if (claim.claimantContactEmail) {
    db.emailLogs.unshift({
      id: crypto.randomUUID(),
      recipientUserId: claim.ownerUserId,
      recipientMasked: maskEmailForLog(claim.claimantContactEmail),
      subject: `Claim ${displayStatus} — ${claim.referenceNumber}`,
      relatedRef: claim.referenceNumber,
      language: 'English',
      status: isSmtpConfigured() ? 'Pending' : 'Not Configured',
      reason: isSmtpConfigured()
        ? 'Queued for SMTP delivery.'
        : 'SMTP not configured; claimant can check status using their Claim ID.',
      createdAt: now,
    });
  }

  const auditAction =
    displayStatus === 'Approved'
      ? 'CLAIM_APPROVED'
      : displayStatus === 'Rejected'
        ? 'CLAIM_REJECTED'
        : displayStatus === 'Additional Information Required'
          ? 'CLAIM_INFO_REQUESTED'
          : 'CLAIM_STATUS_CHANGED';

  addAuditLog({
    actorId: db.adminAccount?.username || req.session!.userId,
    actorRole: 'admin',
    action: auditAction,
    targetRef: claim.referenceNumber,
    detail: `Updated claim ${claim.referenceNumber} to ${displayStatus}${decisionReason ? ` · Reason: ${decisionReason}` : ''}.`,
  });
  saveDb();
  res.json({ claim: { ...claim, displayStatus } });
});

// Admin report status / close / reopen / mark duplicate
app.patch('/api/admin/reports/:type/:id', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  const reportType = req.params.type;
  const reportId = req.params.id;
  if (reportType !== 'lost' && reportType !== 'found') {
    res.status(400).json({ error: 'Invalid report type.' });
    return;
  }
  const report =
    reportType === 'lost'
      ? db.lostReports.find((r) => r.id === reportId)
      : db.foundReports.find((r) => r.id === reportId);
  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  const action = sanitizeText(req.body?.action, 40);
  const reason = sanitizeText(req.body?.reason, 300);
  const now = new Date().toISOString();

  if (action === 'mark_duplicate') {
    report.isSuspectedDuplicate = true;
    report.updatedAt = now;
    addAuditLog({
      actorId: db.adminAccount?.username || req.session!.userId,
      actorRole: 'admin',
      action: 'REPORT_MARKED_DUPLICATE',
      targetRef: report.referenceNumber,
      detail: reason || 'Flagged as suspected duplicate for review.',
    });
  } else if (action === 'close') {
    report.status = 'Closed';
    report.closureReason = reason || 'Closed by administrator';
    report.closedAt = now;
    report.updatedAt = now;
    addTrackingEvent(report.id, 'Closed', 'Report Closed by Administrator', report.closureReason);
    addAdminNotification('closure', 'Report Closed', `${report.referenceNumber} was closed (${report.closureReason}).`, report.referenceNumber);
    addAuditLog({
      actorId: db.adminAccount?.username || req.session!.userId,
      actorRole: 'admin',
      action: 'REPORT_CLOSED',
      targetRef: report.referenceNumber,
      detail: report.closureReason,
    });
  } else if (action === 'reopen') {
    report.status = 'Searching for Potential Matches';
    report.expiresAt = new Date(Date.now() + getReportExpiryDays() * 24 * 60 * 60 * 1000).toISOString();
    report.updatedAt = now;
    addTrackingEvent(report.id, report.status, 'Report Reopened by Administrator', `Extended by ${getReportExpiryDays()} days.`);
    addAuditLog({
      actorId: db.adminAccount?.username || req.session!.userId,
      actorRole: 'admin',
      action: 'REPORT_REOPENED',
      targetRef: report.referenceNumber,
      detail: `Reopened and extended validity by ${getReportExpiryDays()} days.`,
    });
  } else if (action === 'archive') {
    report.status = 'Archived';
    report.archived = true;
    report.archivedAt = now;
    report.archivedReason = reason || 'Archived by administrator (images and history preserved)';
    report.updatedAt = now;
    for (const m of db.matches) {
      const hit = reportType === 'lost' ? m.lostReportId === report.id : m.foundReportId === report.id;
      if (hit && m.status !== 'Recovery Completed') {
        m.status = 'Cancelled';
        for (const h of db.handovers) {
          if (h.matchId === m.id && h.status !== 'Recovery Completed') h.status = 'Cancelled';
        }
      }
    }
    addTrackingEvent(report.id, 'Archived', 'Report Archived by Administrator', report.archivedReason);
    addAuditLog({
      actorId: db.adminAccount?.username || req.session!.userId,
      actorRole: 'admin',
      action: 'REPORT_ARCHIVED',
      targetRef: report.referenceNumber,
      detail: `Archived ${reportType} report ${report.referenceNumber}: ${report.archivedReason}`,
    });
  } else if (action === 'close_recovered') {
    report.status = 'Closed';
    report.closureReason = reason || 'Closed after successful recovery';
    report.closedAt = now;
    report.updatedAt = now;
    addTrackingEvent(report.id, 'Closed', 'Report Closed After Successful Recovery', report.closureReason);
    addAdminNotification('closure', 'Report Closed (Recovered)', `${report.referenceNumber} closed after successful recovery.`, report.referenceNumber);
    addAuditLog({
      actorId: db.adminAccount?.username || req.session!.userId,
      actorRole: 'admin',
      action: 'REPORT_CLOSED_RECOVERED',
      targetRef: report.referenceNumber,
      detail: report.closureReason,
    });
  } else if (action === 'expire') {
    report.status = 'Expired';
    report.updatedAt = now;
    addTrackingEvent(report.id, 'Expired', 'Report Marked Expired', reason || 'Retention period elapsed.');
    addAuditLog({
      actorId: db.adminAccount?.username || req.session!.userId,
      actorRole: 'admin',
      action: 'REPORT_EXPIRED',
      targetRef: report.referenceNumber,
      detail: reason || 'Marked expired by administrator.',
    });
  } else {
    res.status(400).json({ error: 'Unknown report action.' });
    return;
  }

  saveDb();
  res.json({ ok: true, report });
});

app.post('/api/admin/notifications/:id/read', requireAdmin, (req, res) => {
  const db = getDb();
  const item = (db.adminNotifications || []).find((n) => n.id === req.params.id);
  if (item) {
    item.read = true;
    saveDb();
  }
  res.json({ ok: true });
});

app.post('/api/admin/notifications/read-all', requireAdmin, (_req, res) => {
  const db = getDb();
  for (const n of db.adminNotifications || []) n.read = true;
  saveDb();
  res.json({ ok: true });
});

app.delete('/api/admin/notifications/:id', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  if (!db.adminNotifications) db.adminNotifications = [];
  const idx = db.adminNotifications.findIndex((n) => n.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  const [removed] = db.adminNotifications.splice(idx, 1);
  addAuditLog({
    actorId: db.adminAccount?.username || req.session!.userId,
    actorRole: 'admin',
    action: 'ADMIN_NOTIFICATION_DELETED',
    targetRef: removed.relatedRef,
    detail: `Deleted admin notification "${removed.title}".`,
  });
  saveDb();
  res.json({ ok: true });
});

app.delete('/api/admin/notifications', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  const count = (db.adminNotifications || []).length;
  db.adminNotifications = [];
  addAuditLog({
    actorId: db.adminAccount?.username || req.session!.userId,
    actorRole: 'admin',
    action: 'ADMIN_NOTIFICATIONS_CLEARED',
    detail: `Cleared ${count} administrator notification(s).`,
  });
  saveDb();
  res.json({ ok: true, cleared: count });
});

// Delete duplicate or invalid claim (NEVER delete Approved or Recovery Completed claims)
app.delete('/api/admin/claims/:id', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  const idx = db.claims.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Recovery claim not found.' });
    return;
  }
  const claim = db.claims[idx];
  const displayStatus = normalizeClaimDisplayStatus(claim.status);
  if (displayStatus === 'Approved' || displayStatus === 'Recovery Completed') {
    res.status(409).json({
      error: 'Approved or completed recovery claims cannot be permanently deleted. Close or reject them instead to preserve audit history.',
    });
    return;
  }
  const reason = sanitizeText(req.body?.reason || req.query?.reason, 300) || 'Duplicate or invalid claim';
  db.claims.splice(idx, 1);
  addAuditLog({
    actorId: db.adminAccount?.username || req.session!.userId,
    actorRole: 'admin',
    action: 'CLAIM_DELETED',
    targetRef: claim.referenceNumber,
    detail: `Deleted ${displayStatus} claim ${claim.referenceNumber} (uploaded evidence preserved). Reason: ${reason}`,
  });
  saveDb();
  res.json({ ok: true, referenceNumber: claim.referenceNumber });
});

// Delete normal user account (NEVER deletes admin accounts, uploaded images, or audit logs)
app.delete('/api/admin/users/:id', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  const idx = db.users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'User account not found.' });
    return;
  }
  const user = db.users[idx];
  if (user.role === 'admin' || user.id === db.adminAccount?.id) {
    res.status(403).json({ error: 'Administrator accounts cannot be deleted from User Management.' });
    return;
  }
  const hasProtectedClaim = db.claims.some((c) => {
    if (c.ownerUserId !== user.id) return false;
    const st = normalizeClaimDisplayStatus(c.status);
    return st === 'Approved' || st === 'Recovery Completed';
  });
  if (hasProtectedClaim) {
    res.status(409).json({
      error: 'This user has Approved or Recovery Completed claim history that must be preserved. Do not delete accounts with completed recovery records.',
    });
    return;
  }
  const reason = sanitizeText(req.body?.reason || req.query?.reason, 300) || 'Removed by administrator';
  db.users.splice(idx, 1);
  // Cancel active pending matches for this user's open reports while preserving report/image/audit history
  const affectedLostIds = new Set(db.lostReports.filter((r) => r.userId === user.id).map((r) => r.id));
  const affectedFoundIds = new Set(db.foundReports.filter((r) => r.userId === user.id).map((r) => r.id));
  for (const r of db.lostReports) {
    if (r.userId === user.id && r.status !== 'Closed' && r.status !== 'Recovery Completed') {
      r.status = 'Archived';
      r.archived = true;
      r.archivedAt = new Date().toISOString();
      r.archivedReason = 'Owner account removed by administrator';
    }
  }
  for (const r of db.foundReports) {
    if (r.userId === user.id && r.status !== 'Closed' && r.status !== 'Recovery Completed') {
      r.status = 'Archived';
      r.archived = true;
      r.archivedAt = new Date().toISOString();
      r.archivedReason = 'Finder account removed by administrator';
    }
  }
  for (const m of db.matches) {
    if ((affectedLostIds.has(m.lostReportId) || affectedFoundIds.has(m.foundReportId)) && m.status !== 'Recovery Completed') {
      m.status = 'Cancelled';
      for (const h of db.handovers) {
        if (h.matchId === m.id && h.status !== 'Recovery Completed') h.status = 'Cancelled';
      }
    }
  }
  db.drafts = db.drafts.filter((d) => d.userId !== user.id);
  db.notifications = db.notifications.filter((n) => n.userId !== user.id);
  addAuditLog({
    actorId: db.adminAccount?.username || req.session!.userId,
    actorRole: 'admin',
    action: 'USER_DELETED',
    targetRef: user.email,
    detail: `Deleted user account ${user.email} (associated reports archived, images & audit logs preserved). Reason: ${reason}`,
  });
  saveDb();
  res.json({ ok: true, email: user.email });
});

// Explicit safeguard: NEVER allow deleting the only active administrator account
app.delete('/api/admin/account', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  addAuditLog({
    actorId: db.adminAccount?.username || req.session!.userId,
    actorRole: 'admin',
    action: 'ADMIN_DELETE_BLOCKED',
    detail: 'Blocked attempt to delete the only active administrator account.',
  });
  saveDb();
  res.status(403).json({
    error: 'The only active administrator account cannot be deleted. You can update profile details or change the password instead.',
  });
});

app.patch('/api/admin/settings', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  if (!db.appSettings) db.appSettings = { reportExpiryDays: REPORT_VALIDITY_DAYS };
  const days = Number(req.body?.reportExpiryDays);
  if (Number.isFinite(days) && days >= 7 && days <= 365) {
    db.appSettings.reportExpiryDays = Math.round(days);
  }
  if (db.adminAccount) {
    if (typeof req.body?.fullName === 'string') db.adminAccount.fullName = sanitizeText(req.body.fullName, 100);
    if (typeof req.body?.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(req.body.email.trim())) {
      db.adminAccount.email = req.body.email.trim().toLowerCase();
    }
    if (typeof req.body?.contactInfo === 'string') db.adminAccount.contactInfo = sanitizeText(req.body.contactInfo, 120);
    if (req.body?.websiteLang === 'en' || req.body?.websiteLang === 'ta' || req.body?.websiteLang === 'si') {
      db.adminAccount.websiteLang = req.body.websiteLang;
    }
    if (typeof req.body?.notifyOnNewReports === 'boolean') db.adminAccount.notifyOnNewReports = req.body.notifyOnNewReports;
    if (typeof req.body?.notifyOnNewClaims === 'boolean') db.adminAccount.notifyOnNewClaims = req.body.notifyOnNewClaims;
    db.adminAccount.updatedAt = new Date().toISOString();
  }
  addAuditLog({
    actorId: db.adminAccount?.username || req.session!.userId,
    actorRole: 'admin',
    action: 'ADMIN_SETTINGS_UPDATED',
    detail: `Updated admin settings (reportExpiryDays=${db.appSettings.reportExpiryDays}).`,
  });
  saveDb();
  res.json({ ok: true, appSettings: db.appSettings });
});

// Remove/Delete a Lost or Found NIC report (Admin only, audited, protects approved/completed claims & uploaded images)
app.delete('/api/admin/reports/:type/:id', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  const reportType = req.params.type;
  const reportId = req.params.id;
  const reason = sanitizeText(req.body?.reason || req.query?.reason, 300) || 'Removed by administrator';
  if (reportType !== 'lost' && reportType !== 'found') {
    res.status(400).json({ error: 'Invalid report type.' });
    return;
  }

  if (reportType === 'lost') {
    const idx = db.lostReports.findIndex((r) => r.id === reportId);
    if (idx === -1) {
      res.status(404).json({ error: 'Lost NIC report not found.' });
      return;
    }
    const report = db.lostReports[idx];
    const hasProtectedClaim = db.claims.some((c) => {
      if (c.lostReportId !== report.id) return false;
      const st = normalizeClaimDisplayStatus(c.status);
      return st === 'Approved' || st === 'Recovery Completed';
    });
    if (hasProtectedClaim) {
      res.status(409).json({
        error: 'This Lost NIC report has an Approved or Recovery Completed claim linked to it. Archive or close it instead to preserve history.',
      });
      return;
    }
    const [removed] = db.lostReports.splice(idx, 1);
    for (const m of db.matches) {
      if (m.lostReportId === removed.id && m.status !== 'Recovery Completed') {
        m.status = 'Cancelled';
        for (const h of db.handovers) {
          if (h.matchId === m.id && h.status !== 'Recovery Completed') h.status = 'Cancelled';
        }
      }
    }
    addAuditLog({
      actorId: db.adminAccount?.username || req.session!.userId,
      actorRole: 'admin',
      action: 'REPORT_DELETED',
      targetRef: removed.referenceNumber,
      detail: `Deleted Lost NIC report ${removed.referenceNumber} (${removed.district}); uploaded images preserved. Reason: ${reason}`,
    });
    saveDb();
    res.json({ ok: true, referenceNumber: removed.referenceNumber });
    return;
  }

  const idx = db.foundReports.findIndex((r) => r.id === reportId);
  if (idx === -1) {
    res.status(404).json({ error: 'Found NIC report not found.' });
    return;
  }
  const foundReport = db.foundReports[idx];
  const linkedMatchIds = new Set(db.matches.filter((m) => m.foundReportId === foundReport.id).map((m) => m.id));
  const hasProtectedClaim = db.claims.some((c) => {
    const linked = c.foundReportId === foundReport.id || (c.matchId && linkedMatchIds.has(c.matchId));
    if (!linked) return false;
    const st = normalizeClaimDisplayStatus(c.status);
    return st === 'Approved' || st === 'Recovery Completed';
  });
  if (hasProtectedClaim) {
    res.status(409).json({
      error: 'This Found NIC report has an Approved or Recovery Completed claim linked to it. Close or archive it instead to preserve history.',
    });
    return;
  }
  const [removed] = db.foundReports.splice(idx, 1);
  for (const m of db.matches) {
    if (m.foundReportId === removed.id && m.status !== 'Recovery Completed') {
      m.status = 'Cancelled';
      for (const h of db.handovers) {
        if (h.matchId === m.id && h.status !== 'Recovery Completed') h.status = 'Cancelled';
      }
    }
  }
  addAuditLog({
    actorId: db.adminAccount?.username || req.session!.userId,
    actorRole: 'admin',
    action: 'REPORT_DELETED',
    targetRef: removed.referenceNumber,
    detail: `Deleted Found NIC report ${removed.referenceNumber} (${removed.district}); uploaded images preserved. Reason: ${reason}`,
  });
  saveDb();
  res.json({ ok: true, referenceNumber: removed.referenceNumber });
});

app.post('/api/admin/handovers/:id/confirm-receipt', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  const handover = db.handovers.find((h) => h.id === req.params.id);
  if (!handover) {
    res.status(404).json({ error: 'Handover record not found.' });
    return;
  }
  const now = new Date().toISOString();
  handover.status = 'Received by Authorized Recipient';
  handover.receiptConfirmedAt = now;
  handover.receiptConfirmedBy = 'Simulated Authorized Recipient (Admin Demo)';
  handover.updatedAt = now;

  const match = db.matches.find((m) => m.id === handover.matchId);
  if (match) {
    match.status = 'Received by Authorized Recipient';
    const lost = db.lostReports.find((l) => l.id === match.lostReportId);
    const found = db.foundReports.find((f) => f.id === match.foundReportId);
    if (lost) {
      lost.status = 'Received by Authorized Recipient';
      addTrackingEvent(lost.id, 'Received by Authorized Recipient', 'Document Received at Authorized Desk (Simulated)', `Confirmed at ${handover.locationName}. Final identity verification pending.`);
      notifyUser(lost.userId, 'handover', 'Document Received at Authorized Desk', `Your matching document (${match.referenceNumber}) was confirmed received at ${handover.locationName}.`, match.referenceNumber, 'matches');
    }
    if (found) {
      found.status = 'Received by Authorized Recipient';
      addTrackingEvent(found.id, 'Received by Authorized Recipient', 'Transfer Receipt Confirmed (Simulated)', `Confirmed received at ${handover.locationName}.`);
      if (found.isGuestReport) {
        notifyGuestFinder(found, 'handover', 'Handover Receipt Confirmed', `Authorized recipient confirmed receipt at ${handover.locationName} for ${match.referenceNumber}.`, match.referenceNumber);
      } else {
        notifyUser(found.userId, 'handover', 'Handover Receipt Confirmed', `Authorized recipient confirmed receipt at ${handover.locationName} for ${match.referenceNumber}.`, match.referenceNumber, 'matches');
      }
    }
  }
  addAuditLog({
    actorId: req.session!.userId,
    actorRole: 'admin',
    action: 'SIMULATED_RECEIPT_CONFIRMED',
    targetRef: handover.locationName,
    detail: `Confirmed document receipt for handover ${handover.id} (academic prototype simulation).`,
  });
  saveDb();
  res.json({ handover });
});

app.post('/api/admin/handovers/:id/confirm-final', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  const handover = db.handovers.find((h) => h.id === req.params.id);
  if (!handover) {
    res.status(404).json({ error: 'Handover record not found.' });
    return;
  }
  if (handover.status !== 'Received by Authorized Recipient') {
    res.status(400).json({ error: 'Authorized receipt must be confirmed before final recovery completion.' });
    return;
  }
  const now = new Date().toISOString();
  handover.status = 'Recovery Completed';
  handover.finalConfirmedAt = now;
  handover.finalConfirmedBy = 'Simulated Authorized Recipient (Admin Demo)';
  handover.updatedAt = now;

  const match = db.matches.find((m) => m.id === handover.matchId);
  if (match) {
    match.status = 'Recovery Completed';
    const lost = db.lostReports.find((l) => l.id === match.lostReportId);
    const found = db.foundReports.find((f) => f.id === match.foundReportId);
    if (lost) {
      lost.status = 'Recovery Completed';
      addTrackingEvent(lost.id, 'Recovery Completed', 'Recovery Completed (Simulated Verification)', `Completed via ${handover.locationName}.`);
      notifyUser(lost.userId, 'handover', 'Recovery Completed', `Recovery for ${lost.referenceNumber} has been marked completed (academic prototype simulation).`, lost.referenceNumber, 'track');
    }
    if (found) {
      found.status = 'Recovery Completed';
      addTrackingEvent(found.id, 'Recovery Completed', 'Recovery Completed (Simulated Verification)', 'Thank you for helping recover this document.');
      if (found.isGuestReport) {
        notifyGuestFinder(found, 'handover', 'Recovery Completed', `Recovery for ${found.referenceNumber} is now completed. Thank you for your assistance.`, found.referenceNumber);
      } else {
        notifyUser(found.userId, 'handover', 'Recovery Completed', `Recovery for ${found.referenceNumber} is now completed. Thank you for your assistance.`, found.referenceNumber, 'track');
      }
    }
  }
  addAuditLog({
    actorId: req.session!.userId,
    actorRole: 'admin',
    action: 'SIMULATED_FINAL_RECOVERY_CONFIRMED',
    targetRef: handover.id,
    detail: 'Marked recovery completed after receipt confirmation (academic prototype simulation).',
  });
  saveDb();
  res.json({ handover });
});

app.post('/api/admin/reports/:id/manual-ocr', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  const report = db.foundReports.find((r) => r.id === req.params.id);
  if (!report) {
    res.status(404).json({ error: 'Found report not found.' });
    return;
  }
  const nicNumber = sanitizeText(req.body?.nicNumber, 32);
  const fullName = sanitizeText(req.body?.fullName, 140);
  const dateOfBirth = sanitizeText(req.body?.dateOfBirth, 20);
  const note = sanitizeText(req.body?.note, 400);

  const ocrRecord: OcrResult = {
    id: crypto.randomUUID(),
    reportId: report.id,
    documentId: report.frontDocId,
    status: 'OCR Completed',
    extractedText: `Manual reviewer entry · ${note || 'Verified readable copy'}`,
    fields: {
      nicNumber: nicNumber ? normalizeNic(nicNumber) : undefined,
      fullName: fullName || undefined,
      dateOfBirth: dateOfBirth || undefined,
      detectedLanguage: 'Manual Review',
    },
    warnings: ['Fields recorded by authorized manual reviewer (academic prototype).'],
    processedAt: new Date().toISOString(),
    manualReviewedBy: req.session!.userId,
    manualReviewNote: note,
  };
  db.ocrResults.unshift(ocrRecord);
  report.ocrResultId = ocrRecord.id;
  report.ocrStatus = 'OCR Completed';
  const newMatches = runAutoMatchingForFound(report);
  addAuditLog({
    actorId: req.session!.userId,
    actorRole: 'admin',
    action: 'MANUAL_OCR_REVIEW',
    targetRef: report.referenceNumber,
    detail: `Recorded manual OCR fields (matchesCreated=${newMatches.length}).`,
  });
  saveDb();
  res.json({ ocrRecord, newMatchesCount: newMatches.length });
});

app.post('/api/admin/locations', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  const name = sanitizeText(req.body?.name, 140);
  const category: HandoverLocation['category'] =
    req.body?.category === 'Police Station' ||
    req.body?.category === 'Railway Station Master / Enquiry Office'
      ? req.body.category
      : 'Authorized Recovery Centre';
  const address = sanitizeText(req.body?.address, 240);
  const district = sanitizeText(req.body?.district, 60);
  const lat = Number(req.body?.lat) || 6.9271;
  const lng = Number(req.body?.lng) || 79.8612;
  const contactDetails = sanitizeText(req.body?.contactDetails, 120);
  const acceptanceInfo = sanitizeText(req.body?.acceptanceInfo, 260);
  const hours = sanitizeText(req.body?.hours, 120) || 'Mon–Fri, 08:30–17:00';

  if (!name || !address || !district) {
    res.status(400).json({ error: 'Name, address, and district are required.' });
    return;
  }

  const loc: HandoverLocation = {
    id: crypto.randomUUID(),
    name,
    category,
    address,
    district,
    lat,
    lng,
    contactDetails,
    acceptanceInfo,
    isDemoAuthorized: true,
    hours,
  };
  db.handoverLocations.push(loc);
  addAuditLog({
    actorId: req.session!.userId,
    actorRole: 'admin',
    action: 'LOCATION_ADDED',
    targetRef: loc.name,
    detail: `Added approved handover location in ${district}.`,
  });
  saveDb();
  res.status(201).json({ location: loc });
});

app.delete('/api/admin/locations/:id', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  const idx = db.handoverLocations.findIndex((l) => l.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Location not found.' });
    return;
  }
  const [removed] = db.handoverLocations.splice(idx, 1);
  addAuditLog({
    actorId: req.session!.userId,
    actorRole: 'admin',
    action: 'LOCATION_REMOVED',
    targetRef: removed.name,
    detail: 'Removed handover location from verified database.',
  });
  saveDb();
  res.json({ ok: true });
});

app.patch('/api/admin/support/:id', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  const item = db.supportRequests.find((s) => s.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Support request not found.' });
    return;
  }
  if (req.body?.status === 'Open' || req.body?.status === 'In Review' || req.body?.status === 'Resolved') {
    item.status = req.body.status;
  }
  if (typeof req.body?.adminNote === 'string') {
    item.adminNote = sanitizeText(req.body.adminNote, 400);
  }
  saveDb();
  res.json({ item });
});

app.patch('/api/admin/suspicious/:id', requireAdmin, (req: AuthedRequest, res) => {
  const db = getDb();
  const item = db.suspiciousReports.find((s) => s.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  if (
    req.body?.status === 'Open' ||
    req.body?.status === 'Under Review' ||
    req.body?.status === 'Resolved' ||
    req.body?.status === 'Dismissed'
  ) {
    item.status = req.body.status;
  }
  if (typeof req.body?.adminNote === 'string') {
    item.adminNote = sanitizeText(req.body.adminNote, 400);
  }
  addAuditLog({
    actorId: req.session!.userId,
    actorRole: 'admin',
    action: 'SUSPICIOUS_REVIEWED',
    targetRef: item.relatedRef,
    detail: `Status=${item.status}`,
  });
  saveDb();
  res.json({ item });
});

// ============================================================
// VITE MIDDLEWARE (DEV) OR STATIC DIST (PROD)
// ============================================================

// Ensure API errors always return JSON instead of HTML stack pages
app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled API error:', err);
  res.status(500).json({ error: 'Internal server error. Please try again.' });
});

async function startServer() {
  getDb(); // Initialize & seed once
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd && !process.env.VERCEL) {
    const vitePkg = 'vite';
    const { createServer: createViteServer } = await import(/* @vite-ignore */ vitePkg);
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FindBack SL server listening on http://localhost:${PORT}`);
  });
}

export { app };
export default app;

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
