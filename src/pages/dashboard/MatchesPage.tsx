import { useState, useEffect, type FormEvent } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Loader2,
  MapPin,
  MessageSquare,
  Navigation,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  SRI_LANKA_DISTRICTS,
  formatDateTime,
  type ControlledMessageItem,
  type EnrichedMatch,
  type HandoverLocation,
} from '../../types';

interface MatchesPageProps {
  token: string;
  onRefreshCounts: () => void;
}

export function MatchesPage({ token, onRefreshCounts }: MatchesPageProps) {
  const [matches, setMatches] = useState<EnrichedMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Messages
  const [messages, setMessages] = useState<ControlledMessageItem[]>([]);
  const [msgText, setMsgText] = useState('');
  const [msgTemplate, setMsgTemplate] = useState('handover_note');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editedTranslation, setEditedTranslation] = useState('');

  // Claim form
  const [claimSupporting, setClaimSupporting] = useState('');
  const [claimEvidence, setClaimEvidence] = useState('');
  const [claimConfirmed, setClaimConfirmed] = useState(false);
  const [submittingClaim, setSubmittingClaim] = useState(false);

  // Finder response & Handover scheduling
  const [finderOption, setFinderOption] = useState<EnrichedMatch['finderResponse']>('can_handover_personally');
  const [finderNote, setFinderNote] = useState('');
  const [savingFinderResp, setSavingFinderResp] = useState(false);

  // Nearby Authorized Handover Locations
  const [locations, setLocations] = useState<HandoverLocation[]>([]);
  const [locDistrict, setLocDistrict] = useState('');
  const [locQuery, setLocQuery] = useState('');
  const [locNotice, setLocNotice] = useState('');
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [prefDate, setPrefDate] = useState('');
  const [prefTime, setPrefTime] = useState('17:30');
  const [altDateTime, setAltDateTime] = useState('');
  const [handoverMethod, setHandoverMethod] = useState<'personal' | 'authorized_alternative'>('personal');
  const [handoverNotes, setHandoverNotes] = useState('');
  const [savingHandover, setSavingHandover] = useState(false);

  const loadMatches = async () => {
    setLoading(true);
    try {
      const resp = await fetch('/api/matches', { headers: { Authorization: `Bearer ${token}` } });
      const data = await resp.json();
      if (resp.ok) {
        setMatches(data.matches || []);
        if (!selectedId && data.matches?.length > 0) {
          setSelectedId(data.matches[0].id);
        }
      }
    } catch {
      setError('Unable to load potential matches.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMatches();
  }, [token]);

  const activeMatch = matches.find((m) => m.id === selectedId) || null;

  useEffect(() => {
    if (!activeMatch) return;
    if (activeMatch.finderResponse && activeMatch.finderResponse !== 'pending') {
      setFinderOption(activeMatch.finderResponse);
    }
    setFinderNote(activeMatch.finderResponseNote || '');
    const defaultDistrict = activeMatch.foundSummary?.district || activeMatch.lostSummary?.district || '';
    setLocDistrict(defaultDistrict);
    if (activeMatch.handover) {
      setSelectedLocationId(activeMatch.handover.locationId);
      setPrefDate(activeMatch.handover.preferredDate);
      setPrefTime(activeMatch.handover.preferredTime);
      setAltDateTime(activeMatch.handover.alternativeDateTime || '');
      setHandoverMethod(activeMatch.handover.method);
      setHandoverNotes(activeMatch.handover.notes || '');
    }

    fetch(`/api/matches/${activeMatch.id}/messages`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((d) => setMessages(d.messages || []))
      .catch(() => setMessages([]));
  }, [activeMatch?.id, token]);

  const fetchLocations = async (districtVal: string, qVal: string, coords?: { lat: number; lng: number }) => {
    const params = new URLSearchParams();
    if (districtVal) params.set('district', districtVal);
    if (qVal) params.set('q', qVal);
    if (coords) {
      params.set('lat', String(coords.lat));
      params.set('lng', String(coords.lng));
    }
    try {
      const resp = await fetch(`/api/locations?${params.toString()}`);
      const data = await resp.json();
      setLocations(data.locations || []);
      setLocNotice(data.notice || '');
    } catch {
      setError('Unable to load authorized handover locations.');
    }
  };

  useEffect(() => {
    if (activeMatch) {
      fetchLocations(locDistrict, locQuery);
    }
  }, [activeMatch?.id, locDistrict]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser. Please select a district manually.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        fetchLocations('', locQuery, { lat: pos.coords.latitude, lng: pos.coords.longitude });
        setToast('Sorted approved demo locations by distance from your current location (not shared with the Owner).');
      },
      () => {
        setError('Location permission denied. You can still search manually by district.');
      },
    );
  };

  const handleSubmitClaim = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeMatch) return;
    setError('');
    setSubmittingClaim(true);
    try {
      const resp = await fetch('/api/claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          matchId: activeMatch.id,
          supportingInfo: claimSupporting,
          additionalEvidence: claimEvidence,
          accuracyConfirmed: claimConfirmed,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Could not submit claim.');
        return;
      }
      setToast(`Claim ${data.claim.referenceNumber} submitted for review.`);
      setClaimSupporting('');
      setClaimEvidence('');
      setClaimConfirmed(false);
      await loadMatches();
      onRefreshCounts();
    } finally {
      setSubmittingClaim(false);
    }
  };

  const handleFinderResponse = async () => {
    if (!activeMatch) return;
    setError('');
    setSavingFinderResp(true);
    try {
      const resp = await fetch(`/api/matches/${activeMatch.id}/finder-response`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ option: finderOption, note: finderNote }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Could not save Finder response.');
        return;
      }
      setToast('Finder response saved and Owner notified.');
      await loadMatches();
      onRefreshCounts();
    } finally {
      setSavingFinderResp(false);
    }
  };

  const handleScheduleHandover = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeMatch) return;
    setError('');
    if (!selectedLocationId) {
      setError('Select a verified handover location from the approved list first.');
      return;
    }
    setSavingHandover(true);
    try {
      const resp = await fetch('/api/handovers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          matchId: activeMatch.id,
          locationId: selectedLocationId,
          preferredDate: prefDate,
          preferredTime: prefTime,
          alternativeDateTime: altDateTime,
          method: handoverMethod,
          notes: handoverNotes,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Could not schedule handover.');
        return;
      }
      setToast('Handover arrangement saved. Selecting a location does not mark recovery complete until receipt is confirmed.');
      await loadMatches();
      onRefreshCounts();
    } finally {
      setSavingHandover(false);
    }
  };

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeMatch || !msgText.trim()) return;
    setSendingMsg(true);
    setError('');
    try {
      const resp = await fetch(`/api/matches/${activeMatch.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ text: msgText, templateType: msgTemplate }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Failed to send message.');
        return;
      }
      setMessages((prev) => [...prev, data.message]);
      setMsgText('');
      if (data.redacted) {
        setToast('Sensitive phone/email/NIC text was automatically hidden for privacy.');
      }
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSaveEditedTranslation = async (msgId: string) => {
    if (!activeMatch || !editedTranslation.trim()) return;
    const resp = await fetch(`/api/matches/${activeMatch.id}/messages/${msgId}/translation`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ translatedText: editedTranslation }),
    });
    if (resp.ok) {
      const data = await resp.json();
      setMessages((prev) => prev.map((m) => (m.id === msgId ? data.message : m)));
      setEditingMsgId(null);
      setEditedTranslation('');
      setToast('Translation correction saved. Original message remains unchanged.');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading potential matches…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#171A35] dark:text-white">Potential Matches & Handover Coordination</h1>
        <p className="mt-1 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">
          Confidence tiers reflect actual field comparisons only. Identity verification is always required before release.
        </p>
      </div>

      {toast && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-[#2E936A]/40 bg-[#2E936A]/10 px-4 py-3 text-sm text-[#171A35] dark:text-white">
          <span className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2E936A]" />
            {toast}
          </span>
          <button type="button" onClick={() => setToast('')} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-[#D9535D]/40 bg-[#D9535D]/10 px-4 py-3 text-sm text-[#171A35] dark:text-white">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9535D]" />
          <span>{error}</span>
        </div>
      )}

      {matches.length === 0 ? (
        <div className="rounded-xl border border-[#E6E4F0] bg-white p-10 text-center dark:border-[#2D3260] dark:bg-[#171A35]">
          <p className="text-sm font-medium text-[#171A35] dark:text-white">No potential matches yet</p>
          <p className="mt-1 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
            When a Lost and Found report share matching attributes, the match will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Match List */}
          <div className="space-y-3 lg:col-span-4">
            {matches.map((m) => {
              const active = m.id === selectedId;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedId(m.id)}
                  className={`w-full rounded-xl border p-4 text-left transition-colors ${
                    active
                      ? 'border-[#F08075] bg-white shadow-sm dark:bg-[#171A35]'
                      : 'border-[#E6E4F0] bg-white hover:border-[#41468B] dark:border-[#2D3260] dark:bg-[#171A35]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#24265B] dark:text-white">
                      {m.referenceNumber}
                    </span>
                    <span
                      className={`font-semibold ${
                        m.confidence === 'High'
                          ? 'text-[#2E936A]'
                          : m.confidence === 'Medium'
                            ? 'text-[#E8A34A]'
                            : 'text-[#74758C]'
                      }`}
                    >
                      {m.confidence} Confidence
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                    Role: <span className="font-medium capitalize text-[#171A35] dark:text-white">{m.viewerRole}</span>
                    <span className="mx-1.5">·</span>
                    {m.status}
                  </div>
                  {m.stage2UrgentActive && (
                    <div className="mt-2 text-xs font-semibold text-[#D9535D]">
                      Stage 2 Urgent Priority Active
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right Detail Workspace */}
          {activeMatch && (
            <div className="space-y-6 lg:col-span-8">
              {/* Match Summary */}
              <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E4F0] pb-4 dark:border-[#2D3260]">
                  <div>
                    <div className="font-mono text-sm font-bold text-[#24265B] dark:text-white">
                      {activeMatch.referenceNumber}
                    </div>
                    <p className="mt-0.5 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                      {activeMatch.lostSummary?.referenceNumber} ↔ {activeMatch.foundSummary?.referenceNumber}
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <div className="font-semibold text-[#171A35] dark:text-white">
                      {activeMatch.confidence} Confidence · {activeMatch.status}
                    </div>
                    {activeMatch.stage2UrgentActive && (
                      <div className="mt-0.5 font-semibold text-[#D9535D]">
                        Urgent Priority Coordination (Stage 2)
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4">
                  <div className="text-xs font-semibold text-[#5C5E78] dark:text-[#A6A9C7]">
                    Matched Attributes (No invented percentages)
                  </div>
                  <p className="mt-1 text-sm text-[#171A35] dark:text-white">
                    {activeMatch.matchedFields.join(' · ')}
                  </p>
                  <p className="mt-1.5 text-xs text-[#74758C] dark:text-[#A6A9C7]">
                    {activeMatch.explanation}
                  </p>
                </div>

                {activeMatch.stage2UrgentActive && (
                  <div className="mt-4 rounded-lg border border-[#E8A34A]/50 bg-[#E8A34A]/10 p-3 text-xs text-[#171A35] dark:text-white">
                    <strong>Urgency Note:</strong> Urgent coordination asks for the earliest mutually convenient handover. It never bypasses identity verification, auto-approves claims, or forces immediate drop-off.
                    {activeMatch.lostSummary?.urgencyReason && (
                      <div className="mt-1">Reason: {activeMatch.lostSummary.urgencyReason}</div>
                    )}
                  </div>
                )}
              </div>

              {/* OWNER: Submit Claim */}
              {activeMatch.viewerRole === 'owner' && (
                <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-[#F08075]" />
                    <h2 className="text-base font-semibold text-[#171A35] dark:text-white">
                      Owner Recovery Claim
                    </h2>
                  </div>

                  {activeMatch.claim ? (
                    <div className="mt-4 rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] p-4 text-sm dark:border-[#2D3260] dark:bg-[#0F1124]">
                      <div className="font-mono text-xs font-semibold text-[#24265B] dark:text-white">
                        {activeMatch.claim.referenceNumber} · {activeMatch.claim.status}
                      </div>
                      <p className="mt-1 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                        {activeMatch.claim.statusNote}
                      </p>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmitClaim} className="mt-4 space-y-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                          Supporting Information *
                        </label>
                        <textarea
                          rows={2}
                          required
                          value={claimSupporting}
                          onChange={(e) => setClaimSupporting(e.target.value)}
                          placeholder="Confirm details about where/when you lost the card or distinguishing wallet sleeve details."
                          className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                          Additional Evidence (optional)
                        </label>
                        <input
                          type="text"
                          value={claimEvidence}
                          onChange={(e) => setClaimEvidence(e.target.value)}
                          placeholder="e.g. Police reference number if any (do not share banking details)"
                          className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                        />
                      </div>
                      <label className="flex items-start gap-2 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                        <input
                          type="checkbox"
                          checked={claimConfirmed}
                          onChange={(e) => setClaimConfirmed(e.target.checked)}
                          className="mt-0.5"
                        />
                        <span>I confirm that the information provided is accurate and understand identity verification is required.</span>
                      </label>
                      <button
                        type="submit"
                        disabled={submittingClaim}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#F08075] px-4 py-2 text-sm font-semibold text-white hover:bg-[#E56B60] disabled:opacity-50"
                      >
                        {submittingClaim && <Loader2 className="h-4 w-4 animate-spin" />}
                        Submit Recovery Claim
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* FINDER: Flexible 4-Option Response */}
              {activeMatch.viewerRole === 'finder' && (
                <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]">
                  <h2 className="text-base font-semibold text-[#171A35] dark:text-white">
                    Your Flexible Handover Response
                  </h2>
                  <p className="mt-1 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                    Choose the option that fits your schedule and responsibilities.
                  </p>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {[
                      { id: 'can_handover_personally', label: 'I can hand over personally' },
                      { id: 'cannot_handover_personally', label: 'I cannot hand over personally' },
                      { id: 'need_more_time', label: 'I need more time' },
                      { id: 'not_correct_match', label: 'This is not the correct match' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setFinderOption(opt.id as EnrichedMatch['finderResponse']);
                          setHandoverMethod(
                            opt.id === 'cannot_handover_personally' ? 'authorized_alternative' : 'personal',
                          );
                        }}
                        className={`rounded-lg border px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                          finderOption === opt.id
                            ? 'border-[#F08075] bg-[#F08075]/10 text-[#171A35] dark:text-white'
                            : 'border-[#E6E4F0] text-[#5C5E78] dark:border-[#2D3260] dark:text-[#A6A9C7]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    value={finderNote}
                    onChange={(e) => setFinderNote(e.target.value)}
                    placeholder="Optional scheduling note (do not include personal phone or address)."
                    className="mt-3 w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={savingFinderResp}
                    onClick={handleFinderResponse}
                    className="mt-3 inline-flex items-center gap-2 rounded-lg bg-[#24265B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#41468B] dark:bg-[#F08075]"
                  >
                    {savingFinderResp && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Save Response & Notify Owner
                  </button>
                </div>
              )}

              {/* Nearby Authorized Handover Locations & Scheduling */}
              <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-5 w-5 text-[#F08075]" />
                    <h2 className="text-base font-semibold text-[#171A35] dark:text-white">
                      Nearby Authorized Handover Locations
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={handleUseCurrentLocation}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E4F0] px-3 py-1.5 text-xs font-medium text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:text-white"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    Use My Location
                  </button>
                </div>
                <p className="mt-1 text-xs text-[#74758C] dark:text-[#A6A9C7]">{locNotice}</p>

                <div className="mt-4 flex flex-wrap gap-2">
                  <select
                    value={locDistrict}
                    onChange={(e) => setLocDistrict(e.target.value)}
                    className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                  >
                    <option value="">All Districts</option>
                    {SRI_LANKA_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={locQuery}
                    onChange={(e) => setLocQuery(e.target.value)}
                    placeholder="Filter location name or type…"
                    className="flex-1 min-w-[160px] rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => fetchLocations(locDistrict, locQuery)}
                    className="rounded-lg bg-[#24265B] px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    Search
                  </button>
                </div>

                <div className="mt-4 space-y-2 max-h-60 overflow-y-auto pr-1">
                  {locations.map((loc) => (
                    <label
                      key={loc.id}
                      className={`flex cursor-pointer items-start justify-between gap-3 rounded-lg border p-3 text-xs transition-colors ${
                        selectedLocationId === loc.id
                          ? 'border-[#F08075] bg-[#F08075]/10'
                          : 'border-[#E6E4F0] bg-[#F4F3FA] dark:border-[#2D3260] dark:bg-[#0F1124]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="handover-loc"
                          checked={selectedLocationId === loc.id}
                          onChange={() => setSelectedLocationId(loc.id)}
                          className="mt-0.5"
                        />
                        <div>
                          <div className="font-semibold text-[#171A35] dark:text-white">{loc.name}</div>
                          <div className="text-[#5C5E78] dark:text-[#A6A9C7]">
                            {loc.category} · {loc.district} · {loc.hours}
                          </div>
                          <div className="mt-0.5 text-[#74758C] dark:text-[#A6A9C7]">{loc.address}</div>
                          <div className="mt-0.5 text-[#5C5E78] dark:text-[#A6A9C7]">
                            Contact: {loc.contactDetails} · {loc.acceptanceInfo}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        {loc.distanceKm != null && (
                          <div className="font-mono font-semibold text-[#24265B] dark:text-white tabular-nums">
                            {loc.distanceKm} km
                          </div>
                        )}
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${loc.lat},${loc.lng}`)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#41468B] hover:text-[#F08075] dark:text-[#C5C8E6]"
                        >
                          Directions
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </label>
                  ))}
                  {locations.length === 0 && (
                    <p className="py-4 text-center text-xs text-[#74758C] dark:text-[#A6A9C7]">
                      No formally verified handover locations matched this district. Try clearing the district filter.
                    </p>
                  )}
                </div>

                <form onSubmit={handleScheduleHandover} className="mt-5 grid gap-3 border-t border-[#E6E4F0] pt-4 sm:grid-cols-3 dark:border-[#2D3260]">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                      Preferred Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={prefDate}
                      onChange={(e) => setPrefDate(e.target.value)}
                      className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                      Preferred Time *
                    </label>
                    <input
                      type="time"
                      required
                      value={prefTime}
                      onChange={(e) => setPrefTime(e.target.value)}
                      className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                      Alternative Date/Time
                    </label>
                    <input
                      type="text"
                      value={altDateTime}
                      onChange={(e) => setAltDateTime(e.target.value)}
                      placeholder="e.g. Next Sat 10:00 AM"
                      className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-xs text-[#74758C] dark:text-[#A6A9C7]">
                      {activeMatch.handover
                        ? `Current arrangement: ${activeMatch.handover.locationName} · ${activeMatch.handover.preferredDate} ${activeMatch.handover.preferredTime} (${activeMatch.handover.status})`
                        : 'Selecting a location does not confirm the NIC was handed over.'}
                    </span>
                    <button
                      type="submit"
                      disabled={savingHandover}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#F08075] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E56B60] disabled:opacity-50"
                    >
                      <CalendarClock className="h-3.5 w-3.5" />
                      {activeMatch.handover ? 'Reschedule Handover' : 'Save Handover Plan'}
                    </button>
                  </div>
                </form>
              </div>

              {/* Controlled Finder-Owner Messaging (with Translation) */}
              <div className="rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-5 w-5 text-[#41468B] dark:text-[#F08075]" />
                  <h2 className="text-base font-semibold text-[#171A35] dark:text-white">
                    Controlled Handover Coordination Messages
                  </h2>
                </div>
                <p className="mt-1 text-xs text-[#74758C] dark:text-[#A6A9C7]">
                  Not public chat. Phone numbers, emails, and NIC numbers are automatically redacted. Counterpart language: <strong>{activeMatch.counterpartLanguage}</strong>.
                </p>

                <div className="mt-4 space-y-3 max-h-72 overflow-y-auto pr-1">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] p-3.5 text-xs dark:border-[#2D3260] dark:bg-[#0F1124]"
                    >
                      <div className="flex items-center justify-between gap-2 text-[#74758C] dark:text-[#A6A9C7]">
                        <span className="font-semibold capitalize text-[#24265B] dark:text-white">
                          {msg.senderRole} · {msg.templateType.replace(/_/g, ' ')} · {msg.originalLang}
                        </span>
                        <span className="font-mono">{formatDateTime(msg.createdAt)}</span>
                      </div>
                      <p className="mt-1.5 text-sm text-[#171A35] dark:text-white">{msg.originalText}</p>
                      {msg.translatedText && (
                        <div className="mt-2 border-t border-[#E6E4F0] pt-2 dark:border-[#2D3260]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-[#41468B] dark:text-[#F08075]">
                              Translation ({msg.targetLang}){msg.translationCorrected ? ' · Edited' : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(msg.id);
                                setEditedTranslation(msg.translatedText || '');
                              }}
                              className="inline-flex items-center gap-1 text-[11px] text-[#5C5E78] hover:text-[#F08075] dark:text-[#A6A9C7]"
                            >
                              <Edit3 className="h-3 w-3" />
                              Correct
                            </button>
                          </div>
                          {editingMsgId === msg.id ? (
                            <div className="mt-1.5 flex gap-2">
                              <input
                                type="text"
                                value={editedTranslation}
                                onChange={(e) => setEditedTranslation(e.target.value)}
                                className="flex-1 rounded border border-[#E6E4F0] bg-white px-2 py-1 text-xs dark:border-[#2D3260] dark:bg-[#171A35] dark:text-white"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveEditedTranslation(msg.id)}
                                className="rounded bg-[#24265B] px-2.5 py-1 text-xs font-semibold text-white"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <p className="mt-1 text-sm text-[#5C5E78] dark:text-[#C5C8E6]">{msg.translatedText}</p>
                          )}
                        </div>
                      )}
                      {msg.redactedWarning && (
                        <p className="mt-1.5 text-[11px] text-[#E8A34A]">
                          Sensitive contact/identity data was hidden for privacy.
                        </p>
                      )}
                    </div>
                  ))}
                  {messages.length === 0 && (
                    <p className="py-4 text-center text-xs text-[#74758C] dark:text-[#A6A9C7]">
                      No coordination messages yet. Send a structured update below.
                    </p>
                  )}
                </div>

                <form onSubmit={handleSendMessage} className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <select
                    value={msgTemplate}
                    onChange={(e) => setMsgTemplate(e.target.value)}
                    className="rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-2.5 py-2 text-xs text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                  >
                    <option value="handover_note">Handover Note</option>
                    <option value="scheduling_request">Scheduling Request</option>
                    <option value="reschedule_request">Reschedule Request</option>
                    <option value="availability_update">Availability Update</option>
                    <option value="status_update">Status Update</option>
                  </select>
                  <input
                    type="text"
                    value={msgText}
                    onChange={(e) => setMsgText(e.target.value)}
                    placeholder="Write a brief handover note (auto-translates if languages differ)…"
                    className="flex-1 rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={sendingMsg || !msgText.trim()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#24265B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#41468B] disabled:opacity-50 dark:bg-[#F08075]"
                  >
                    {sendingMsg ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                    Send
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
