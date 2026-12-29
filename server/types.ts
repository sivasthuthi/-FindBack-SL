export type WebsiteLang = 'en' | 'ta' | 'si';
export type UserRole = 'user' | 'admin';
export type TextSize = 'normal' | 'large' | 'xlarge';
export type ThemeMode = 'light' | 'dark';

export type OcrStatus =
  | 'OCR Pending'
  | 'OCR Processing'
  | 'OCR Completed'
  | 'OCR Failed'
  | 'Manual Review Required';

export type UrgencyLevel = 'normal' | 'urgent';

export type ReportStatus =
  | 'Report Submitted'
  | 'OCR Processing'
  | 'Searching for Potential Matches'
  | 'Potential Match Found'
  | 'Claim Submitted'
  | 'Claim Under Review'
  | 'Handover Coordination'
  | 'Handover Planned'
  | 'Received by Authorized Recipient'
  | 'Verification Pending'
  | 'Recovery Completed'
  | 'Closed'
  | 'Archived'
  | 'Expired';

export type MatchConfidence = 'High' | 'Medium' | 'Low';

export type FinderResponseOption =
  | 'pending'
  | 'can_handover_personally'
  | 'cannot_handover_personally'
  | 'need_more_time'
  | 'not_correct_match';

export type ClaimStatus =
  | 'Pending'
  | 'Under Review'
  | 'Additional Information Required'
  | 'Approved'
  | 'Rejected'
  | 'Recovery Completed'
  | 'Closed'
  | 'Claim Submitted'
  | 'Claim Under Review'
  | 'Verification Pending'
  | 'Claim Approved'
  | 'Claim Rejected';

export type EmailDeliveryStatus = 'Pending' | 'Sent' | 'Failed' | 'Not Configured';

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

export interface UserRecord {
  id: string;
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: string;
  closureRequested: boolean;
  preferences: UserPreferences;
}

export interface UploadedDocument {
  id: string;
  reportId: string;
  ownerUserId: string;
  side: 'front' | 'back' | 'optional_copy' | 'claim_evidence';
  mimeType: 'image/jpeg' | 'image/png';
  storedFileName: string;
  originalSize: number;
  uploadedAt: string;
  qualityCheck: {
    readable: boolean;
    blurWarning: boolean;
    darknessWarning: boolean;
    orientationNote: string;
    appearsToBeDocument: boolean;
  };
}

export interface OcrResult {
  id: string;
  reportId: string;
  documentId: string;
  status: OcrStatus;
  extractedText: string;
  fields: {
    nicNumber?: string;
    fullName?: string;
    dateOfBirth?: string;
    detectedLanguage?: string;
  };
  warnings: string[];
  errorMessage?: string;
  processedAt: string;
  manualReviewedBy?: string;
  manualReviewNote?: string;
}

export interface LostReport {
  id: string;
  referenceNumber: string;
  userId: string;
  fullName: string;
  nicNumber: string;
  dateOfBirth: string;
  dateLost: string;
  locationLost: string;
  district: string;
  description: string;
  preferredLanguage: string;
  contactInfo: string;
  urgency: UrgencyLevel;
  urgencyReason: string;
  desiredTimeframe: string;
  stage2UrgencyActive: boolean;
  optionalDocId?: string;
  status: ReportStatus;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  renewalCount: number;
  isGuestReport?: boolean;
  guestEmail?: string;
  frontDocId?: string;
  backDocId?: string;
  ocrStatus?: OcrStatus;
  ocrResultId?: string;
  isSuspectedDuplicate?: boolean;
  closureReason?: string;
  closedAt?: string;
  archived?: boolean;
  archivedAt?: string;
  archivedReason?: string;
}

export interface GuestNotificationItem {
  id: string;
  category: 'match' | 'urgent' | 'claim' | 'handover' | 'report';
  title: string;
  message: string;
  relatedRef?: string;
  read: boolean;
  createdAt: string;
}

export interface FoundReport {
  id: string;
  referenceNumber: string;
  userId: string;
  isGuestReport?: boolean;
  guestEmail?: string;
  guestContactMethod?: 'email' | 'phone' | 'other';
  guestContactVerified?: boolean;
  guestTrackingTokenHash?: string;
  guestNotifications?: GuestNotificationItem[];
  foundDate: string;
  foundLocation: string;
  district: string;
  additionalInfo: string;
  frontDocId: string;
  backDocId: string;
  finderContactInfo: string;
  preferredLanguage: string;
  handoverAvailability: string;
  handoverPreference: string;
  ocrStatus: OcrStatus;
  ocrResultId?: string;
  status: ReportStatus;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  renewalCount: number;
  isSuspectedDuplicate?: boolean;
  closureReason?: string;
  closedAt?: string;
  archived?: boolean;
  archivedAt?: string;
  archivedReason?: string;
}

export interface ReportDraft {
  id: string;
  userId: string;
  type: 'lost' | 'found';
  data: Record<string, string>;
  updatedAt: string;
}

export interface PotentialMatch {
  id: string;
  referenceNumber: string;
  lostReportId: string;
  foundReportId: string;
  confidence: MatchConfidence;
  matchedFields: string[];
  explanation: string;
  stage2UrgentActive: boolean;
  finderResponse: FinderResponseOption;
  finderResponseNote: string;
  finderRespondedAt?: string;
  status:
    | 'Active'
    | 'Claim Submitted'
    | 'Handover Planned'
    | 'Received by Authorized Recipient'
    | 'Verification Pending'
    | 'Recovery Completed'
    | 'Dismissed'
    | 'Cancelled';
  createdAt: string;
  updatedAt: string;
}

export interface ClaimHistoryEntry {
  status: string;
  message: string;
  createdAt: string;
}

export interface ClaimRecord {
  id: string;
  referenceNumber: string;
  matchId: string;
  lostReportId: string;
  ownerUserId: string;
  isGuestClaim?: boolean;
  claimantName?: string;
  claimantContactEmail?: string;
  claimantContactPhone?: string;
  district?: string;
  relatedLostRef?: string;
  evidenceDocId?: string;
  supportingInfo: string;
  additionalEvidence: string;
  accuracyConfirmed: boolean;
  status: ClaimStatus;
  statusNote: string;
  publicInstruction?: string;
  internalAdminNote?: string;
  simulatedVerificationLabel: string;
  createdAt: string;
  updatedAt: string;
  foundReportId?: string;
  decisionReason?: string;
  decisionAt?: string;
  reviewedBy?: string;
  archived?: boolean;
  archivedAt?: string;
  claimHistory?: ClaimHistoryEntry[];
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
}

export interface HandoverRequest {
  id: string;
  matchId: string;
  claimId?: string;
  locationId: string;
  locationName: string;
  preferredDate: string;
  preferredTime: string;
  alternativeDateTime: string;
  method: 'personal' | 'authorized_alternative';
  notes: string;
  status:
    | 'Planned'
    | 'Rescheduled'
    | 'Received by Authorized Recipient'
    | 'Recovery Completed'
    | 'Cancelled';
  createdAt: string;
  updatedAt: string;
  receiptConfirmedAt?: string;
  receiptConfirmedBy?: string;
  finalConfirmedAt?: string;
  finalConfirmedBy?: string;
}

export interface ControlledMessage {
  id: string;
  matchId: string;
  senderUserId: string;
  senderRole: 'owner' | 'finder' | 'admin';
  templateType:
    | 'handover_note'
    | 'scheduling_request'
    | 'reschedule_request'
    | 'status_update'
    | 'availability_update';
  originalText: string;
  originalLang: string;
  translatedText?: string;
  targetLang?: string;
  translationCorrected?: boolean;
  redactedWarning?: boolean;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  category: 'match' | 'urgent' | 'claim' | 'handover' | 'report' | 'system';
  title: string;
  message: string;
  relatedRef?: string;
  relatedRoute?: string;
  read: boolean;
  createdAt: string;
}

export interface EmailLogItem {
  id: string;
  recipientUserId: string;
  recipientMasked: string;
  subject: string;
  relatedRef?: string;
  language: string;
  status: EmailDeliveryStatus;
  reason: string;
  createdAt: string;
}

export interface TrackingEvent {
  id: string;
  reportId: string;
  stage: ReportStatus;
  title: string;
  detail: string;
  createdAt: string;
}

export interface SupportRequest {
  id: string;
  userId?: string;
  category: 'contact' | 'technical' | 'feedback' | 'recovery_feedback';
  subject: string;
  message: string;
  contactEmail?: string;
  status: 'Open' | 'In Review' | 'Resolved';
  adminNote?: string;
  createdAt: string;
}

export interface SuspiciousActivityReport {
  id: string;
  reporterUserId?: string;
  relatedRef: string;
  reason: string;
  details: string;
  status: 'Open' | 'Under Review' | 'Resolved' | 'Dismissed';
  adminNote?: string;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  actorId: string;
  actorRole: UserRole | 'system';
  action: string;
  targetRef?: string;
  detail: string;
  createdAt: string;
}

export interface AdminAccount {
  id: string;
  username: string;
  email: string;
  fullName: string;
  contactInfo: string;
  passwordHash: string;
  websiteLang: WebsiteLang;
  notifyOnNewReports: boolean;
  notifyOnNewClaims: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminPasswordResetToken {
  id: string;
  tokenHash: string;
  expiresAt: string;
  used: boolean;
  createdAt: string;
}

export interface AdminNotificationItem {
  id: string;
  category: 'lost_report' | 'found_report' | 'claim' | 'closure' | 'status' | 'security';
  title: string;
  message: string;
  relatedRef?: string;
  read: boolean;
  createdAt: string;
}

export interface AppSettings {
  reportExpiryDays: number;
}

export interface StoreDatabase {
  users: UserRecord[];
  adminCredentialHash?: string;
  adminAccount?: AdminAccount;
  adminPasswordResets?: AdminPasswordResetToken[];
  adminNotifications?: AdminNotificationItem[];
  appSettings?: AppSettings;
  lostReports: LostReport[];
  foundReports: FoundReport[];
  documents: UploadedDocument[];
  ocrResults: OcrResult[];
  drafts: ReportDraft[];
  matches: PotentialMatch[];
  claims: ClaimRecord[];
  handoverLocations: HandoverLocation[];
  handovers: HandoverRequest[];
  messages: ControlledMessage[];
  notifications: NotificationItem[];
  emailLogs: EmailLogItem[];
  trackingEvents: TrackingEvent[];
  supportRequests: SupportRequest[];
  suspiciousReports: SuspiciousActivityReport[];
  auditLogs: AuditLogItem[];
  translationCallCount: number;
}
