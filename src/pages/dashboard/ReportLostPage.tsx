import { useState, type FormEvent, type ChangeEvent } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Save, Upload } from 'lucide-react';
import type { TranslationDict } from '../../i18n/en';
import { SRI_LANKA_DISTRICTS, TRANSLATION_LANGUAGES } from '../../types';
import { VoiceInputButton } from '../../components/VoiceInputButton';

interface ReportLostPageProps {
  token: string;
  dict: TranslationDict;
  formState: Record<string, string>;
  setFormState: (next: Record<string, string>) => void;
  draftId?: string;
  onDraftSaved: () => void;
  onSubmitted: (ref: string, matchesCount: number) => void;
}

export function ReportLostPage({
  token,
  dict,
  formState,
  setFormState,
  draftId,
  onDraftSaved,
  onSubmitted,
}: ReportLostPageProps) {
  const [imageData, setImageData] = useState<string>('');
  const [imageName, setImageName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [error, setError] = useState('');
  const [duplicateRef, setDuplicateRef] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const update = (key: string, val: string) => {
    setFormState({ ...formState, [key]: val });
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setError('');
    if (!file) {
      setImageData('');
      setImageName('');
      return;
    }
    if (!['image/jpeg', 'image/jpg', 'image/png'].includes(file.type)) {
      setError('Only JPG, JPEG, or PNG images are supported.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Optional image exceeds 5 MB limit.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageData(typeof reader.result === 'string' ? reader.result : '');
      setImageName(file.name);
    };
    reader.onerror = () => setError('Could not read the selected image file. Please try again.');
    reader.readAsDataURL(file);
  };

  const handleSaveDraft = async () => {
    setSavingDraft(true);
    setNotice('');
    setError('');
    try {
      const resp = await fetch('/api/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id: draftId, type: 'lost', data: formState }),
      });
      if (!resp.ok) {
        const d = await resp.json();
        setError(d.error || 'Could not save draft.');
        return;
      }
      setNotice('Draft saved. You can switch languages or resume it later from your dashboard.');
      onDraftSaved();
    } catch {
      setError('Network error while saving draft.');
    } finally {
      setSavingDraft(false);
    }
  };

  const submitReport = async (confirmNotDuplicate = false) => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const resp = await fetch('/api/reports/lost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          ...formState,
          optionalImageData: imageData || undefined,
          confirmNotDuplicate,
          draftId,
        }),
      });
      const data = await resp.json();
      if (resp.status === 409 && data.duplicateWarning) {
        setDuplicateRef(data.existingRef);
        return;
      }
      if (!resp.ok) {
        setError(data.error || 'Failed to submit Lost NIC report.');
        return;
      }
      setDuplicateRef(null);
      setImageData('');
      setImageName('');
      onSubmitted(data.report.referenceNumber, data.newMatchesCount || 0);
    } catch {
      setError('Upload failed due to a network error. All form information has been preserved — please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitReport(false);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#171A35] dark:text-white">{dict.lostForm.title}</h1>
        <p className="mt-1 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">{dict.lostForm.subtitle}</p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              {dict.lostForm.fullName} *
            </label>
            <input
              type="text"
              required
              value={formState.fullName || ''}
              onChange={(e) => update('fullName', e.target.value)}
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              {dict.lostForm.nicNumber}
            </label>
            <input
              type="text"
              value={formState.nicNumber || ''}
              onChange={(e) => update('nicNumber', e.target.value)}
              placeholder="e.g. 199512345678 or 951234567V"
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 font-mono text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              {dict.lostForm.dob}
            </label>
            <input
              type="date"
              value={formState.dateOfBirth || ''}
              onChange={(e) => update('dateOfBirth', e.target.value)}
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              {dict.lostForm.dateLost} *
            </label>
            <input
              type="date"
              required
              value={formState.dateLost || ''}
              onChange={(e) => update('dateLost', e.target.value)}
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
              {dict.lostForm.locationLost} *
            </label>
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
            placeholder="e.g. Pettah Central Bus Stand near platform 4"
            className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
          />
        </div>

        <div>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              {dict.lostForm.description}
            </label>
            <VoiceInputButton
              label={dict.common.voiceInput}
              onConfirmText={(txt) =>
                update('description', formState.description ? `${formState.description} ${txt}` : txt)
              }
            />
          </div>
          <textarea
            rows={3}
            value={formState.description || ''}
            onChange={(e) => update('description', e.target.value)}
            placeholder="Describe any wallet sleeve, lanyard, or circumstances (do not include passwords or banking info)."
            className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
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
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              {dict.lostForm.contactInfo}
            </label>
            <input
              type="text"
              value={formState.contactInfo || ''}
              onChange={(e) => update('contactInfo', e.target.value)}
              placeholder="Controlled in-app messaging (recommended)"
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>
        </div>

        {/* Two-Stage Urgency Section */}
        <div className="border-t border-[#E6E4F0] pt-5 dark:border-[#2D3260]">
          <div className="text-sm font-semibold text-[#171A35] dark:text-white">
            {dict.lostForm.urgencyLabel}
          </div>
          <p className="mt-1 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
            {dict.lostForm.urgencyHint}
          </p>

          <div className="mt-3 inline-flex rounded-lg bg-[#ECEAF6] p-1 dark:bg-[#21254A]">
            {(['normal', 'urgent'] as const).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => update('urgency', level)}
                className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
                  (formState.urgency || 'normal') === level
                    ? level === 'urgent'
                      ? 'bg-[#E8A34A] text-white'
                      : 'bg-white text-[#24265B] shadow-sm dark:bg-[#171A35] dark:text-white'
                    : 'text-[#5C5E78] dark:text-[#A6A9C7]'
                }`}
              >
                {level === 'urgent' ? dict.common.urgent : dict.common.normal}
              </button>
            ))}
          </div>

          {formState.urgency === 'urgent' && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                  {dict.lostForm.urgencyReason}
                </label>
                <input
                  type="text"
                  value={formState.urgencyReason || ''}
                  onChange={(e) => update('urgencyReason', e.target.value)}
                  placeholder="e.g. Exam registration, travel, banking"
                  className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
                  {dict.lostForm.desiredTimeframe}
                </label>
                <input
                  type="text"
                  value={formState.desiredTimeframe || ''}
                  onChange={(e) => update('desiredTimeframe', e.target.value)}
                  placeholder="e.g. Within 7 days (not guaranteed)"
                  className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
                />
              </div>
            </div>
          )}
        </div>

        {/* Optional Image Upload */}
        <div className="border-t border-[#E6E4F0] pt-5 dark:border-[#2D3260]">
          <label className="mb-1 block text-sm font-semibold text-[#171A35] dark:text-white">
            {dict.lostForm.optionalImage}
          </label>
          <p className="text-xs text-[#5C5E78] dark:text-[#A6A9C7]">{dict.lostForm.optionalImageNote}</p>
          <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#41468B]/40 bg-[#F4F3FA] px-4 py-4 text-xs font-medium text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#C5C8E6]">
            <Upload className="h-4 w-4 text-[#F08075]" />
            <span>{imageName || 'Choose optional photocopy or photo (JPG / PNG, max 5 MB)'}</span>
            <input type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" className="hidden" onChange={handleFileChange} />
          </label>
        </div>

        {duplicateRef && (
          <div className="rounded-lg border border-[#E8A34A]/50 bg-[#E8A34A]/10 p-4 text-sm">
            <div className="font-semibold text-[#171A35] dark:text-white">
              {dict.lostForm.duplicateTitle}: <span className="font-mono">{duplicateRef}</span>
            </div>
            <p className="mt-1 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
              Please verify you are not submitting the same lost card twice.
            </p>
            <button
              type="button"
              onClick={() => submitReport(true)}
              className="mt-3 rounded-lg bg-[#24265B] px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              {dict.lostForm.duplicateProceed}
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-[#D9535D]/40 bg-[#D9535D]/10 px-4 py-3 text-sm text-[#171A35] dark:text-white">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9535D]" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="flex items-start gap-2 rounded-lg border border-[#2E936A]/40 bg-[#2E936A]/10 px-4 py-3 text-sm text-[#171A35] dark:text-white">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2E936A]" />
            <span>{notice}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            disabled={savingDraft}
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E6E4F0] px-4 py-2.5 text-sm font-medium text-[#24265B] hover:border-[#F08075] disabled:opacity-50 dark:border-[#2D3260] dark:text-white"
          >
            {savingDraft ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {dict.common.saveDraft}
          </button>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F08075] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E56B60] disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {dict.lostForm.submitBtn}
          </button>
        </div>
      </form>
    </div>
  );
}
