import { useState, useEffect, type FormEvent } from 'react';
import {
  AlertCircle,
  Bell,
  Check,
  CheckCircle2,
  ClipboardList,
  Eye,
  FileSearch,
  FileText,
  History,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import {
  SRI_LANKA_DISTRICTS,
  formatDateTime,
  formatShortDate,
  type HandoverLocation,
  type WebsiteLang,
} from '../types';

interface AdminPortalPageProps {
  onExit: () => void;
}

type AdminTab =
  | 'dashboard'
  | 'lost-reports'
  | 'found-reports'
  | 'claims'
  | 'notifications'
  | 'tracking'
  | 'audit'
  | 'settings'
  | 'change-password';

type SettingsSubTab = 'general' | 'system' | 'locations' | 'users' | 'support';

interface AdminUserRow {
  id: string;
  fullName: string;
  email: string;
  role: string;
  createdAt: string;
  closureRequested: boolean;
  websiteLang: string;
  lostCount: number;
  foundCount: number;
}

interface AdminClaimRow {
  id: string;
  referenceNumber: string;
  displayStatus: string;
  status: string;
  statusNote: string;
  publicInstruction?: string;
  internalAdminNote?: string;
  decisionReason?: string;
  supportingInfo: string;
  additionalEvidence?: string;
  isGuestClaim?: boolean;
  claimantName?: string;
  claimantContactEmail?: string;
  claimantContactPhone?: string;
  district?: string;
  relatedLostRef?: string;
  evidenceDocId?: string;
  decisionAt?: string;
  reviewedBy?: string;
  createdAt: string;
  updatedAt: string;
}

interface AdminNotificationRow {
  id: string;
  category: string;
  title: string;
  message: string;
  relatedRef?: string;
  read: boolean;
  createdAt: string;
}

interface AdminWorkspaceData {
  adminAccount: {
    id: string;
    username: string;
    email: string;
    fullName: string;
    contactInfo: string;
    websiteLang: WebsiteLang;
    notifyOnNewReports: boolean;
    notifyOnNewClaims: boolean;
  };
  appSettings: {
    reportExpiryDays: number;
  };
  adminNotifications: AdminNotificationRow[];
  users: AdminUserRow[];
  lostReports: Array<{
    id: string;
    referenceNumber: string;
    isGuestReport?: boolean;
    isSuspectedDuplicate?: boolean;
    fullName: string;
    district: string;
    status: string;
    nicNumberMasked: string;
    urgency: string;
    ocrStatus?: string;
    frontDocId?: string;
    backDocId?: string;
    dateLost: string;
    expiresAt: string;
    createdAt: string;
  }>;
  foundReports: Array<{
    id: string;
    referenceNumber: string;
    isGuestReport?: boolean;
    isSuspectedDuplicate?: boolean;
    guestContactMethod?: string;
    guestEmail?: string;
    district: string;
    foundLocation: string;
    foundDate: string;
    status: string;
    ocrStatus: string;
    frontDocId?: string;
    backDocId?: string;
    expiresAt: string;
    createdAt: string;
  }>;
  ocrResults: Array<{
    id: string;
    reportId: string;
    status: string;
    extractedText: string;
    warnings: string[];
    processedAt: string;
  }>;
  claims: AdminClaimRow[];
  handovers: Array<{
    id: string;
    matchId: string;
    locationName: string;
    preferredDate: string;
    preferredTime: string;
    status: string;
  }>;
  locations: HandoverLocation[];
  supportRequests: Array<{
    id: string;
    category: string;
    subject: string;
    message: string;
    status: string;
    createdAt: string;
  }>;
  suspiciousReports: Array<{
    id: string;
    relatedRef: string;
    reason: string;
    details: string;
    status: string;
    createdAt: string;
  }>;
  auditLogs: Array<{
    id: string;
    actorId: string;
    actorRole: string;
    action: string;
    targetRef?: string;
    detail: string;
    createdAt: string;
  }>;
  emailLogs: Array<{
    id: string;
    recipientMasked: string;
    subject: string;
    status: string;
    reason: string;
    createdAt: string;
  }>;
}

interface UnifiedTrackResponse {
  kind: 'claim' | 'lost_report' | 'found_report';
  referenceNumber: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  nextAction: string;
  publicMessage: string;
  history: Array<{ status: string; message: string; createdAt: string }>;
}

const ADMIN_LABELS: Record<
  WebsiteLang,
  {
    consoleTitle: string;
    dashboard: string;
    lostReports: string;
    foundReports: string;
    claims: string;
    notifications: string;
    tracking: string;
    audit: string;
    settings: string;
    changePassword: string;
    logout: string;
    totalLost: string;
    totalFound: string;
    pendingClaims: string;
    underReviewClaims: string;
    approvedClaims: string;
    rejectedClaims: string;
    activeReports: string;
    expiredReports: string;
    recentActivities: string;
  }
> = {
  en: {
    consoleTitle: 'Admin Console',
    dashboard: 'Dashboard',
    lostReports: 'Lost NIC Reports',
    foundReports: 'Found NIC Reports',
    claims: 'Recovery Claims',
    notifications: 'Notifications',
    tracking: 'Report Tracking',
    audit: 'Audit Logs',
    settings: 'Admin Settings',
    changePassword: 'Change Password',
    logout: 'Logout',
    totalLost: 'Total Lost Reports',
    totalFound: 'Total Found Reports',
    pendingClaims: 'Pending Recovery Claims',
    underReviewClaims: 'Claims Under Review',
    approvedClaims: 'Approved Claims',
    rejectedClaims: 'Rejected Claims',
    activeReports: 'Active Reports',
    expiredReports: 'Expired Reports',
    recentActivities: 'Recent Administrative Activities',
  },
  ta: {
    consoleTitle: 'நிர்வாகப் பலகை',
    dashboard: 'முகப்பு',
    lostReports: 'காணாமல் போன அறிக்கைகள்',
    foundReports: 'கண்டெடுக்கப்பட்ட அறிக்கைகள்',
    claims: 'மீட்புக் கோரிக்கைகள்',
    notifications: 'அறிவிப்புகள்',
    tracking: 'அறிக்கை கண்காணிப்பு',
    audit: 'தணிக்கைப் பதிவுகள்',
    settings: 'நிர்வாக அமைப்புகள்',
    changePassword: 'கடவுச்சொல் மாற்றம்',
    logout: 'வெளியேறு',
    totalLost: 'மொத்த காணாமல் போனவை',
    totalFound: 'மொத்த கண்டெடுக்கப்பட்டவை',
    pendingClaims: 'நிலுவைக் கோரிக்கைகள்',
    underReviewClaims: 'பரிசீலனையில் உள்ளவை',
    approvedClaims: 'அங்கீகரிக்கப்பட்டவை',
    rejectedClaims: 'நிராகரிக்கப்பட்டவை',
    activeReports: 'செயலில் உள்ள அறிக்கைகள்',
    expiredReports: 'காலாவதியான அறிக்கைகள்',
    recentActivities: 'சமீபத்திய நிர்வாக நடவடிக்கைகள்',
  },
  si: {
    consoleTitle: 'පරිපාලක පුවරුව',
    dashboard: 'මුල් පිටුව',
    lostReports: 'නැතිවූ වාර්තා',
    foundReports: 'හමුවූ වාර්තා',
    claims: 'ප්‍රතිසාධන ඉල්ලීම්',
    notifications: 'දැනුම්දීම්',
    tracking: 'වාර්තා ලුහුබැඳීම',
    audit: 'විගණන ලඝු',
    settings: 'පරිපාලක සැකසීම්',
    changePassword: 'මුරපදය වෙනස් කරන්න',
    logout: 'ඉවත් වන්න',
    totalLost: 'මුළු නැතිවූ වාර්තා',
    totalFound: 'මුළු හමුවූ වාර්තා',
    pendingClaims: 'පොරොත්තු ඉල්ලීම්',
    underReviewClaims: 'සමාලෝචනයේ ඇති ඉල්ලීම්',
    approvedClaims: 'අනුමත ඉල්ලීම්',
    rejectedClaims: 'ප්‍රතික්ෂේපිත ඉල්ලීම්',
    activeReports: 'සක්‍රිය වාර්තා',
    expiredReports: 'කල් ඉකුත්වූ වාර්තා',
    recentActivities: 'මෑත කාලීන පරිපාලන ක්‍රියාකාරකම්',
  },
};

const CLAIM_STATUS_OPTIONS = [
  'Pending',
  'Under Review',
  'Additional Information Required',
  'Approved',
  'Rejected',
  'Recovery Completed',
  'Closed',
] as const;

function statusColorClass(status: string): string {
  switch (status) {
    case 'Approved':
    case 'Claim Approved':
    case 'Recovery Completed':
      return 'text-[#2E936A]';
    case 'Rejected':
    case 'Claim Rejected':
    case 'Expired':
      return 'text-[#D9535D]';
    case 'Additional Information Required':
    case 'Under Review':
    case 'Claim Under Review':
    case 'Pending':
    case 'Claim Submitted':
      return 'text-[#C2781A] dark:text-[#E8A34A]';
    case 'Archived':
      return 'text-[#74758C] dark:text-[#A6A9C7]';
    default:
      return 'text-[#41468B] dark:text-[#C5C8E6]';
  }
}

export function AdminPortalPage({ onExit }: AdminPortalPageProps) {
  const [adminLang, setAdminLang] = useState<WebsiteLang>('en');
  const t = ADMIN_LABELS[adminLang];

  const [statusLoading, setStatusLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [usesEnvSecret, setUsesEnvSecret] = useState(false);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [geminiConfigured, setGeminiConfigured] = useState(false);

  // Auth gate states
  const [authMode, setAuthMode] = useState<'login' | 'forgot' | 'reset'>('login');
  const [setupUsername, setSetupUsername] = useState('');
  const [setupFullName, setSetupFullName] = useState('System Administrator');
  const [setupEmail, setSetupEmail] = useState('');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotMessage, setForgotMessage] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');
  const [resetConfirmPass, setResetConfirmPass] = useState('');
  const [adminToken, setAdminToken] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Dashboard shell
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>('general');
  const [overview, setOverview] = useState<Record<string, number> | null>(null);
  const [recentActivities, setRecentActivities] = useState<AdminWorkspaceData['auditLogs']>([]);
  const [workspace, setWorkspace] = useState<AdminWorkspaceData | null>(null);
  const [toast, setToast] = useState('');
  const [errToast, setErrToast] = useState('');

  // Lost & Found report filters
  const [lostSearch, setLostSearch] = useState('');
  const [lostStatusFilter, setLostStatusFilter] = useState('All');
  const [foundSearch, setFoundSearch] = useState('');
  const [foundFilter, setFoundFilter] = useState<'all' | 'guest' | 'registered'>('all');
  const [foundStatusFilter, setFoundStatusFilter] = useState('All');
  const [showManualOcr, setShowManualOcr] = useState(false);

  // Claim verification editor
  const [claimSearch, setClaimSearch] = useState('');
  const [claimFilter, setClaimFilter] = useState('All');
  const [selectedClaim, setSelectedClaim] = useState<AdminClaimRow | null>(null);
  const [editStatus, setEditStatus] = useState('Under Review');
  const [editReason, setEditReason] = useState('');
  const [editPublicNote, setEditPublicNote] = useState('');
  const [editInternalNote, setEditInternalNote] = useState('');
  const [claimSaving, setClaimSaving] = useState(false);

  // Unified Report Tracking lookup
  const [trackQuery, setTrackQuery] = useState('');
  const [trackBusy, setTrackBusy] = useState(false);
  const [trackError, setTrackError] = useState('');
  const [trackResult, setTrackResult] = useState<UnifiedTrackResponse | null>(null);

  // Private document viewer
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLabel, setPreviewLabel] = useState('');

  // Confirmation modal
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Audit filter
  const [auditFilter, setAuditFilter] = useState('');

  // Admin Settings form
  const [setFullName, setSetFullName] = useState('');
  const [setEmail, setSetEmail] = useState('');
  const [setContact, setSetContact] = useState('');
  const [setLangPref, setSetLangPref] = useState<WebsiteLang>('en');
  const [setExpiryDays, setSetExpiryDays] = useState(60);
  const [setNotifyReports, setSetNotifyReports] = useState(true);
  const [setNotifyClaims, setSetNotifyClaims] = useState(true);
  const [settingsSaving, setSettingsSaving] = useState(false);

  // Change Password form
  const [curPassword, setCurPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confPassword, setConfPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  // Add Location form
  const [locName, setLocName] = useState('');
  const [locCat, setLocCat] = useState<HandoverLocation['category']>('Authorized Recovery Centre');
  const [locDistrict, setLocDistrict] = useState('Colombo');
  const [locAddress, setLocAddress] = useState('');
  const [locContact, setLocContact] = useState('');
  const [locHours, setLocHours] = useState('Mon–Fri, 08:30–17:00');

  // Manual OCR Entry
  const [ocrTargetId, setOcrTargetId] = useState('');
  const [ocrNic, setOcrNic] = useState('');
  const [ocrName, setOcrName] = useState('');
  const [ocrDob, setOcrDob] = useState('');
  const [ocrNote, setOcrNote] = useState('');

  useEffect(() => {
    fetch('/api/admin/status')
      .then((r) => r.json())
      .then((d) => {
        setNeedsSetup(Boolean(d.needsFirstRunSetup));
        setUsesEnvSecret(Boolean(d.usesEnvSecret));
        setSmtpConfigured(Boolean(d.smtpConfigured));
      })
      .finally(() => setStatusLoading(false));
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const showOk = (m: string) => {
    setErrToast('');
    setToast(m);
  };
  const showErr = (m: string) => {
    setToast('');
    setErrToast(m);
  };

  const loadData = async (tok: string) => {
    const [ovResp, wsResp] = await Promise.all([
      fetch('/api/admin/overview', { headers: { Authorization: `Bearer ${tok}` } }),
      fetch('/api/admin/workspace', { headers: { Authorization: `Bearer ${tok}` } }),
    ]);
    if (ovResp.ok) {
      const ov = await ovResp.json();
      setOverview(ov.counts);
      setRecentActivities(ov.recentActivities || []);
      setSmtpConfigured(Boolean(ov.smtpConfigured));
      setGeminiConfigured(Boolean(ov.geminiConfigured));
    }
    if (wsResp.ok) {
      const ws = (await wsResp.json()) as AdminWorkspaceData;
      setWorkspace(ws);
      setSetFullName(ws.adminAccount.fullName || '');
      setSetEmail(ws.adminAccount.email || '');
      setSetContact(ws.adminAccount.contactInfo || '');
      setSetLangPref(ws.adminAccount.websiteLang || 'en');
      setSetExpiryDays(ws.appSettings.reportExpiryDays || 60);
      setSetNotifyReports(Boolean(ws.adminAccount.notifyOnNewReports));
      setSetNotifyClaims(Boolean(ws.adminAccount.notifyOnNewClaims));
      if (ws.adminAccount.websiteLang) {
        setAdminLang(ws.adminAccount.websiteLang);
      }
      if (selectedClaim) {
        const refreshed = ws.claims.find((c) => c.id === selectedClaim.id) || null;
        setSelectedClaim(refreshed);
      }
    }
  };

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (needsSetup) {
      if (passcode !== confirmPasscode) {
        setAuthError('Passwords do not match.');
        return;
      }
      if (passcode.length < 10) {
        setAuthError('Administrator password must be at least 10 characters long.');
        return;
      }
    }
    setAuthBusy(true);
    try {
      const endpoint = needsSetup ? '/api/admin/claim' : '/api/admin/login';
      const payload = needsSetup
        ? {
            username: setupUsername.trim() || 'findback_admin',
            email: setupEmail.trim(),
            fullName: setupFullName.trim() || 'System Administrator',
            passcode,
          }
        : {
            identifier: loginIdentifier.trim(),
            passcode,
          };
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAuthError(data.error || 'Authentication failed.');
        return;
      }
      setAdminToken(data.token);
      setPasscode('');
      setConfirmPasscode('');
      setNeedsSetup(false);
      await loadData(data.token);
    } catch {
      setAuthError('Network error while authenticating.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setForgotMessage('');
    setAuthBusy(true);
    try {
      const resp = await fetch('/api/admin/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAuthError(data.error || 'Could not process reset request.');
        return;
      }
      setForgotMessage(data.message || 'If that email matches an administrator account, a reset token has been generated.');
    } catch {
      setAuthError('Network error while requesting password reset.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setForgotMessage('');
    if (resetNewPass !== resetConfirmPass) {
      setAuthError('New password and confirmation do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      const resp = await fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken.trim(), newPassword: resetNewPass }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAuthError(data.error || 'Could not reset password.');
        return;
      }
      setResetToken('');
      setResetNewPass('');
      setResetConfirmPass('');
      setAuthMode('login');
      setForgotMessage(data.message || 'Password updated successfully. You may now sign in.');
    } catch {
      setAuthError('Network error while resetting password.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
    } catch {
      // Ignore logout network error
    }
    setAdminToken('');
    setWorkspace(null);
    setSelectedClaim(null);
    onExit();
  };

  const openClaimEditor = (claim: AdminClaimRow) => {
    setSelectedClaim(claim);
    setEditStatus(claim.displayStatus);
    setEditReason(claim.decisionReason || '');
    setEditPublicNote(claim.publicInstruction || claim.statusNote || '');
    setEditInternalNote(claim.internalAdminNote || '');
  };

  const executeClaimUpdate = async (
    claimId: string,
    nextStatus: string,
    reason: string,
    pubNote: string,
    privNote: string,
  ) => {
    setClaimSaving(true);
    try {
      const resp = await fetch(`/api/admin/claims/${claimId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          status: nextStatus,
          decisionReason: reason,
          publicInstruction: pubNote,
          internalAdminNote: privNote,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        showErr(data.error || 'Could not update claim status.');
        return;
      }
      showOk(`Claim updated to "${nextStatus}" (simulated review logged).`);
      await loadData(adminToken);
    } catch {
      showErr('Network error while updating claim.');
    } finally {
      setClaimSaving(false);
    }
  };

  const handleSaveClaim = async (statusOverride?: string) => {
    if (!selectedClaim) return;
    const targetStatus = statusOverride || editStatus;
    if (targetStatus === 'Approved' || targetStatus === 'Rejected' || targetStatus === 'Recovery Completed') {
      setConfirmDialog({
        title: `Confirm Claim "${targetStatus}"`,
        message: `Are you sure you want to mark claim ${selectedClaim.referenceNumber} as "${targetStatus}"?${
          targetStatus === 'Recovery Completed'
            ? ' Any linked Found NIC report will be closed automatically while preserving the audit history.'
            : ''
        } Internal admin notes stay private.`,
        confirmLabel: `Confirm ${targetStatus}`,
        danger: targetStatus === 'Rejected',
        onConfirm: async () => {
          setEditStatus(targetStatus);
          await executeClaimUpdate(selectedClaim.id, targetStatus, editReason, editPublicNote, editInternalNote);
          setConfirmDialog(null);
        },
      });
      return;
    }
    await executeClaimUpdate(selectedClaim.id, targetStatus, editReason, editPublicNote, editInternalNote);
  };

  const handleReportAction = (
    type: 'lost' | 'found',
    id: string,
    ref: string,
    action: 'mark_duplicate' | 'close' | 'close_recovered' | 'archive' | 'reopen' | 'expire',
    label: string,
  ) => {
    setConfirmDialog({
      title: `${label}: ${ref}`,
      message:
        action === 'archive'
          ? `Archive ${type === 'lost' ? 'Lost' : 'Found'} NIC report ${ref}? Active matches will be cancelled while uploaded images and audit history remain safely preserved.`
          : `Apply "${label}" to ${type === 'lost' ? 'Lost' : 'Found'} NIC report ${ref}? This change is recorded in Audit Logs.`,
      confirmLabel: label,
      danger: action === 'close' || action === 'expire',
      onConfirm: async () => {
        const resp = await fetch(`/api/admin/reports/${type}/${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ action }),
        });
        const data = await resp.json();
        if (!resp.ok) showErr(data.error || 'Could not update report.');
        else {
          showOk(`Report ${ref} updated (${label}).`);
          await loadData(adminToken);
        }
        setConfirmDialog(null);
      },
    });
  };

  const handleRemoveReport = (type: 'lost' | 'found', id: string, ref: string, actionLabel = 'Delete Report') => {
    setConfirmDialog({
      title: `${actionLabel}: ${ref}`,
      message: `Delete ${type === 'lost' ? 'Lost' : 'Found'} NIC report ${ref}? Linked pending matches and handovers will be cancelled. Uploaded NIC images and audit logs remain protected. Approved or completed recovery reports cannot be deleted.`,
      confirmLabel: actionLabel,
      danger: true,
      onConfirm: async () => {
        const resp = await fetch(`/api/admin/reports/${type}/${id}`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ reason: `${actionLabel} via Admin Console` }),
        });
        const data = await resp.json();
        if (!resp.ok) showErr(data.error || 'Could not delete report.');
        else {
          showOk(`Report ${data.referenceNumber} deleted and recorded in Audit Logs.`);
          await loadData(adminToken);
        }
        setConfirmDialog(null);
      },
    });
  };

  const handleDeleteClaim = (claim: AdminClaimRow) => {
    setConfirmDialog({
      title: `Delete Claim: ${claim.referenceNumber}`,
      message: `Delete duplicate or invalid claim ${claim.referenceNumber}? Uploaded evidence files and audit records are preserved. Approved or completed claims are protected from deletion.`,
      confirmLabel: 'Delete Claim',
      danger: true,
      onConfirm: async () => {
        const resp = await fetch(`/api/admin/claims/${claim.id}`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ reason: 'Duplicate or invalid claim removed by admin' }),
        });
        const data = await resp.json();
        if (!resp.ok) showErr(data.error || 'Could not delete claim.');
        else {
          setSelectedClaim(null);
          showOk(`Claim ${data.referenceNumber} deleted and logged.`);
          await loadData(adminToken);
        }
        setConfirmDialog(null);
      },
    });
  };

  const handleDeleteNotification = (id: string, title: string) => {
    setConfirmDialog({
      title: 'Delete Notification',
      message: `Delete notification "${title}"? This action is recorded in Audit Logs.`,
      confirmLabel: 'Delete',
      danger: true,
      onConfirm: async () => {
        const resp = await fetch(`/api/admin/notifications/${id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        if (!resp.ok) showErr('Could not delete notification.');
        else {
          showOk('Notification deleted.');
          await loadData(adminToken);
        }
        setConfirmDialog(null);
      },
    });
  };

  const handleClearNotifications = () => {
    setConfirmDialog({
      title: 'Clear All Admin Notifications',
      message: 'Clear all notifications from the Admin Notification Centre? This action is recorded in Audit Logs.',
      confirmLabel: 'Clear All',
      danger: true,
      onConfirm: async () => {
        const resp = await fetch('/api/admin/notifications', {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        const data = await resp.json();
        if (!resp.ok) showErr('Could not clear notifications.');
        else {
          showOk(`Cleared ${data.cleared ?? 0} notification(s).`);
          await loadData(adminToken);
        }
        setConfirmDialog(null);
      },
    });
  };

  const handleDeleteUser = (u: AdminUserRow) => {
    setConfirmDialog({
      title: `Delete User Account`,
      message: `Delete user account "${u.fullName}" (${u.email})? Open reports will be archived safely, uploaded images and audit logs remain protected. Users with Approved or Recovery Completed claims cannot be deleted.`,
      confirmLabel: 'Delete User',
      danger: true,
      onConfirm: async () => {
        const resp = await fetch(`/api/admin/users/${u.id}`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ reason: 'User removed via Admin Console' }),
        });
        const data = await resp.json();
        if (!resp.ok) showErr(data.error || 'Could not delete user account.');
        else {
          showOk(`User ${data.email} deleted safely (linked reports archived).`);
          await loadData(adminToken);
        }
        setConfirmDialog(null);
      },
    });
  };

  const handleOpenPrivateDocument = async (docId: string, label: string) => {
    try {
      const resp = await fetch(`/api/documents/${docId}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!resp.ok) {
        showErr('Private document file could not be loaded.');
        return;
      }
      const blob = await resp.blob();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const nextUrl = URL.createObjectURL(blob);
      setPreviewUrl(nextUrl);
      setPreviewLabel(label);
      await loadData(adminToken);
    } catch {
      showErr('Network error while loading protected document.');
    }
  };

  const handleMarkNotifRead = async (id: string) => {
    await fetch(`/api/admin/notifications/${id}/read`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    await loadData(adminToken);
  };

  const handleMarkAllRead = async () => {
    await fetch('/api/admin/notifications/read-all', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    showOk('All admin notifications marked as read.');
    await loadData(adminToken);
  };

  const handleTrackLookup = async (e: FormEvent) => {
    e.preventDefault();
    setTrackError('');
    setTrackResult(null);
    setTrackBusy(true);
    try {
      const resp = await fetch('/api/public/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ referenceNumber: trackQuery.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setTrackError(data.error || 'No matching record found.');
        return;
      }
      setTrackResult(data as UnifiedTrackResponse);
    } catch {
      setTrackError('Network error while checking reference.');
    } finally {
      setTrackBusy(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSettingsSaving(true);
    try {
      const resp = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          fullName: setFullName.trim(),
          email: setEmail.trim(),
          contactInfo: setContact.trim(),
          websiteLang: setLangPref,
          reportExpiryDays: Number(setExpiryDays),
          notifyOnNewReports: setNotifyReports,
          notifyOnNewClaims: setNotifyClaims,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        showErr(data.error || 'Could not save settings.');
        return;
      }
      setAdminLang(setLangPref);
      showOk('Administrator settings saved.');
      await loadData(adminToken);
    } catch {
      showErr('Network error while saving settings.');
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword !== confPassword) {
      showErr('New password and confirmation do not match.');
      return;
    }
    setPwSaving(true);
    try {
      const resp = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          currentPassword: curPassword,
          newPassword,
          confirmPassword: confPassword,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        showErr(data.error || 'Could not change password.');
        return;
      }
      setCurPassword('');
      setNewPassword('');
      setConfPassword('');
      showOk(data.message || 'Administrator password updated.');
      await loadData(adminToken);
    } catch {
      showErr('Network error while changing password.');
    } finally {
      setPwSaving(false);
    }
  };

  const handleConfirmReceipt = async (id: string) => {
    const resp = await fetch(`/api/admin/handovers/${id}/confirm-receipt`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (resp.ok) {
      showOk('Document receipt confirmed at authorized desk (simulated).');
      await loadData(adminToken);
    }
  };

  const handleConfirmFinal = async (id: string) => {
    const resp = await fetch(`/api/admin/handovers/${id}/confirm-final`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const data = await resp.json();
    if (!resp.ok) showErr(data.error || 'Receipt must be confirmed first.');
    else {
      showOk('Final recovery marked completed (simulated verification).');
      await loadData(adminToken);
    }
  };

  const handleAddLocation = async (e: FormEvent) => {
    e.preventDefault();
    const resp = await fetch('/api/admin/locations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: locName,
        category: locCat,
        district: locDistrict,
        address: locAddress,
        contactDetails: locContact,
        hours: locHours,
        acceptanceInfo: 'Added via protected admin console (academic prototype).',
      }),
    });
    if (resp.ok) {
      setLocName('');
      setLocAddress('');
      setLocContact('');
      showOk('Verified demonstration handover location added.');
      await loadData(adminToken);
    }
  };

  const handleDeleteLocation = (id: string, name: string) => {
    setConfirmDialog({
      title: 'Remove Handover Location',
      message: `Remove "${name}" from verified demonstration locations?`,
      confirmLabel: 'Remove',
      danger: true,
      onConfirm: async () => {
        await fetch(`/api/admin/locations/${id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        showOk(`Removed location "${name}".`);
        await loadData(adminToken);
        setConfirmDialog(null);
      },
    });
  };

  const handleManualOcr = async (e: FormEvent) => {
    e.preventDefault();
    if (!ocrTargetId) return;
    const resp = await fetch(`/api/admin/reports/${ocrTargetId}/manual-ocr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        nicNumber: ocrNic,
        fullName: ocrName,
        dateOfBirth: ocrDob,
        note: ocrNote,
      }),
    });
    if (resp.ok) {
      const data = await resp.json();
      showOk(`Manual OCR fields saved. New matches created: ${data.newMatchesCount}.`);
      setOcrNic('');
      setOcrName('');
      setOcrDob('');
      setOcrNote('');
      await loadData(adminToken);
    }
  };

  const handleUpdateSupport = async (id: string, status: string) => {
    await fetch(`/api/admin/support/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status }),
    });
    await loadData(adminToken);
  };

  const handleUpdateSuspicious = async (id: string, status: string) => {
    await fetch(`/api/admin/suspicious/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status }),
    });
    await loadData(adminToken);
  };

  if (statusLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F3FA] dark:bg-[#0F1124]">
        <Loader2 className="h-6 w-6 animate-spin text-[#24265B]" />
      </div>
    );
  }

  // Separate Protected Admin Auth Gate
  if (!adminToken) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#24265B] p-4">
        <div className="w-full max-w-md rounded-xl border border-white/15 bg-white p-6 sm:p-8 shadow-xl dark:bg-[#171A35]">
          <div className="flex items-center gap-2 text-[#24265B] dark:text-white">
            <Shield className="h-5 w-5 text-[#F08075]" />
            <h1 className="text-lg font-bold">
              {needsSetup
                ? 'One-Time Admin Setup'
                : authMode === 'forgot'
                  ? 'Reset Admin Password'
                  : authMode === 'reset'
                    ? 'Enter Reset Token'
                    : 'Administrator Login'}
            </h1>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-[#5C5E78] dark:text-[#A6A9C7]">
            {needsSetup
              ? 'No administrator account exists yet. Complete this one-time setup to lock the console. Public admin registration is permanently disabled after creation.'
              : authMode === 'forgot'
                ? 'Enter the registered administrator email address to generate a single-use password reset token (valid for 20 minutes). This form never reveals whether an email is registered.'
                : authMode === 'reset'
                  ? 'Paste the single-use reset token and choose a new password (10+ characters).'
                  : 'Protected administrative console. Sign in with your admin username or email and password. Failed attempts trigger a temporary lockout.'}
          </p>

          {forgotMessage && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-[#2E936A]/40 bg-[#2E936A]/10 px-3 py-2 text-xs text-[#171A35] dark:text-white">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2E936A]" />
              <span>{forgotMessage}</span>
            </div>
          )}

          {authMode === 'forgot' && !needsSetup ? (
            <form onSubmit={handleForgotSubmit} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                  Administrator Email
                </label>
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="admin@findback.lk"
                  className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                />
              </div>
              {authError && (
                <div className="flex items-start gap-2 rounded-lg border border-[#D9535D]/40 bg-[#D9535D]/10 px-3 py-2 text-xs text-[#171A35] dark:text-white">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D9535D]" />
                  <span>{authError}</span>
                </div>
              )}
              <button
                type="submit"
                disabled={authBusy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#F08075] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#E56B60] disabled:opacity-50"
              >
                {authBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                Request Reset Token
              </button>
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setAuthError('');
                    setAuthMode('login');
                  }}
                  className="text-[#5C5E78] hover:text-[#24265B] dark:text-[#A6A9C7]"
                >
                  Back to Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthError('');
                    setAuthMode('reset');
                  }}
                  className="font-semibold text-[#F08075] hover:underline"
                >
                  Have a reset token?
                </button>
              </div>
            </form>
          ) : authMode === 'reset' && !needsSetup ? (
            <form onSubmit={handleResetSubmit} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                  Single-Use Reset Token
                </label>
                <input
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 font-mono text-xs text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                  New Password (10+ characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={resetNewPass}
                  onChange={(e) => setResetNewPass(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={resetConfirmPass}
                  onChange={(e) => setResetConfirmPass(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                />
              </div>
              {authError && (
                <div className="flex items-start gap-2 rounded-lg border border-[#D9535D]/40 bg-[#D9535D]/10 px-3 py-2 text-xs text-[#171A35] dark:text-white">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D9535D]" />
                  <span>{authError}</span>
                </div>
              )}
              <button
                type="submit"
                disabled={authBusy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#F08075] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#E56B60] disabled:opacity-50"
              >
                {authBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                Update Password
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthError('');
                  setAuthMode('login');
                }}
                className="w-full text-center text-xs text-[#5C5E78] hover:text-[#24265B] dark:text-[#A6A9C7]"
              >
                Back to Login
              </button>
            </form>
          ) : (
            <form onSubmit={handleAuthSubmit} className="mt-5 space-y-3.5">
              {needsSetup ? (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                      Admin Username
                    </label>
                    <input
                      type="text"
                      required
                      value={setupUsername}
                      onChange={(e) => setSetupUsername(e.target.value)}
                      placeholder="findback_admin"
                      className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 font-mono text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={setupFullName}
                      onChange={(e) => setSetupFullName(e.target.value)}
                      className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                      Admin Email (for password recovery)
                    </label>
                    <input
                      type="email"
                      required
                      value={setupEmail}
                      onChange={(e) => setSetupEmail(e.target.value)}
                      placeholder="admin@findback.lk"
                      className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                    Username or Email
                  </label>
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={loginIdentifier}
                    onChange={(e) => setLoginIdentifier(e.target.value)}
                    placeholder="findback_admin or admin@findbacksl.example"
                    className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                  {needsSetup ? 'Admin Password (10+ characters)' : 'Password'}
                </label>
                <input
                  type="password"
                  required
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  minLength={needsSetup ? 10 : 1}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                />
              </div>

              {needsSetup && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    required
                    autoComplete="new-password"
                    minLength={10}
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                  />
                </div>
              )}

              {authError && (
                <div className="flex items-start gap-2 rounded-lg border border-[#D9535D]/40 bg-[#D9535D]/10 px-3 py-2 text-xs text-[#171A35] dark:text-white">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D9535D]" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#F08075] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#E56B60] disabled:opacity-50"
              >
                {authBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                {authBusy ? 'Verifying…' : needsSetup ? 'Create & Lock Admin Console' : 'Sign In'}
              </button>

              {!needsSetup && (
                <div className="flex items-center justify-between pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError('');
                      setForgotMessage('');
                      setAuthMode('forgot');
                    }}
                    className="font-medium text-[#41468B] hover:text-[#F08075] dark:text-[#C5C8E6]"
                  >
                    Forgot Password?
                  </button>
                  <span className="text-[11px] text-[#74758C]">No public registration</span>
                </div>
              )}
            </form>
          )}

          <p className="mt-4 text-center text-[11px] text-[#74758C] dark:text-[#A6A9C7]">
            Academic prototype simulation — not an official government portal.
          </p>

          <button
            type="button"
            onClick={onExit}
            className="mt-3 w-full text-center text-xs font-medium text-[#5C5E78] hover:text-[#24265B] dark:text-[#A6A9C7]"
          >
            Return to public website
          </button>
        </div>
      </div>
    );
  }

  const unreadAdminCount = (workspace?.adminNotifications || []).filter((n) => !n.read).length;

  // Exact 10-item sidebar (9 tabs + Logout button)
  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard; badge?: number }> = [
    { id: 'dashboard', label: t.dashboard, icon: LayoutDashboard },
    { id: 'lost-reports', label: t.lostReports, icon: FileSearch },
    { id: 'found-reports', label: t.foundReports, icon: FileText },
    { id: 'claims', label: t.claims, icon: ClipboardList },
    { id: 'notifications', label: t.notifications, icon: Bell, badge: unreadAdminCount },
    { id: 'tracking', label: t.tracking, icon: Search },
    { id: 'audit', label: t.audit, icon: History },
    { id: 'settings', label: t.settings, icon: Settings },
    { id: 'change-password', label: t.changePassword, icon: KeyRound },
  ];

  const filteredLost = (workspace?.lostReports || []).filter((r) => {
    const q = lostSearch.trim().toLowerCase();
    const matchesQ = !q || r.referenceNumber.toLowerCase().includes(q) || r.district.toLowerCase().includes(q) || r.fullName.toLowerCase().includes(q);
    const matchesSt = lostStatusFilter === 'All' || r.status === lostStatusFilter;
    return matchesQ && matchesSt;
  });

  const filteredFound = (workspace?.foundReports || []).filter((f) => {
    const srcOk = foundFilter === 'all' ? true : foundFilter === 'guest' ? Boolean(f.isGuestReport) : !f.isGuestReport;
    const q = foundSearch.trim().toLowerCase();
    const matchesQ = !q || f.referenceNumber.toLowerCase().includes(q) || f.district.toLowerCase().includes(q);
    const matchesSt = foundStatusFilter === 'All' || f.status === foundStatusFilter;
    return srcOk && matchesQ && matchesSt;
  });

  const filteredClaims = (workspace?.claims || []).filter((c) => {
    const stOk = claimFilter === 'All' || c.displayStatus === claimFilter;
    const q = claimSearch.trim().toLowerCase();
    const qOk = !q || c.referenceNumber.toLowerCase().includes(q) || (c.claimantName || '').toLowerCase().includes(q);
    return stOk && qOk;
  });

  const filteredAudit = (workspace?.auditLogs || []).filter((a) => {
    if (!auditFilter.trim()) return true;
    const q = auditFilter.toLowerCase();
    return (
      a.action.toLowerCase().includes(q) ||
      a.actorId.toLowerCase().includes(q) ||
      (a.targetRef || '').toLowerCase().includes(q) ||
      a.detail.toLowerCase().includes(q)
    );
  });

  const renderSidebar = () => (
    <aside className="flex h-full w-64 flex-col bg-[#24265B] text-white">
      <div className="flex h-16 items-center gap-2.5 border-b border-white/10 px-5">
        <Shield className="h-5 w-5 text-[#F08075]" />
        <div className="leading-tight">
          <div className="text-sm font-bold">FindBack SL</div>
          <div className="text-[11px] text-[#C1C4E2]">{t.consoleTitle}</div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map(({ id, label, icon: Icon, badge }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                active ? 'bg-[#F08075] text-white' : 'text-[#D8DAF0] hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{label}</span>
              </span>
              {typeof badge === 'number' && badge > 0 && (
                <span className="shrink-0 font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/20">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#D8DAF0] hover:bg-white/10 hover:text-white"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span className="truncate">{t.logout}</span>
        </button>
      </nav>

      <div className="border-t border-white/10 p-3">
        <select
          value={adminLang}
          onChange={(e) => setAdminLang(e.target.value as WebsiteLang)}
          aria-label="Admin language"
          className="w-full rounded-lg border border-white/20 bg-[#1B1D4A] px-2.5 py-1.5 text-xs text-white"
        >
          <option value="en">English</option>
          <option value="ta">தமிழ் (Tamil)</option>
          <option value="si">සිංහල (Sinhala)</option>
        </select>
      </div>
    </aside>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F3FA] text-[#171A35] dark:bg-[#0F1124] dark:text-[#F2F3FC]">
      <div className="hidden lg:block lg:w-64 lg:shrink-0">
        <div className="fixed inset-y-0 left-0 w-64">{renderSidebar()}</div>
      </div>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 shrink-0">{renderSidebar()}</div>
          <div className="flex-1 bg-[#171A35]/60" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#E6E4F0] bg-white px-4 sm:px-6 dark:border-[#2D3260] dark:bg-[#171A35]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-[#E6E4F0] p-1.5 text-[#24265B] lg:hidden dark:border-[#2D3260] dark:text-white"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-sm font-bold text-[#171A35] dark:text-white">
              {navItems.find((n) => n.id === tab)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-3 text-xs text-[#74758C] dark:text-[#A6A9C7]">
            <button
              type="button"
              onClick={() => setTab('notifications')}
              className="relative rounded-lg border border-[#E6E4F0] p-1.5 text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:text-white"
              aria-label="Admin Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadAdminCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F08075] px-1 font-mono text-[9px] font-bold text-white">
                  {unreadAdminCount}
                </span>
              )}
            </button>
            <span className="hidden sm:inline">
              {workspace?.adminAccount.username || 'admin'} · Simulated academic review
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
          {toast && (
            <div className="flex items-center justify-between rounded-lg border border-[#2E936A]/40 bg-[#2E936A]/10 px-4 py-3 text-xs sm:text-sm">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2E936A]" />
                {toast}
              </span>
              <button type="button" onClick={() => setToast('')} className="text-xs underline">
                Dismiss
              </button>
            </div>
          )}
          {errToast && (
            <div className="flex items-center justify-between rounded-lg border border-[#D9535D]/40 bg-[#D9535D]/10 px-4 py-3 text-xs sm:text-sm">
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-[#D9535D]" />
                {errToast}
              </span>
              <button type="button" onClick={() => setErrToast('')} className="text-xs underline">
                Dismiss
              </button>
            </div>
          )}

          {/* 1. DASHBOARD */}
          {tab === 'dashboard' && overview && workspace && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[
                  { label: t.totalLost, value: overview.lostReports ?? 0, target: 'lost-reports' as AdminTab },
                  { label: t.totalFound, value: overview.foundReports ?? 0, target: 'found-reports' as AdminTab },
                  { label: t.pendingClaims, value: overview.pendingClaims ?? 0, target: 'claims' as AdminTab },
                  { label: t.underReviewClaims, value: overview.claimsUnderReview ?? 0, target: 'claims' as AdminTab },
                  { label: t.approvedClaims, value: overview.approvedClaims ?? 0, target: 'claims' as AdminTab },
                  { label: t.rejectedClaims, value: overview.rejectedClaims ?? 0, target: 'claims' as AdminTab },
                  { label: t.activeReports, value: overview.activeReports ?? 0, target: 'lost-reports' as AdminTab },
                  { label: t.expiredReports, value: overview.expiredReports ?? 0, target: 'lost-reports' as AdminTab },
                ].map((k) => (
                  <button
                    key={k.label}
                    type="button"
                    onClick={() => setTab(k.target)}
                    className="rounded-xl border border-[#E6E4F0] bg-white p-4 text-left transition-colors hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#171A35]"
                  >
                    <div className="font-mono text-2xl font-bold text-[#24265B] tabular-nums dark:text-white">
                      {k.value}
                    </div>
                    <div className="mt-1 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">{k.label}</div>
                  </button>
                ))}
              </div>

              {/* Pending Tasks strip */}
              <div className="grid gap-4 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setTab('found-reports')}
                  className="rounded-xl border border-[#E6E4F0] bg-white p-4 text-left text-xs hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#171A35]"
                >
                  <div className="font-mono text-lg font-bold tabular-nums">{overview.ocrFailures ?? 0}</div>
                  <div className="text-[#5C5E78] dark:text-[#A6A9C7]">OCR Manual Review Queue</div>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('tracking')}
                  className="rounded-xl border border-[#E6E4F0] bg-white p-4 text-left text-xs hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#171A35]"
                >
                  <div className="font-mono text-lg font-bold tabular-nums">{overview.pendingHandovers ?? 0}</div>
                  <div className="text-[#5C5E78] dark:text-[#A6A9C7]">Pending Handover Confirmations</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsSubTab('support');
                    setTab('settings');
                  }}
                  className="rounded-xl border border-[#E6E4F0] bg-white p-4 text-left text-xs hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#171A35]"
                >
                  <div className="font-mono text-lg font-bold tabular-nums">
                    {(overview.openSupport ?? 0) + (overview.openSuspicious ?? 0)}
                  </div>
                  <div className="text-[#5C5E78] dark:text-[#A6A9C7]">Open Support & Suspicious Reports</div>
                </button>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <div className="rounded-xl border border-[#E6E4F0] bg-white dark:border-[#2D3260] dark:bg-[#171A35]">
                  <div className="flex items-center justify-between border-b border-[#E6E4F0] px-5 py-3.5 dark:border-[#2D3260]">
                    <h2 className="text-sm font-semibold">Recent Reports</h2>
                    <button type="button" onClick={() => setTab('found-reports')} className="text-xs font-semibold text-[#F08075] hover:underline">
                      View Found
                    </button>
                  </div>
                  <div className="divide-y divide-[#E6E4F0] dark:divide-[#2D3260]">
                    {[
                      ...workspace.lostReports.slice(0, 3).map((r) => ({ id: r.id, ref: r.referenceNumber, kind: 'Lost', district: r.district, status: r.status, createdAt: r.createdAt })),
                      ...workspace.foundReports.slice(0, 3).map((r) => ({ id: r.id, ref: r.referenceNumber, kind: 'Found', district: r.district, status: r.status, createdAt: r.createdAt })),
                    ]
                      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
                      .slice(0, 5)
                      .map((item) => (
                        <div key={`${item.kind}-${item.id}`} className="flex items-center justify-between gap-2 px-5 py-3 text-xs">
                          <div>
                            <span className="font-mono font-semibold">{item.ref}</span>
                            <span className="ml-2 text-[#74758C]">{item.kind} · {item.district}</span>
                          </div>
                          <span className={`font-medium ${statusColorClass(item.status)}`}>{item.status}</span>
                        </div>
                      ))}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E6E4F0] bg-white dark:border-[#2D3260] dark:bg-[#171A35]">
                  <div className="flex items-center justify-between border-b border-[#E6E4F0] px-5 py-3.5 dark:border-[#2D3260]">
                    <h2 className="text-sm font-semibold">Recent Recovery Claims</h2>
                    <button type="button" onClick={() => setTab('claims')} className="text-xs font-semibold text-[#F08075] hover:underline">
                      View all
                    </button>
                  </div>
                  <div className="divide-y divide-[#E6E4F0] dark:divide-[#2D3260]">
                    {workspace.claims.length === 0 ? (
                      <p className="p-5 text-xs text-[#74758C]">No recovery claims submitted yet.</p>
                    ) : (
                      workspace.claims.slice(0, 5).map((c) => (
                        <div key={c.id} className="flex items-center justify-between gap-2 px-5 py-3 text-xs">
                          <div>
                            <span className="font-mono font-semibold">{c.referenceNumber}</span>
                            <span className="ml-2 text-[#74758C]">{formatShortDate(c.createdAt)}</span>
                          </div>
                          <span className={`font-semibold ${statusColorClass(c.displayStatus)}`}>{c.displayStatus}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#E6E4F0] bg-white dark:border-[#2D3260] dark:bg-[#171A35]">
                <div className="flex items-center justify-between border-b border-[#E6E4F0] px-5 py-3.5 dark:border-[#2D3260]">
                  <h2 className="text-sm font-semibold">{t.recentActivities}</h2>
                  <button type="button" onClick={() => setTab('audit')} className="text-xs font-semibold text-[#F08075] hover:underline">
                    View all
                  </button>
                </div>
                <div className="divide-y divide-[#E6E4F0] dark:divide-[#2D3260]">
                  {recentActivities.length === 0 ? (
                    <p className="p-5 text-xs text-[#74758C]">No activities recorded yet.</p>
                  ) : (
                    recentActivities.map((a) => (
                      <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
                        <div>
                          <span className="font-mono font-semibold text-[#24265B] dark:text-white">{a.action}</span>
                          {a.targetRef && <span className="ml-2 font-mono text-[#74758C]">{a.targetRef}</span>}
                          <div className="mt-0.5 text-[#5C5E78] dark:text-[#A6A9C7]">{a.detail}</div>
                        </div>
                        <span className="font-mono text-[11px] text-[#74758C]">{formatDateTime(a.createdAt)}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 2. LOST NIC REPORTS */}
          {tab === 'lost-reports' && workspace && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  value={lostSearch}
                  onChange={(e) => setLostSearch(e.target.value)}
                  placeholder="Search reference, name, or district…"
                  className="w-full max-w-xs rounded-lg border border-[#E6E4F0] bg-white px-3.5 py-2 text-xs dark:border-[#2D3260] dark:bg-[#171A35]"
                />
                <select
                  value={lostStatusFilter}
                  onChange={(e) => setLostStatusFilter(e.target.value)}
                  className="rounded-lg border border-[#E6E4F0] bg-white px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#171A35]"
                >
                  <option value="All">All Statuses</option>
                  <option value="Searching for Potential Matches">Searching for Potential Matches</option>
                  <option value="Potential Match Found">Potential Match Found</option>
                  <option value="Claim Under Review">Claim Under Review</option>
                  <option value="Recovery Completed">Recovery Completed</option>
                  <option value="Closed">Closed</option>
                  <option value="Archived">Archived</option>
                  <option value="Expired">Expired</option>
                </select>
              </div>
              <div className="rounded-xl border border-[#E6E4F0] bg-white overflow-x-auto dark:border-[#2D3260] dark:bg-[#171A35]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E6E4F0] bg-[#F4F3FA] dark:border-[#2D3260] dark:bg-[#0F1124]">
                    <tr>
                      <th className="px-4 py-3">Reference</th>
                      <th className="px-4 py-3">Source</th>
                      <th className="px-4 py-3">District</th>
                      <th className="px-4 py-3">NIC (Masked)</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Private Images</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E4F0] dark:divide-[#2D3260]">
                    {filteredLost.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-[#74758C]">No Lost NIC reports match your filter.</td>
                      </tr>
                    ) : (
                      filteredLost.map((r) => (
                        <tr key={r.id}>
                          <td className="px-4 py-3 font-mono font-semibold whitespace-nowrap">
                            {r.referenceNumber}
                            {r.isSuspectedDuplicate && (
                              <span className="ml-2 text-[10px] font-sans font-semibold text-[#C2781A] dark:text-[#E8A34A]">
                                Duplicate?
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">{r.isGuestReport ? 'Public Guest' : 'Registered'}</td>
                          <td className="px-4 py-3">{r.district}</td>
                          <td className="px-4 py-3 font-mono">{r.nicNumberMasked}</td>
                          <td className={`px-4 py-3 font-medium ${statusColorClass(r.status)}`}>{r.status}</td>
                          <td className="px-4 py-3 space-x-2 whitespace-nowrap">
                            {r.frontDocId ? (
                              <button
                                type="button"
                                onClick={() => handleOpenPrivateDocument(r.frontDocId!, `${r.referenceNumber} · Front`)}
                                className="font-semibold text-[#41468B] hover:underline dark:text-[#C5C8E6]"
                              >
                                Front
                              </button>
                            ) : (
                              <span className="text-[#74758C]">—</span>
                            )}
                            {r.backDocId && (
                              <button
                                type="button"
                                onClick={() => handleOpenPrivateDocument(r.backDocId!, `${r.referenceNumber} · Back`)}
                                className="font-semibold text-[#41468B] hover:underline dark:text-[#C5C8E6]"
                              >
                                Back
                              </button>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                            {!r.isSuspectedDuplicate && (
                              <button
                                type="button"
                                onClick={() => handleReportAction('lost', r.id, r.referenceNumber, 'mark_duplicate', 'Flag Duplicate')}
                                className="font-medium text-[#C2781A] hover:underline dark:text-[#E8A34A]"
                              >
                                Dup
                              </button>
                            )}
                            {r.status === 'Closed' || r.status === 'Archived' || r.status === 'Expired' ? (
                              <button
                                type="button"
                                onClick={() => handleReportAction('lost', r.id, r.referenceNumber, 'reopen', 'Reopen')}
                                className="font-medium text-[#2E936A] hover:underline"
                              >
                                Reopen
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleReportAction('lost', r.id, r.referenceNumber, 'close', 'Close')}
                                  className="font-medium text-[#41468B] hover:underline dark:text-[#C5C8E6]"
                                >
                                  Close
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReportAction('lost', r.id, r.referenceNumber, 'archive', 'Archive')}
                                  className="font-medium text-[#74758C] hover:underline"
                                >
                                  Archive
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReportAction('lost', r.id, r.referenceNumber, 'expire', 'Expire')}
                                  className="font-medium text-[#74758C] hover:underline"
                                >
                                  Expire
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveReport('lost', r.id, r.referenceNumber, 'Delete Report')}
                              className="inline-flex items-center gap-0.5 font-semibold text-[#D9535D] hover:underline"
                            >
                              <Trash2 className="h-3 w-3" /> Delete
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. FOUND NIC REPORTS */}
          {tab === 'found-reports' && workspace && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {(['all', 'guest', 'registered'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFoundFilter(f)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
                        foundFilter === f
                          ? 'bg-[#24265B] text-white dark:bg-[#F08075]'
                          : 'border border-[#E6E4F0] bg-white text-[#5C5E78] dark:border-[#2D3260] dark:bg-[#171A35] dark:text-[#A6A9C7]'
                      }`}
                    >
                      {f === 'all' ? 'All' : f === 'guest' ? 'Guest' : 'Registered'}
                    </button>
                  ))}
                  <input
                    type="text"
                    value={foundSearch}
                    onChange={(e) => setFoundSearch(e.target.value)}
                    placeholder="Search ref or district…"
                    className="rounded-lg border border-[#E6E4F0] bg-white px-3 py-1.5 text-xs dark:border-[#2D3260] dark:bg-[#171A35]"
                  />
                  <select
                    value={foundStatusFilter}
                    onChange={(e) => setFoundStatusFilter(e.target.value)}
                    className="rounded-lg border border-[#E6E4F0] bg-white px-3 py-1.5 text-xs dark:border-[#2D3260] dark:bg-[#171A35]"
                  >
                    <option value="All">All Statuses</option>
                    <option value="Searching for Potential Matches">Searching for Potential Matches</option>
                    <option value="Potential Match Found">Potential Match Found</option>
                    <option value="Closed">Closed</option>
                    <option value="Archived">Archived</option>
                    <option value="Expired">Expired</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => setShowManualOcr((v) => !v)}
                  className="rounded-lg border border-[#E6E4F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#171A35] dark:text-white"
                >
                  {showManualOcr ? 'Hide Manual OCR Entry' : 'Manual OCR Entry'}
                </button>
              </div>

              {showManualOcr && (
                <form
                  onSubmit={handleManualOcr}
                  className="grid gap-3 rounded-xl border border-[#E6E4F0] bg-white p-5 sm:grid-cols-2 lg:grid-cols-5 dark:border-[#2D3260] dark:bg-[#171A35]"
                >
                  <select
                    required
                    value={ocrTargetId}
                    onChange={(e) => setOcrTargetId(e.target.value)}
                    className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]"
                  >
                    <option value="">Found Report…</option>
                    {workspace.foundReports.map((f) => (
                      <option key={f.id} value={f.id}>{f.referenceNumber} ({f.ocrStatus})</option>
                    ))}
                  </select>
                  <input placeholder="NIC Number (fictional)" value={ocrNic} onChange={(e) => setOcrNic(e.target.value)} className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 font-mono text-xs dark:border-[#2D3260] dark:bg-[#0F1124]" />
                  <input placeholder="Full Name" value={ocrName} onChange={(e) => setOcrName(e.target.value)} className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]" />
                  <input type="date" value={ocrDob} onChange={(e) => setOcrDob(e.target.value)} className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]" />
                  <button type="submit" className="rounded-lg bg-[#24265B] px-3 py-2 text-xs font-semibold text-white">
                    Save OCR & Match
                  </button>
                  <input placeholder="Reviewer note (optional)" value={ocrNote} onChange={(e) => setOcrNote(e.target.value)} className="sm:col-span-2 lg:col-span-5 rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]" />
                </form>
              )}

              <div className="rounded-xl border border-[#E6E4F0] bg-white overflow-x-auto dark:border-[#2D3260] dark:bg-[#171A35]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E6E4F0] bg-[#F4F3FA] dark:border-[#2D3260] dark:bg-[#0F1124]">
                    <tr>
                      <th className="px-4 py-3">Reference</th>
                      <th className="px-4 py-3">Source</th>
                      <th className="px-4 py-3">District</th>
                      <th className="px-4 py-3">OCR</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Private Images</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E4F0] dark:divide-[#2D3260]">
                    {filteredFound.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-[#74758C]">No Found NIC reports match this filter.</td>
                      </tr>
                    ) : (
                      filteredFound.map((f) => (
                        <tr key={f.id}>
                          <td className="px-4 py-3 font-mono font-semibold whitespace-nowrap">
                            {f.referenceNumber}
                            {f.isSuspectedDuplicate && (
                              <span className="ml-2 text-[10px] font-sans font-semibold text-[#C2781A] dark:text-[#E8A34A]">
                                Duplicate?
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">{f.isGuestReport ? 'Guest' : 'Registered'}</td>
                          <td className="px-4 py-3">{f.district}</td>
                          <td className="px-4 py-3">{f.ocrStatus}</td>
                          <td className={`px-4 py-3 font-medium ${statusColorClass(f.status)}`}>{f.status}</td>
                          <td className="px-4 py-3 space-x-2 whitespace-nowrap">
                            {f.frontDocId && (
                              <button
                                type="button"
                                onClick={() => handleOpenPrivateDocument(f.frontDocId!, `${f.referenceNumber} · Front`)}
                                className="font-semibold text-[#41468B] hover:underline dark:text-[#C5C8E6]"
                              >
                                Front
                              </button>
                            )}
                            {f.backDocId && (
                              <button
                                type="button"
                                onClick={() => handleOpenPrivateDocument(f.backDocId!, `${f.referenceNumber} · Back`)}
                                className="font-semibold text-[#41468B] hover:underline dark:text-[#C5C8E6]"
                              >
                                Back
                              </button>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                            {!f.isSuspectedDuplicate && (
                              <button
                                type="button"
                                onClick={() => handleReportAction('found', f.id, f.referenceNumber, 'mark_duplicate', 'Flag Duplicate')}
                                className="font-medium text-[#C2781A] hover:underline dark:text-[#E8A34A]"
                              >
                                Dup
                              </button>
                            )}
                            {f.status === 'Closed' || f.status === 'Archived' || f.status === 'Expired' ? (
                              <button
                                type="button"
                                onClick={() => handleReportAction('found', f.id, f.referenceNumber, 'reopen', 'Reopen')}
                                className="font-medium text-[#2E936A] hover:underline"
                              >
                                Reopen
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleReportAction('found', f.id, f.referenceNumber, 'close_recovered', 'Close (Recovered)')}
                                  className="font-medium text-[#2E936A] hover:underline"
                                >
                                  Close
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReportAction('found', f.id, f.referenceNumber, 'archive', 'Remove / Archive')}
                                  className="font-medium text-[#74758C] hover:underline"
                                >
                                  Remove
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveReport('found', f.id, f.referenceNumber, 'Delete Found Report')}
                              className="inline-flex items-center gap-0.5 font-semibold text-[#D9535D] hover:underline"
                            >
                              <Trash2 className="h-3 w-3" /> Delete
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. RECOVERY CLAIMS */}
          {tab === 'claims' && workspace && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={claimSearch}
                  onChange={(e) => setClaimSearch(e.target.value)}
                  placeholder="Search Claim ID or name…"
                  className="rounded-lg border border-[#E6E4F0] bg-white px-3 py-1.5 text-xs dark:border-[#2D3260] dark:bg-[#171A35]"
                />
                {(['All', ...CLAIM_STATUS_OPTIONS] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setClaimFilter(st)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                      claimFilter === st
                        ? 'bg-[#24265B] text-white dark:bg-[#F08075]'
                        : 'border border-[#E6E4F0] bg-white text-[#5C5E78] dark:border-[#2D3260] dark:bg-[#171A35] dark:text-[#A6A9C7]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <div className="grid gap-5 lg:grid-cols-12">
                <div className="space-y-3 lg:col-span-5">
                  {filteredClaims.length === 0 ? (
                    <div className="rounded-xl border border-[#E6E4F0] bg-white p-8 text-center text-sm text-[#74758C] dark:border-[#2D3260] dark:bg-[#171A35]">
                      No recovery claims match this filter.
                    </div>
                  ) : (
                    filteredClaims.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => openClaimEditor(c)}
                        className={`w-full rounded-xl border bg-white p-4 text-left transition-colors dark:bg-[#171A35] ${
                          selectedClaim?.id === c.id
                            ? 'border-[#F08075]'
                            : 'border-[#E6E4F0] hover:border-[#41468B] dark:border-[#2D3260]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-sm font-bold">{c.referenceNumber}</span>
                          <span className={`text-xs font-semibold ${statusColorClass(c.displayStatus)}`}>
                            {c.displayStatus}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                          {c.isGuestClaim ? 'Public Claimant' : 'Registered User'}
                          {c.claimantName ? ` · ${c.claimantName}` : ''}
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-xs text-[#171A35] dark:text-[#F2F3FC]">
                          {c.supportingInfo}
                        </p>
                      </button>
                    ))
                  )}
                </div>

                <div className="lg:col-span-7">
                  {!selectedClaim ? (
                    <div className="rounded-xl border border-[#E6E4F0] bg-white p-8 text-center text-sm text-[#74758C] dark:border-[#2D3260] dark:bg-[#171A35]">
                      Select a claim on the left to inspect evidence, record a decision reason, and update status.
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#E6E4F0] bg-white p-5 space-y-4 dark:border-[#2D3260] dark:bg-[#171A35]">
                      <div className="flex items-start justify-between gap-2 border-b border-[#E6E4F0] pb-3 dark:border-[#2D3260]">
                        <div>
                          <div className="font-mono text-base font-bold">{selectedClaim.referenceNumber}</div>
                          <div className="text-xs text-[#74758C]">
                            Submitted {formatDateTime(selectedClaim.createdAt)}
                            {selectedClaim.decisionAt ? ` · Decided ${formatDateTime(selectedClaim.decisionAt)}` : ''}
                          </div>
                        </div>
                        <span className={`text-xs font-semibold ${statusColorClass(selectedClaim.displayStatus)}`}>
                          {selectedClaim.displayStatus}
                        </span>
                      </div>

                      <div className="space-y-2 text-xs">
                        {selectedClaim.claimantName && <div><strong>Claimant:</strong> {selectedClaim.claimantName}</div>}
                        {selectedClaim.claimantContactEmail && <div><strong>Email:</strong> {selectedClaim.claimantContactEmail}</div>}
                        {selectedClaim.claimantContactPhone && <div><strong>Phone:</strong> {selectedClaim.claimantContactPhone}</div>}
                        {selectedClaim.relatedLostRef && <div><strong>Related Lost Ref:</strong> <span className="font-mono">{selectedClaim.relatedLostRef}</span></div>}
                        <div className="rounded-lg bg-[#F4F3FA] p-3 dark:bg-[#0F1124]">
                          <div className="font-semibold text-[#24265B] dark:text-white">Supporting Evidence</div>
                          <p className="mt-1 whitespace-pre-wrap">{selectedClaim.supportingInfo}</p>
                          {selectedClaim.additionalEvidence && (
                            <p className="mt-1.5 text-[#5C5E78] dark:text-[#A6A9C7]">
                              Additional: {selectedClaim.additionalEvidence}
                            </p>
                          )}
                        </div>
                        {selectedClaim.evidenceDocId && (
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenPrivateDocument(
                                selectedClaim.evidenceDocId!,
                                `${selectedClaim.referenceNumber} · Supporting Evidence`,
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E4F0] px-3 py-1.5 text-xs font-semibold text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:text-white"
                          >
                            <Eye className="h-3.5 w-3.5" /> View Uploaded Evidence (Private)
                          </button>
                        )}
                      </div>

                      <div className="space-y-3 border-t border-[#E6E4F0] pt-4 dark:border-[#2D3260]">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-medium">Claim Status</label>
                            <select
                              value={editStatus}
                              onChange={(e) => setEditStatus(e.target.value)}
                              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]"
                            >
                              {CLAIM_STATUS_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>{opt}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium">Decision Reason (Audit Log)</label>
                            <input
                              type="text"
                              value={editReason}
                              onChange={(e) => setEditReason(e.target.value)}
                              placeholder="e.g. Verified supporting proof / Missing details"
                              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium">
                            Public Instructions (Shown in Public Claim Tracking)
                          </label>
                          <textarea
                            rows={2}
                            value={editPublicNote}
                            onChange={(e) => setEditPublicNote(e.target.value)}
                            placeholder="Safe instructions shown to the claimant (never enter private notes or PII)."
                            className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium">
                            Internal Admin Note (Strictly Private — Admin Only)
                          </label>
                          <textarea
                            rows={2}
                            value={editInternalNote}
                            onChange={(e) => setEditInternalNote(e.target.value)}
                            placeholder="Internal review remarks kept strictly inside Admin Console."
                            className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]"
                          />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={claimSaving}
                            onClick={() => handleSaveClaim()}
                            className="rounded-lg bg-[#24265B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#41468B] disabled:opacity-50"
                          >
                            Save Status
                          </button>
                          <button
                            type="button"
                            disabled={claimSaving}
                            onClick={() => handleSaveClaim('Additional Information Required')}
                            className="rounded-lg border border-[#E8A34A] px-3 py-2 text-xs font-semibold text-[#C2781A] dark:text-[#E8A34A]"
                          >
                            Request Info
                          </button>
                          <button
                            type="button"
                            disabled={claimSaving}
                            onClick={() => handleSaveClaim('Approved')}
                            className="rounded-lg bg-[#2E936A] px-3 py-2 text-xs font-semibold text-white"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={claimSaving}
                            onClick={() => handleSaveClaim('Rejected')}
                            className="rounded-lg bg-[#D9535D] px-3 py-2 text-xs font-semibold text-white"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            disabled={claimSaving}
                            onClick={() => handleSaveClaim('Recovery Completed')}
                            className="rounded-lg bg-[#41468B] px-3 py-2 text-xs font-semibold text-white"
                          >
                            Complete Recovery
                          </button>
                          <button
                            type="button"
                            disabled={claimSaving}
                            onClick={() => handleSaveClaim('Closed')}
                            className="rounded-lg border border-[#E6E4F0] px-3 py-2 text-xs font-semibold text-[#5C5E78] hover:border-[#41468B] dark:border-[#2D3260] dark:text-[#A6A9C7]"
                          >
                            Close Claim
                          </button>
                          {selectedClaim.displayStatus !== 'Approved' &&
                            selectedClaim.displayStatus !== 'Recovery Completed' && (
                              <button
                                type="button"
                                disabled={claimSaving}
                                onClick={() => handleDeleteClaim(selectedClaim)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#D9535D]/50 px-3 py-2 text-xs font-semibold text-[#D9535D] hover:bg-[#D9535D]/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Delete Claim
                              </button>
                            )}
                        </div>
                        {(selectedClaim.displayStatus === 'Approved' ||
                          selectedClaim.displayStatus === 'Recovery Completed') && (
                          <p className="text-[11px] text-[#74758C]">
                            Approved and completed claims are protected and cannot be permanently deleted. Use Close Claim instead to preserve history.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 5. NOTIFICATIONS CENTRE */}
          {tab === 'notifications' && workspace && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                  Unread notifications: <strong>{unreadAdminCount}</strong>
                </p>
                <div className="flex flex-wrap gap-2">
                  {unreadAdminCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E4F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#171A35] dark:text-white"
                    >
                      <Check className="h-3.5 w-3.5" /> Mark All Read
                    </button>
                  )}
                  {workspace.adminNotifications.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearNotifications}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9535D]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#D9535D] hover:bg-[#D9535D]/10 dark:bg-[#171A35]"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Clear Notifications
                    </button>
                  )}
                </div>
              </div>
              <div className="divide-y divide-[#E6E4F0] rounded-xl border border-[#E6E4F0] bg-white dark:divide-[#2D3260] dark:border-[#2D3260] dark:bg-[#171A35]">
                {workspace.adminNotifications.length === 0 ? (
                  <p className="p-8 text-center text-xs text-[#74758C]">No notifications yet.</p>
                ) : (
                  workspace.adminNotifications.map((n) => (
                    <div
                      key={n.id}
                      className={`flex flex-wrap items-start justify-between gap-3 px-5 py-4 text-xs ${
                        n.read ? '' : 'bg-[#F08075]/5'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#171A35] dark:text-white">{n.title}</span>
                          {n.relatedRef && <span className="font-mono text-[11px] text-[#74758C]">{n.relatedRef}</span>}
                          {!n.read && <span className="text-[10px] font-semibold text-[#F08075]">NEW</span>}
                        </div>
                        <p className="mt-1 text-[#5C5E78] dark:text-[#A6A9C7]">{n.message}</p>
                        <p className="mt-1 font-mono text-[11px] text-[#74758C]">{formatDateTime(n.createdAt)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {!n.read && (
                          <button
                            type="button"
                            onClick={() => handleMarkNotifRead(n.id)}
                            className="rounded-lg border border-[#E6E4F0] px-2.5 py-1 text-[11px] font-semibold hover:border-[#F08075] dark:border-[#2D3260]"
                          >
                            Mark read
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteNotification(n.id, n.title)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#D9535D]/40 px-2.5 py-1 text-[11px] font-semibold text-[#D9535D] hover:bg-[#D9535D]/10"
                        >
                          <Trash2 className="h-3 w-3" /> Delete
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 6. REPORT TRACKING & HANDOVERS */}
          {tab === 'tracking' && workspace && (
            <div className="space-y-6">
              <div className="rounded-xl border border-[#E6E4F0] bg-white p-5 space-y-4 dark:border-[#2D3260] dark:bg-[#171A35]">
                <div>
                  <h2 className="text-sm font-semibold">Unified Reference Lookup</h2>
                  <p className="text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                    Test what visitors see when entering a Lost Report Ref (<span className="font-mono">FBSL-L-...</span>), Found Report Ref (<span className="font-mono">FBSL-F-...</span>), or Claim ID (<span className="font-mono">FBSL-C-...</span>).
                  </p>
                </div>
                <form onSubmit={handleTrackLookup} className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    required
                    value={trackQuery}
                    onChange={(e) => setTrackQuery(e.target.value)}
                    placeholder="e.g. FBSL-L-2026-..., FBSL-F-2026-..., or FBSL-C-2026-..."
                    className="flex-1 min-w-[220px] rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3.5 py-2 font-mono text-xs dark:border-[#2D3260] dark:bg-[#0F1124]"
                  />
                  <button
                    type="submit"
                    disabled={trackBusy}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#F08075] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {trackBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Lookup
                  </button>
                </form>
                {trackError && (
                  <p className="text-xs text-[#D9535D]">{trackError}</p>
                )}
                {trackResult && (
                  <div className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] p-4 space-y-3 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold">{trackResult.referenceNumber}</span>
                      <span className={`font-semibold ${statusColorClass(trackResult.status)}`}>{trackResult.status}</span>
                    </div>
                    <p>{trackResult.publicMessage}</p>
                    <p className="text-[#5C5E78] dark:text-[#A6A9C7]"><strong>Next step:</strong> {trackResult.nextAction}</p>
                    <ol className="space-y-1.5 border-t border-[#E6E4F0] pt-2 dark:border-[#2D3260]">
                      {trackResult.history.map((h, i) => (
                        <li key={`${h.createdAt}-${i}`} className="flex justify-between gap-2">
                          <span><strong>{h.status}</strong> — {h.message}</span>
                          <span className="font-mono text-[11px] text-[#74758C] whitespace-nowrap">{formatDateTime(h.createdAt)}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>

              {/* Preserved Handover Confirmation workflow */}
              <div className="space-y-3">
                <h2 className="text-sm font-semibold">Scheduled Handovers (Simulated Desk Confirmation)</h2>
                {workspace.handovers.length === 0 ? (
                  <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 text-xs text-[#74758C] dark:border-[#2D3260] dark:bg-[#171A35]">
                    No scheduled handovers yet.
                  </div>
                ) : (
                  workspace.handovers.map((h) => (
                    <div key={h.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6E4F0] bg-white p-4 dark:border-[#2D3260] dark:bg-[#171A35]">
                      <div>
                        <div className="text-sm font-semibold">{h.locationName}</div>
                        <div className="text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                          {h.preferredDate} at {h.preferredTime} · Status: <strong>{h.status}</strong>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {h.status !== 'Received by Authorized Recipient' && h.status !== 'Recovery Completed' && (
                          <button
                            type="button"
                            onClick={() => handleConfirmReceipt(h.id)}
                            className="rounded-lg bg-[#24265B] px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Confirm Receipt (Sim)
                          </button>
                        )}
                        {h.status === 'Received by Authorized Recipient' && (
                          <button
                            type="button"
                            onClick={() => handleConfirmFinal(h.id)}
                            className="rounded-lg bg-[#2E936A] px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Confirm Final Recovery (Sim)
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 7. AUDIT LOGS */}
          {tab === 'audit' && workspace && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  type="text"
                  value={auditFilter}
                  onChange={(e) => setAuditFilter(e.target.value)}
                  placeholder="Filter audit logs by action, actor ID, or record ref…"
                  className="w-full max-w-md rounded-lg border border-[#E6E4F0] bg-white px-3.5 py-2 text-xs dark:border-[#2D3260] dark:bg-[#171A35]"
                />
                <span className="text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                  Audit logs are read-only and preserved for accountability (cannot be deleted or modified).
                </span>
              </div>
              <div className="rounded-xl border border-[#E6E4F0] bg-white overflow-x-auto dark:border-[#2D3260] dark:bg-[#171A35]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E6E4F0] bg-[#F4F3FA] dark:border-[#2D3260] dark:bg-[#0F1124]">
                    <tr>
                      <th className="px-4 py-2.5">Timestamp</th>
                      <th className="px-4 py-2.5">Actor</th>
                      <th className="px-4 py-2.5">Role</th>
                      <th className="px-4 py-2.5">Action</th>
                      <th className="px-4 py-2.5">Record ID</th>
                      <th className="px-4 py-2.5">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E4F0] dark:divide-[#2D3260]">
                    {filteredAudit.map((a) => (
                      <tr key={a.id}>
                        <td className="px-4 py-2 font-mono whitespace-nowrap">{formatDateTime(a.createdAt)}</td>
                        <td className="px-4 py-2 font-mono text-[11px]">{a.actorId}</td>
                        <td className="px-4 py-2">{a.actorRole}</td>
                        <td className="px-4 py-2 font-mono font-semibold">{a.action}</td>
                        <td className="px-4 py-2 font-mono">{a.targetRef || '—'}</td>
                        <td className="px-4 py-2">{a.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 8. ADMIN SETTINGS (with clean sub-tabs preserving Locations, Users, Support/Suspicious, System Logs) */}
          {tab === 'settings' && workspace && (
            <div className="space-y-5">
              <div className="inline-flex flex-wrap rounded-lg bg-[#ECEAF6] p-1 dark:bg-[#21254A]">
                {([
                  ['general', 'General'],
                  ['system', 'System & Email Logs'],
                  ['locations', 'Handover Locations'],
                  ['users', 'Users'],
                  ['support', 'Support & Flags'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSettingsSubTab(id)}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${
                      settingsSubTab === id
                        ? 'bg-white text-[#24265B] shadow-sm dark:bg-[#171A35] dark:text-white'
                        : 'text-[#5C5E78] dark:text-[#A6A9C7]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {settingsSubTab === 'general' && (
                <form
                  onSubmit={handleSaveSettings}
                  className="max-w-2xl rounded-xl border border-[#E6E4F0] bg-white p-6 space-y-4 text-xs dark:border-[#2D3260] dark:bg-[#171A35]"
                >
                  <h2 className="text-sm font-semibold">Administrator Profile & Expiry Policy</h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-medium">Admin Full Name</label>
                      <input value={setFullName} onChange={(e) => setSetFullName(e.target.value)} className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 dark:border-[#2D3260] dark:bg-[#0F1124]" />
                    </div>
                    <div>
                      <label className="mb-1 block font-medium">Admin Email</label>
                      <input type="email" value={setEmail} onChange={(e) => setSetEmail(e.target.value)} className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 dark:border-[#2D3260] dark:bg-[#0F1124]" />
                    </div>
                    <div>
                      <label className="mb-1 block font-medium">Contact Info</label>
                      <input value={setContact} onChange={(e) => setSetContact(e.target.value)} className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 dark:border-[#2D3260] dark:bg-[#0F1124]" />
                    </div>
                    <div>
                      <label className="mb-1 block font-medium">Report Validity (Days: 7–365)</label>
                      <input type="number" min={7} max={365} value={setExpiryDays} onChange={(e) => setSetExpiryDays(Number(e.target.value))} className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 font-mono dark:border-[#2D3260] dark:bg-[#0F1124]" />
                    </div>
                    <div>
                      <label className="mb-1 block font-medium">Admin Interface Language</label>
                      <select value={setLangPref} onChange={(e) => setSetLangPref(e.target.value as WebsiteLang)} className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 dark:border-[#2D3260] dark:bg-[#0F1124]">
                        <option value="en">English</option>
                        <option value="ta">தமிழ் (Tamil)</option>
                        <option value="si">සිංහල (Sinhala)</option>
                      </select>
                    </div>
                  </div>
                  <div className="space-y-2 pt-1">
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={setNotifyReports} onChange={(e) => setSetNotifyReports(e.target.checked)} />
                      <span>Notify admin when new Lost or Found reports are submitted</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={setNotifyClaims} onChange={(e) => setSetNotifyClaims(e.target.checked)} />
                      <span>Notify admin when new Recovery Claims are submitted</span>
                    </label>
                  </div>
                  <button type="submit" disabled={settingsSaving} className="rounded-lg bg-[#F08075] px-4 py-2 font-semibold text-white disabled:opacity-50">
                    {settingsSaving ? 'Saving…' : 'Save Settings'}
                  </button>
                  <div className="mt-4 border-t border-[#E6E4F0] pt-4 dark:border-[#2D3260]">
                    <div className="font-semibold text-[#171A35] dark:text-white">Administrator Account Protection</div>
                    <p className="mt-1 text-[#5C5E78] dark:text-[#A6A9C7]">
                      The only active administrator account (<strong>{workspace.adminAccount.username}</strong>) cannot be deleted. Use the <strong>Change Password</strong> page to update your credentials securely.
                    </p>
                    <button
                      type="button"
                      disabled
                      className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#E6E4F0] px-3 py-1.5 text-xs font-semibold text-[#74758C] opacity-60 cursor-not-allowed dark:border-[#2D3260]"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete Admin Account (Protected)
                    </button>
                  </div>
                </form>
              )}

              {settingsSubTab === 'system' && (
                <div className="space-y-5">
                  <div className="rounded-xl border border-[#E6E4F0] bg-white p-5 space-y-2 text-xs dark:border-[#2D3260] dark:bg-[#171A35]">
                    <h2 className="text-sm font-semibold">System Status</h2>
                    <div><strong>OCR & Translation Service:</strong> {geminiConfigured ? 'Configured via GEMINI_API_KEY' : 'Not configured'}</div>
                    <div><strong>SMTP Email Dispatch:</strong> {smtpConfigured ? 'Configured' : 'Not configured (reset tokens print to server console in local dev)'}</div>
                    <div><strong>Admin Auth Override:</strong> {usesEnvSecret ? 'Controlled by ADMIN_PASSCODE environment secret' : 'Database scrypt password hash'}</div>
                    <div><strong>Screenshot Notice:</strong> Standard web browsers cannot completely prevent screenshots; private NIC images are never exposed on public URLs.</div>
                    <div className="pt-1 text-[#74758C] dark:text-[#A6A9C7]">
                      Academic prototype disclosure: Not affiliated with Sri Lankan government, Police, or Postal services.
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E6E4F0] bg-white overflow-x-auto dark:border-[#2D3260] dark:bg-[#171A35]">
                    <div className="border-b border-[#E6E4F0] px-4 py-3 text-sm font-semibold dark:border-[#2D3260]">
                      Notification Email Logs
                    </div>
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#E6E4F0] bg-[#F4F3FA] dark:border-[#2D3260] dark:bg-[#0F1124]">
                        <tr>
                          <th className="px-4 py-2.5">Time</th>
                          <th className="px-4 py-2.5">Recipient</th>
                          <th className="px-4 py-2.5">Subject</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5">Detail</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6E4F0] dark:divide-[#2D3260]">
                        {workspace.emailLogs.map((e) => (
                          <tr key={e.id}>
                            <td className="px-4 py-2 font-mono whitespace-nowrap">{formatDateTime(e.createdAt)}</td>
                            <td className="px-4 py-2 font-mono">{e.recipientMasked}</td>
                            <td className="px-4 py-2">{e.subject}</td>
                            <td className="px-4 py-2 font-semibold">{e.status}</td>
                            <td className="px-4 py-2">{e.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {settingsSubTab === 'locations' && (
                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="space-y-2">
                    {workspace.locations.map((loc) => (
                      <div key={loc.id} className="flex items-start justify-between gap-2 rounded-xl border border-[#E6E4F0] bg-white p-4 text-xs dark:border-[#2D3260] dark:bg-[#171A35]">
                        <div>
                          <div className="font-semibold">{loc.name}</div>
                          <div className="text-[#5C5E78] dark:text-[#A6A9C7]">{loc.category} · {loc.district}</div>
                          <div className="text-[#74758C] dark:text-[#A6A9C7]">{loc.address}</div>
                        </div>
                        <button type="button" onClick={() => handleDeleteLocation(loc.id, loc.name)} className="p-1 text-[#D9535D]">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleAddLocation} className="h-fit space-y-3 rounded-xl border border-[#E6E4F0] bg-white p-5 dark:border-[#2D3260] dark:bg-[#171A35]">
                    <h2 className="text-sm font-semibold">Add Demo Handover Location</h2>
                    <input required placeholder="Location Name" value={locName} onChange={(e) => setLocName(e.target.value)} className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]" />
                    <select value={locCat} onChange={(e) => setLocCat(e.target.value as HandoverLocation['category'])} className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]">
                      <option>Police Station</option>
                      <option>Railway Station Master / Enquiry Office</option>
                      <option>Authorized Recovery Centre</option>
                    </select>
                    <select value={locDistrict} onChange={(e) => setLocDistrict(e.target.value)} className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]">
                      {SRI_LANKA_DISTRICTS.map((d) => <option key={d}>{d}</option>)}
                    </select>
                    <input required placeholder="Address" value={locAddress} onChange={(e) => setLocAddress(e.target.value)} className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]" />
                    <input placeholder="Contact" value={locContact} onChange={(e) => setLocContact(e.target.value)} className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]" />
                    <input placeholder="Hours" value={locHours} onChange={(e) => setLocHours(e.target.value)} className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]" />
                    <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-[#F08075] px-4 py-2 text-xs font-semibold text-white">
                      <Plus className="h-3.5 w-3.5" /> Add Location
                    </button>
                  </form>
                </div>
              )}

              {settingsSubTab === 'users' && (
                <div className="rounded-xl border border-[#E6E4F0] bg-white overflow-x-auto dark:border-[#2D3260] dark:bg-[#171A35]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E6E4F0] bg-[#F4F3FA] dark:border-[#2D3260] dark:bg-[#0F1124]">
                      <tr>
                        <th className="px-4 py-3">Name</th>
                        <th className="px-4 py-3">Email</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3">Lang</th>
                        <th className="px-4 py-3">Lost / Found</th>
                        <th className="px-4 py-3">Joined</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E4F0] dark:divide-[#2D3260]">
                      {workspace.users.map((u) => (
                        <tr key={u.id}>
                          <td className="px-4 py-3 font-medium">{u.fullName}</td>
                          <td className="px-4 py-3 font-mono">{u.email}</td>
                          <td className="px-4 py-3 capitalize">{u.role}</td>
                          <td className="px-4 py-3 uppercase">{u.websiteLang}</td>
                          <td className="px-4 py-3 font-mono tabular-nums">{u.lostCount} / {u.foundCount}</td>
                          <td className="px-4 py-3 font-mono whitespace-nowrap">{formatShortDate(u.createdAt)}</td>
                          <td className="px-4 py-3 text-right">
                            {u.role === 'admin' ? (
                              <span className="text-[11px] text-[#74758C]">Protected</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u)}
                                className="inline-flex items-center gap-1 font-semibold text-[#D9535D] hover:underline"
                              >
                                <Trash2 className="h-3 w-3" /> Delete User
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {settingsSubTab === 'support' && (
                <div className="space-y-6">
                  <div className="space-y-3">
                    <h2 className="text-sm font-semibold">Support Requests</h2>
                    {workspace.supportRequests.length === 0 ? (
                      <p className="text-xs text-[#74758C]">No support requests.</p>
                    ) : (
                      workspace.supportRequests.map((s) => (
                        <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6E4F0] bg-white p-4 text-xs dark:border-[#2D3260] dark:bg-[#171A35]">
                          <div>
                            <div className="font-semibold">{s.subject} ({s.category})</div>
                            <div className="mt-0.5 text-[#5C5E78] dark:text-[#A6A9C7]">{s.message}</div>
                          </div>
                          <div className="flex gap-1.5">
                            {['Open', 'In Review', 'Resolved'].map((st) => (
                              <button key={st} type="button" onClick={() => handleUpdateSupport(s.id, st)} className={`rounded border px-2.5 py-1 ${s.status === st ? 'bg-[#24265B] text-white' : 'border-[#E6E4F0] dark:border-[#2D3260]'}`}>
                                {st}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="space-y-3">
                    <h2 className="text-sm font-semibold">Suspicious Activity Reports</h2>
                    {workspace.suspiciousReports.length === 0 ? (
                      <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 text-xs text-[#74758C] dark:border-[#2D3260] dark:bg-[#171A35]">
                        No suspicious activity reports filed.
                      </div>
                    ) : (
                      workspace.suspiciousReports.map((s) => (
                        <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6E4F0] bg-white p-4 text-xs dark:border-[#2D3260] dark:bg-[#171A35]">
                          <div>
                            <div className="font-semibold">{s.reason} · <span className="font-mono">{s.relatedRef}</span></div>
                            <div className="text-[#5C5E78] dark:text-[#A6A9C7]">{s.details}</div>
                          </div>
                          <div className="flex gap-1.5">
                            {['Under Review', 'Resolved', 'Dismissed'].map((st) => (
                              <button key={st} type="button" onClick={() => handleUpdateSuspicious(s.id, st)} className={`rounded border px-2.5 py-1 ${s.status === st ? 'bg-[#24265B] text-white' : 'border-[#E6E4F0] dark:border-[#2D3260]'}`}>
                                {st}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 9. CHANGE PASSWORD */}
          {tab === 'change-password' && (
            <form
              onSubmit={handleChangePassword}
              className="max-w-md rounded-xl border border-[#E6E4F0] bg-white p-6 space-y-4 text-xs dark:border-[#2D3260] dark:bg-[#171A35]"
            >
              <h2 className="text-sm font-semibold">Change Administrator Password</h2>
              {usesEnvSecret ? (
                <div className="rounded-lg border border-[#E8A34A]/50 bg-[#E8A34A]/10 p-3 text-xs">
                  The admin passcode is currently controlled by the <span className="font-mono">ADMIN_PASSCODE</span> environment secret. Update it in your secrets panel.
                </div>
              ) : (
                <>
                  <div>
                    <label className="mb-1 block font-medium">Current Password</label>
                    <input type="password" required value={curPassword} onChange={(e) => setCurPassword(e.target.value)} className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 dark:border-[#2D3260] dark:bg-[#0F1124]" />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium">New Password (10+ characters)</label>
                    <input type="password" required minLength={10} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 dark:border-[#2D3260] dark:bg-[#0F1124]" />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium">Confirm New Password</label>
                    <input type="password" required minLength={10} value={confPassword} onChange={(e) => setConfPassword(e.target.value)} className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 dark:border-[#2D3260] dark:bg-[#0F1124]" />
                  </div>
                  <p className="text-[11px] text-[#74758C]">
                    Changing your password invalidates all other active admin sessions automatically.
                  </p>
                  <button type="submit" disabled={pwSaving} className="rounded-lg bg-[#F08075] px-4 py-2 font-semibold text-white disabled:opacity-50">
                    {pwSaving ? 'Updating…' : 'Update Password'}
                  </button>
                </>
              )}
            </form>
          )}
        </main>
      </div>

      {/* Private Document Preview Modal */}
      {previewUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#171A35]/70 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-[#E6E4F0] bg-white p-5 dark:border-[#2D3260] dark:bg-[#171A35]">
            <div className="flex items-center justify-between gap-2 pb-3">
              <span className="text-sm font-semibold">{previewLabel} (Restricted Admin View)</span>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(previewUrl);
                  setPreviewUrl(null);
                }}
                className="rounded-lg p-1 hover:bg-[#F4F3FA] dark:hover:bg-[#0F1124]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="relative overflow-hidden rounded-lg border border-[#E6E4F0] bg-[#0F1124] dark:border-[#2D3260]">
              <img src={previewUrl} alt={previewLabel} className="max-h-[60vh] w-full object-contain" />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="-rotate-12 select-none text-lg font-bold tracking-widest text-white/30">
                  FINDBACK SL · AUTHORIZED REVIEW ONLY
                </span>
              </div>
            </div>
            <p className="mt-2 text-[11px] text-[#74758C]">
              Restricted access logged to Audit Logs. Note: normal web browsers cannot completely prevent screenshots.
            </p>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#171A35]/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]">
            <h3 className="text-base font-semibold text-[#171A35] dark:text-white">{confirmDialog.title}</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#5C5E78] dark:text-[#A6A9C7]">
              {confirmDialog.message}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="rounded-lg border border-[#E6E4F0] px-4 py-2 text-xs font-medium dark:border-[#2D3260]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDialog.onConfirm}
                className={`rounded-lg px-4 py-2 text-xs font-semibold text-white ${
                  confirmDialog.danger ? 'bg-[#D9535D]' : 'bg-[#2E936A]'
                }`}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
