import { useState, useEffect, type FormEvent } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  FilePlus2,
  FileText,
  KeyRound,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import type { TranslationDict } from '../../i18n/en';
import {
  TRANSLATION_LANGUAGES,
  formatDateTime,
  formatShortDate,
  type AuthUser,
  type ClaimItem,
  type DraftItem,
  type FoundReportItem,
  type LostReportItem,
  type NotificationItem,
  type TrackingResponse,
  type WebsiteLang,
} from '../../types';
import type { DashboardRoute } from '../../components/DashboardLayout';

// ============================================================
// OVERVIEW PAGE
// ============================================================

export function OverviewPage({
  dict,
  lost,
  found,
  drafts,
  matchesCount,
  unreadCount,
  onNavigate,
  onResumeDraft,
  onDeleteDraft,
}: {
  dict: TranslationDict;
  lost: LostReportItem[];
  found: FoundReportItem[];
  drafts: DraftItem[];
  matchesCount: number;
  unreadCount: number;
  onNavigate: (r: DashboardRoute) => void;
  onResumeDraft: (d: DraftItem) => void;
  onDeleteDraft: (id: string) => void;
}) {
  const urgentActive = lost.filter((r) => r.stage2UrgencyActive && r.status !== 'Closed' && r.status !== 'Recovery Completed');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#171A35] dark:text-white">{dict.dash.overviewTitle}</h1>
          <p className="mt-1 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">{dict.dash.overviewSubtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate('report-lost')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F08075] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E56B60]"
          >
            <FilePlus2 className="h-4 w-4" />
            {dict.dash.reportLost}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('report-found')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#24265B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#41468B]"
          >
            <FileText className="h-4 w-4" />
            {dict.dash.reportFound}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: dict.dash.activeLost, value: lost.length, route: 'reports' as DashboardRoute },
          { label: dict.dash.activeFound, value: found.length, route: 'reports' as DashboardRoute },
          { label: dict.dash.openMatches, value: matchesCount, route: 'matches' as DashboardRoute },
          { label: dict.dash.unreadAlerts, value: unreadCount, route: 'notifications' as DashboardRoute },
        ].map((k) => (
          <button
            key={k.label}
            type="button"
            onClick={() => onNavigate(k.route)}
            className="rounded-xl border border-[#E6E4F0] bg-white p-5 text-left transition-colors hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#171A35]"
          >
            <div className="font-mono text-2xl font-bold text-[#24265B] tabular-nums dark:text-white">
              {k.value}
            </div>
            <div className="mt-1 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">{k.label}</div>
          </button>
        ))}
      </div>

      {urgentActive.length > 0 && (
        <div className="rounded-xl border border-[#E8A34A]/50 bg-[#E8A34A]/10 p-5">
          <div className="text-sm font-semibold text-[#171A35] dark:text-white">
            Stage 2 Urgent Priority Coordination Active ({urgentActive.length})
          </div>
          <p className="mt-1 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
            A potential match exists for your urgent report ({urgentActive.map((u) => u.referenceNumber).join(', ')}). Identity verification is still required.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('matches')}
            className="mt-3 rounded-lg bg-[#24265B] px-3.5 py-1.5 text-xs font-semibold text-white"
          >
            Open Potential Matches
          </button>
        </div>
      )}

      {/* Incomplete Drafts */}
      <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]">
        <h2 className="text-base font-semibold text-[#171A35] dark:text-white">{dict.dash.savedDrafts}</h2>
        {drafts.length === 0 ? (
          <p className="mt-3 text-sm text-[#74758C] dark:text-[#A6A9C7]">{dict.dash.noDrafts}</p>
        ) : (
          <div className="mt-4 divide-y divide-[#E6E4F0] dark:divide-[#2D3260]">
            {drafts.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="text-sm font-semibold text-[#171A35] dark:text-white">
                    {d.type === 'lost' ? 'Lost NIC Draft' : 'Found NIC Draft'}
                    {d.data.fullName ? ` · ${d.data.fullName}` : d.data.district ? ` · ${d.data.district}` : ''}
                  </div>
                  <div className="text-xs text-[#74758C] dark:text-[#A6A9C7]">
                    Last updated {formatDateTime(d.updatedAt)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onResumeDraft(d)}
                    className="rounded-lg bg-[#24265B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#41468B]"
                  >
                    {dict.dash.continueDraft}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteDraft(d.id)}
                    className="rounded-lg border border-[#E6E4F0] p-1.5 text-[#D9535D] hover:bg-[#D9535D]/10 dark:border-[#2D3260]"
                    aria-label={dict.dash.deleteDraft}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================
// MY REPORTS PAGE (Renew, Independent Recovery, Close, Retry OCR)
// ============================================================

export function MyReportsPage({
  token,
  lost,
  found,
  onReload,
  onTrackRef,
}: {
  token: string;
  lost: LostReportItem[];
  found: FoundReportItem[];
  onReload: () => void;
  onTrackRef: (ref: string) => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [closeModalId, setCloseModalId] = useState<string | null>(null);
  const [closeReason, setCloseReason] = useState('NIC recovered independently');
  const [linkRef, setLinkRef] = useState('');
  const [linkToken, setLinkToken] = useState('');
  const [linking, setLinking] = useState(false);

  const handleLinkGuest = async (e: FormEvent) => {
    e.preventDefault();
    setLinking(true);
    setMsg('');
    setErr('');
    try {
      const resp = await fetch('/api/reports/found/link-guest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          referenceNumber: linkRef.trim(),
          trackingToken: linkToken.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErr(data.error || 'Could not link guest Found report.');
        return;
      }
      setMsg(
        `Guest Found report ${data.referenceNumber} verified and linked to your account. The previous guest tracking link has been retired.`,
      );
      setLinkRef('');
      setLinkToken('');
      onReload();
    } catch {
      setErr('Network error while linking guest report.');
    } finally {
      setLinking(false);
    }
  };

  const handleRenew = async (id: string) => {
    setBusyId(id);
    setMsg('');
    setErr('');
    try {
      const resp = await fetch(`/api/reports/${id}/renew`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await resp.json();
      if (!resp.ok) setErr(data.error || 'Could not renew report.');
      else {
        setMsg(`Renewed ${data.report.referenceNumber} until ${formatShortDate(data.report.expiresAt)}.`);
        onReload();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleClose = async (id: string, reason: string) => {
    setBusyId(id);
    setMsg('');
    setErr('');
    try {
      const resp = await fetch(`/api/reports/${id}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason }),
      });
      const data = await resp.json();
      if (!resp.ok) setErr(data.error || 'Could not close report.');
      else {
        setMsg(`Report ${data.report.referenceNumber} closed (${reason}). Pending handovers cancelled and audit trail preserved.`);
        setCloseModalId(null);
        onReload();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleRetryOcr = async (id: string) => {
    setBusyId(id);
    setMsg('');
    setErr('');
    try {
      const resp = await fetch(`/api/ocr/retry/${id}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await resp.json();
      if (!resp.ok) setErr(data.error || 'OCR retry unavailable for this record.');
      else {
        setMsg(`OCR retry finished with status: ${data.ocrStatus}.`);
        onReload();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#171A35] dark:text-white">My Reports</h1>
        <p className="mt-1 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">
          Renew expiring reports, close reports if you recovered your NIC independently, or inspect live tracking.
        </p>
      </div>

      {msg && (
        <div className="rounded-lg border border-[#2E936A]/40 bg-[#2E936A]/10 px-4 py-3 text-sm text-[#171A35] dark:text-white">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-[#D9535D]/40 bg-[#D9535D]/10 px-4 py-3 text-sm text-[#171A35] dark:text-white">
          {err}
        </div>
      )}

      {/* Lost Reports */}
      <div className="rounded-xl border border-[#E6E4F0] bg-white overflow-hidden dark:border-[#2D3260] dark:bg-[#171A35]">
        <div className="border-b border-[#E6E4F0] px-6 py-4 font-semibold text-sm text-[#171A35] dark:border-[#2D3260] dark:text-white">
          Lost NIC Reports ({lost.length})
        </div>
        {lost.length === 0 ? (
          <p className="p-6 text-sm text-[#74758C] dark:text-[#A6A9C7]">No Lost NIC reports submitted yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E6E4F0] bg-[#F4F3FA] text-[#5C5E78] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#A6A9C7]">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">District</th>
                  <th className="px-4 py-3">NIC (Masked)</th>
                  <th className="px-4 py-3">Urgency</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Expires</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E4F0] dark:divide-[#2D3260]">
                {lost.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono font-semibold text-[#24265B] dark:text-white whitespace-nowrap">
                      {r.referenceNumber}
                    </td>
                    <td className="px-4 py-3">{r.district}</td>
                    <td className="px-4 py-3 font-mono">{r.nicNumberMasked}</td>
                    <td className="px-4 py-3">
                      {r.urgency === 'urgent'
                        ? r.stage2UrgencyActive
                          ? 'Urgent (Stage 2)'
                          : 'Urgent (Stage 1)'
                        : 'Normal'}
                    </td>
                    <td className="px-4 py-3">{r.status}</td>
                    <td className="px-4 py-3 font-mono tabular-nums">{formatShortDate(r.expiresAt)}</td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onTrackRef(r.referenceNumber)}
                        className="font-semibold text-[#41468B] hover:text-[#F08075] dark:text-[#C5C8E6]"
                      >
                        Track
                      </button>
                      {r.status !== 'Closed' && r.status !== 'Recovery Completed' && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => handleRenew(r.id)}
                            className="font-semibold text-[#2E936A] hover:underline"
                          >
                            Renew
                          </button>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => handleClose(r.id, 'NIC recovered independently')}
                            className="font-semibold text-[#E8A34A] hover:underline"
                          >
                            I recovered my NIC
                          </button>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => setCloseModalId(r.id)}
                            className="font-semibold text-[#D9535D] hover:underline"
                          >
                            Close
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Found Reports */}
      <div className="rounded-xl border border-[#E6E4F0] bg-white overflow-hidden dark:border-[#2D3260] dark:bg-[#171A35]">
        <div className="border-b border-[#E6E4F0] px-6 py-4 font-semibold text-sm text-[#171A35] dark:border-[#2D3260] dark:text-white">
          Found NIC Reports ({found.length})
        </div>
        {found.length === 0 ? (
          <p className="p-6 text-sm text-[#74758C] dark:text-[#A6A9C7]">No Found NIC reports submitted yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E6E4F0] bg-[#F4F3FA] text-[#5C5E78] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#A6A9C7]">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">District</th>
                  <th className="px-4 py-3">OCR Status</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Expires</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E4F0] dark:divide-[#2D3260]">
                {found.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono font-semibold text-[#24265B] dark:text-white whitespace-nowrap">
                      {r.referenceNumber}
                    </td>
                    <td className="px-4 py-3">{r.district}</td>
                    <td className="px-4 py-3">{r.ocrStatus}</td>
                    <td className="px-4 py-3">{r.status}</td>
                    <td className="px-4 py-3 font-mono tabular-nums">{formatShortDate(r.expiresAt)}</td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onTrackRef(r.referenceNumber)}
                        className="font-semibold text-[#41468B] hover:text-[#F08075] dark:text-[#C5C8E6]"
                      >
                        Track
                      </button>
                      {(r.ocrStatus === 'OCR Failed' || r.ocrStatus === 'Manual Review Required') && (
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => handleRetryOcr(r.id)}
                          className="inline-flex items-center gap-1 font-semibold text-[#24265B] dark:text-[#F08075]"
                        >
                          <RefreshCw className="h-3 w-3" /> Retry OCR
                        </button>
                      )}
                      {r.status !== 'Closed' && r.status !== 'Recovery Completed' && (
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => handleRenew(r.id)}
                          className="font-semibold text-[#2E936A] hover:underline"
                        >
                          Renew
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Link Guest Found Report */}
      <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]">
        <div className="flex items-start gap-3">
          <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-[#F08075]" />
          <div className="flex-1">
            <h2 className="text-sm font-semibold text-[#171A35] dark:text-white">
              Link a Guest Found Report
            </h2>
            <p className="mt-1 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
              Submitted a Found NIC report earlier without logging in? Enter both your Reference Number and your private Tracking Token to transfer it securely to this account. If you provided an email address on the guest report, it must match your account email.
            </p>
            <form onSubmit={handleLinkGuest} className="mt-4 grid gap-3 sm:grid-cols-12">
              <input
                type="text"
                required
                value={linkRef}
                onChange={(e) => setLinkRef(e.target.value)}
                placeholder="Reference (e.g. FBSL-F-2026-...)"
                className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 font-mono text-xs text-[#171A35] sm:col-span-4 dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
              />
              <input
                type="text"
                required
                value={linkToken}
                onChange={(e) => setLinkToken(e.target.value)}
                placeholder="Private Tracking Token"
                className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 font-mono text-xs text-[#171A35] sm:col-span-5 dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
              />
              <button
                type="submit"
                disabled={linking}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#24265B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#41468B] disabled:opacity-50 sm:col-span-3 dark:bg-[#F08075] dark:hover:bg-[#E56B60]"
              >
                {linking && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {linking ? 'Verifying…' : 'Verify & Link'}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Close with reason modal */}
      {closeModalId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#171A35]/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]">
            <h3 className="text-base font-semibold text-[#171A35] dark:text-white">Close Report</h3>
            <p className="mt-1 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
              Audit history is preserved. Any pending matches or handovers will be cancelled.
            </p>
            <select
              value={closeReason}
              onChange={(e) => setCloseReason(e.target.value)}
              className="mt-4 w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            >
              <option>NIC recovered independently</option>
              <option>Duplicate report</option>
              <option>Incorrect report</option>
              <option>User-requested closure</option>
            </select>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCloseModalId(null)}
                className="rounded-lg border border-[#E6E4F0] px-4 py-2 text-xs font-medium dark:border-[#2D3260]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleClose(closeModalId, closeReason)}
                className="rounded-lg bg-[#D9535D] px-4 py-2 text-xs font-semibold text-white"
              >
                Confirm Closure
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// CLAIMS PAGE
// ============================================================

export function ClaimsPage({ token }: { token: string }) {
  const [claims, setClaims] = useState<ClaimItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/claims', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((d) => setClaims(d.claims || []))
      .finally(() => setLoading(false));
  }, [token]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#171A35] dark:text-white">My Recovery Claims</h1>
        <p className="mt-1 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">
          All verification outcomes in this academic prototype are simulated using fictional data.
        </p>
      </div>

      {loading ? (
        <Loader2 className="h-5 w-5 animate-spin text-[#41468B]" />
      ) : claims.length === 0 ? (
        <div className="rounded-xl border border-[#E6E4F0] bg-white p-10 text-center text-sm text-[#74758C] dark:border-[#2D3260] dark:bg-[#171A35] dark:text-[#A6A9C7]">
          No claims submitted yet. Open Potential Matches to submit a recovery claim against a matched report.
        </div>
      ) : (
        <div className="space-y-4">
          {claims.map((c) => (
            <div key={c.id} className="rounded-xl border border-[#E6E4F0] bg-white p-5 dark:border-[#2D3260] dark:bg-[#171A35]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono text-sm font-semibold text-[#24265B] dark:text-white">
                  {c.referenceNumber}
                </div>
                <span className="text-xs font-semibold text-[#41468B] dark:text-[#F08075]">{c.status}</span>
              </div>
              <p className="mt-1 text-xs text-[#74758C] dark:text-[#A6A9C7]">
                Lost Ref: <span className="font-mono">{c.lostRef}</span> · Match Ref: <span className="font-mono">{c.matchRef}</span>
              </p>
              <p className="mt-2 text-sm text-[#171A35] dark:text-white">{c.publicInstruction || c.statusNote}</p>
              {c.decisionAt && (
                <p className="mt-1 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                  Decision recorded: {formatDateTime(c.decisionAt)}
                </p>
              )}
              {c.claimHistory && c.claimHistory.length > 0 && (
                <ol className="mt-3 space-y-1.5 border-t border-[#E6E4F0] pt-3 text-xs dark:border-[#2D3260]">
                  {c.claimHistory.map((h, idx) => (
                    <li key={`${c.id}-h-${idx}`} className="flex flex-wrap justify-between gap-2 text-[#5C5E78] dark:text-[#A6A9C7]">
                      <span><strong>{h.status}:</strong> {h.message}</span>
                      <span className="font-mono text-[11px]">{formatDateTime(h.createdAt)}</span>
                    </li>
                  ))}
                </ol>
              )}
              <p className="mt-2 text-xs text-[#74758C] dark:text-[#A6A9C7]">{c.simulatedVerificationLabel}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================
// NOTIFICATIONS PAGE
// ============================================================

export function NotificationsPage({
  token,
  notifications,
  smtpConfigured,
  onRefresh,
  onNavigate,
}: {
  token: string;
  notifications: NotificationItem[];
  smtpConfigured: boolean;
  onRefresh: () => void;
  onNavigate: (r: DashboardRoute) => void;
}) {
  const [catFilter, setCatFilter] = useState('all');

  const markRead = async (id: string) => {
    await fetch(`/api/notifications/${id}/read`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    onRefresh();
  };

  const markAllRead = async () => {
    await fetch('/api/notifications/read-all', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    onRefresh();
  };

  const filtered =
    catFilter === 'all' ? notifications : notifications.filter((n) => n.category === catFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#171A35] dark:text-white">Notification Centre</h1>
          <p className="mt-1 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
            In-app polling updates automatically every 12 seconds.
            {' '}
            Email status: <strong>{smtpConfigured ? 'SMTP Configured' : 'Not Configured (in-app active)'}</strong>.
          </p>
        </div>
        <button
          type="button"
          onClick={markAllRead}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E4F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#171A35] dark:text-white"
        >
          <Check className="h-3.5 w-3.5" />
          Mark all as read
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {['all', 'urgent', 'match', 'claim', 'handover', 'report'].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCatFilter(cat)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize ${
              catFilter === cat
                ? 'bg-[#24265B] text-white dark:bg-[#F08075]'
                : 'bg-white text-[#5C5E78] border border-[#E6E4F0] dark:bg-[#171A35] dark:border-[#2D3260] dark:text-[#A6A9C7]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="divide-y divide-[#E6E4F0] rounded-xl border border-[#E6E4F0] bg-white dark:divide-[#2D3260] dark:border-[#2D3260] dark:bg-[#171A35]">
        {filtered.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#74758C] dark:text-[#A6A9C7]">No notifications in this category.</p>
        ) : (
          filtered.map((n) => (
            <div key={n.id} className={`flex flex-wrap items-start justify-between gap-3 p-5 ${!n.read ? 'bg-[#F4F3FA]/60 dark:bg-[#21254A]/40' : ''}`}>
              <div className="flex items-start gap-3 flex-1 min-w-[200px]">
                <Bell className={`mt-0.5 h-4 w-4 shrink-0 ${n.category === 'urgent' ? 'text-[#D9535D]' : 'text-[#41468B] dark:text-[#F08075]'}`} />
                <div>
                  <div className="text-sm font-semibold text-[#171A35] dark:text-white">
                    {n.title} {!n.read && <span className="ml-1.5 text-xs font-semibold text-[#F08075]">· Unread</span>}
                  </div>
                  <p className="mt-1 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">{n.message}</p>
                  <div className="mt-1.5 font-mono text-[11px] text-[#74758C] dark:text-[#A6A9C7]">
                    {formatDateTime(n.createdAt)} {n.relatedRef ? `· ${n.relatedRef}` : ''}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {n.relatedRoute && (
                  <button
                    type="button"
                    onClick={() => onNavigate(n.relatedRoute as DashboardRoute)}
                    className="text-xs font-semibold text-[#41468B] hover:text-[#F08075] dark:text-[#C5C8E6]"
                  >
                    Open
                  </button>
                )}
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="rounded-lg border border-[#E6E4F0] px-2.5 py-1 text-xs font-medium dark:border-[#2D3260]"
                  >
                    Mark read
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ============================================================
// LIVE REPORT TRACKING
// ============================================================

export function TrackReportPage({
  token,
  initialRef,
  ownRefs,
}: {
  token: string;
  initialRef: string;
  ownRefs: string[];
}) {
  const [refInput, setRefInput] = useState(initialRef);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<TrackingResponse | null>(null);

  const runLookup = async (ref: string) => {
    const clean = ref.trim();
    if (!clean) return;
    setLoading(true);
    setError('');
    setData(null);
    try {
      const resp = await fetch(`/api/tracking/${encodeURIComponent(clean)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await resp.json();
      if (!resp.ok) {
        setError(json.error || 'Could not load tracking timeline.');
        return;
      }
      setData(json);
    } catch {
      setError('Network error while fetching timeline.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialRef) {
      setRefInput(initialRef);
      runLookup(initialRef);
    }
  }, [initialRef]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    runLookup(refInput);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#171A35] dark:text-white">Track My Report</h1>
        <p className="mt-1 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">
          Access is strictly limited to your own reports. You cannot view another user’s report by changing a reference number.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-wrap gap-2 rounded-xl border border-[#E6E4F0] bg-white p-5 dark:border-[#2D3260] dark:bg-[#171A35]">
        <input
          type="text"
          value={refInput}
          onChange={(e) => setRefInput(e.target.value)}
          placeholder="Enter your report reference (e.g. FBSL-L-2026-1001A)"
          className="flex-1 min-w-[200px] rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3.5 py-2 font-mono text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg bg-[#F08075] px-5 py-2 text-sm font-semibold text-white hover:bg-[#E56B60]"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          Track
        </button>
      </form>

      {ownRefs.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
          <span>Your references:</span>
          {ownRefs.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setRefInput(r);
                runLookup(r);
              }}
              className="rounded border border-[#E6E4F0] bg-white px-2.5 py-1 font-mono text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#171A35] dark:text-white"
            >
              {r}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-[#D9535D]/40 bg-[#D9535D]/10 px-4 py-3 text-sm text-[#171A35] dark:text-white">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9535D]" />
          <span>{error}</span>
        </div>
      )}

      {data && (
        <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E4F0] pb-4 dark:border-[#2D3260]">
            <div>
              <div className="font-mono text-base font-bold text-[#24265B] dark:text-white">
                {data.report.referenceNumber}
              </div>
              <div className="text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                {data.reportType === 'lost' ? 'Lost NIC Report' : 'Found NIC Report'} · {data.report.district} · Submitted {formatShortDate(data.report.createdAt)}
              </div>
            </div>
            <div className="text-sm font-semibold text-[#2E936A]">{data.report.status}</div>
          </div>

          <ol className="mt-6 space-y-5">
            {data.events.map((ev, idx) => (
              <li key={ev.id} className="flex gap-4">
                <div className="flex flex-col items-center">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#24265B] font-mono text-[11px] font-bold text-white dark:bg-[#F08075]">
                    {idx + 1}
                  </span>
                  {idx < data.events.length - 1 && (
                    <span className="w-px flex-1 bg-[#E6E4F0] dark:bg-[#2D3260]" />
                  )}
                </div>
                <div className="pb-2">
                  <div className="text-sm font-semibold text-[#171A35] dark:text-white">{ev.title}</div>
                  <p className="mt-0.5 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">{ev.detail}</p>
                  <div className="mt-1 font-mono text-[11px] text-[#74758C] dark:text-[#A6A9C7]">
                    {formatDateTime(ev.createdAt)}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

// ============================================================
// PROFILE & SETTINGS PAGE
// ============================================================

export function ProfileSettingsPage({
  token,
  user,
  mode,
  onUserUpdated,
}: {
  token: string;
  user: AuthUser;
  mode: 'profile' | 'settings';
  onUserUpdated: (u: AuthUser) => void;
}) {
  const [fullName, setFullName] = useState(user.fullName);
  const [prefs, setPrefs] = useState(user.preferences);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const resp = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ fullName, preferences: prefs }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Could not update profile.');
        return;
      }
      onUserUpdated(data.user);
      setNotice('Preferences saved and applied.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setNotice('');
    setError('');
    const resp = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await resp.json();
    if (!resp.ok) setError(data.error || 'Could not change password.');
    else {
      setNotice('Password changed successfully.');
      setCurrentPassword('');
      setNewPassword('');
    }
  };

  const handleClosureRequest = async () => {
    const resp = await fetch('/api/auth/request-closure', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (resp.ok) {
      const data = await resp.json();
      onUserUpdated(data.user);
      setNotice('Account closure request recorded.');
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#171A35] dark:text-white">
          {mode === 'profile' ? 'User Profile' : 'Accessibility & Notification Settings'}
        </h1>
        <p className="mt-1 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">
          Your language, accessibility, and theme preferences apply across the entire platform.
        </p>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-[#2E936A]/40 bg-[#2E936A]/10 px-4 py-3 text-sm text-[#171A35] dark:text-white">
          <CheckCircle2 className="h-4 w-4 text-[#2E936A]" />
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-[#D9535D]/40 bg-[#D9535D]/10 px-4 py-3 text-sm text-[#171A35] dark:text-white">
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-5 rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">Email Address</label>
            <input
              type="email"
              disabled
              value={user.email}
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#ECEAF6] px-3 py-2 text-sm text-[#5C5E78] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#A6A9C7]"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              Preferred Website Language
            </label>
            <select
              value={prefs.websiteLang}
              onChange={(e) => setPrefs({ ...prefs, websiteLang: e.target.value as WebsiteLang })}
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            >
              <option value="en">English</option>
              <option value="ta">தமிழ் (Tamil)</option>
              <option value="si">සිංහල (Sinhala)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              Preferred Communication Language
            </label>
            <select
              value={prefs.communicationLang}
              onChange={(e) => setPrefs({ ...prefs, communicationLang: e.target.value })}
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

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">Theme</label>
            <select
              value={prefs.theme}
              onChange={(e) => setPrefs({ ...prefs, theme: e.target.value as 'light' | 'dark' })}
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            >
              <option value="light">Light Theme</option>
              <option value="dark">Dark Theme</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">Text Size</label>
            <select
              value={prefs.textSize}
              onChange={(e) =>
                setPrefs({ ...prefs, textSize: e.target.value as 'normal' | 'large' | 'xlarge' })
              }
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            >
              <option value="normal">Normal</option>
              <option value="large">Larger Text</option>
              <option value="xlarge">Extra Large Text</option>
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 text-xs text-[#171A35] dark:text-white">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={prefs.highContrast}
              onChange={(e) => setPrefs({ ...prefs, highContrast: e.target.checked })}
            />
            High-contrast mode
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={prefs.simpleLanguageMode}
              onChange={(e) => setPrefs({ ...prefs, simpleLanguageMode: e.target.checked })}
            />
            Simple language mode
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={prefs.inAppNotifications}
              onChange={(e) => setPrefs({ ...prefs, inAppNotifications: e.target.checked })}
            />
            In-app notifications
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={prefs.emailNotifications}
              onChange={(e) => setPrefs({ ...prefs, emailNotifications: e.target.checked })}
            />
            Email notifications (when SMTP configured)
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-[#F08075] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E56B60] disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save Preferences'}
        </button>
      </form>

      {/* Security / Password Change */}
      <form onSubmit={handlePasswordChange} className="space-y-4 rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]">
        <h2 className="text-base font-semibold text-[#171A35] dark:text-white">Change Password</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <input
            type="password"
            required
            placeholder="Current password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="New password (min. 8 chars)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
          />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-[#24265B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#41468B]"
        >
          Update Password
        </button>
      </form>

      <div className="rounded-xl border border-[#D9535D]/30 bg-white p-6 dark:bg-[#171A35]">
        <h2 className="text-sm font-semibold text-[#171A35] dark:text-white">Account Closure Request</h2>
        <p className="mt-1 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
          {user.closureRequested
            ? 'Your account closure request has been recorded for prototype review.'
            : 'Request account closure while preserving anonymized audit records.'}
        </p>
        {!user.closureRequested && (
          <button
            type="button"
            onClick={handleClosureRequest}
            className="mt-3 rounded-lg border border-[#D9535D]/50 px-4 py-1.5 text-xs font-semibold text-[#D9535D] hover:bg-[#D9535D]/10"
          >
            Request Account Closure
          </button>
        )}
      </div>
    </div>
  );
}
