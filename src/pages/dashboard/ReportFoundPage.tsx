import { useState, type FormEvent, type ChangeEvent } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Save, ShieldCheck, Upload } from 'lucide-react';
import type { TranslationDict } from '../../i18n/en';
import { SRI_LANKA_DISTRICTS, TRANSLATION_LANGUAGES } from '../../types';
import { VoiceInputButton } from '../../components/VoiceInputButton';

interface ReportFoundPageProps {
  token: string;
  dict: TranslationDict;
  formState: Record<string, string>;
  setFormState: (next: Record<string, string>) => void;
  draftId?: string;
  onDraftSaved: () => void;
  onGoReports: () => void;
}

interface OcrSummary {
  referenceNumber: string;
  ocrStatus: string;
  warnings: string[];
  detectedLanguage?: string;
  newMatchesCount: number;
  quality?: {
    readable: boolean;
    blurWarning: boolean;
    darknessWarning: boolean;
    orientationNote: string;
    appearsToBeDocument: boolean;
  };
}

export function ReportFoundPage({
  token,
  dict,
  formState,
  setFormState,
  draftId,
  onDraftSaved,
  onGoReports,
}: ReportFoundPageProps) {
  const [frontImageData, setFrontImageData] = useState('');
  const [frontName, setFrontName] = useState('');
  const [backImageData, setBackImageData] = useState('');
  const [backName, setBackName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [duplicateRef, setDuplicateRef] = useState<string | null>(null);
  const [ocrOutcome, setOcrOutcome] = useState<OcrSummary | null>(null);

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
    reader.onerror = () => setError('Could not read the uploaded file. Please try again.');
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
        body: JSON.stringify({ id: draftId, type: 'found', data: formState }),
      });
      if (!resp.ok) {
        const d = await resp.json();
        setError(d.error || 'Could not save draft.');
        return;
      }
      setNotice('Draft saved. Note: image files must be re-selected when resuming for security.');
      onDraftSaved();
    } catch {
      setError('Network error while saving draft.');
    } finally {
      setSavingDraft(false);
    }
  };

  const submitFound = async (confirmNotDuplicate = false) => {
    setError('');
    setNotice('');
    if (!frontImageData || !backImageData) {
      setError('Both front and back NIC images are required.');
      return;
    }
    setSubmitting(true);
    try {
      const resp = await fetch('/api/reports/found', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          ...formState,
          frontImageData,
          backImageData,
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
        setError(data.error || 'Submission failed. Your form entries and selected files were preserved — please retry.');
        return;
      }
      setDuplicateRef(null);
      setOcrOutcome({
        referenceNumber: data.report.referenceNumber,
        ocrStatus: data.ocrResult.status,
        warnings: data.ocrResult.warnings || [],
        detectedLanguage: data.ocrResult.fields?.detectedLanguage,
        newMatchesCount: data.newMatchesCount || 0,
        quality: data.ocrResult.quality,
      });
    } catch {
      setError('Upload failed due to a network issue. Your form entries were preserved — please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitFound(false);
  };

  if (ocrOutcome) {
    return (
      <div className="max-w-2xl rounded-xl border border-[#E6E4F0] bg-white p-6 sm:p-8 dark:border-[#2D3260] dark:bg-[#171A35]">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#2E936A]" />
          <div className="flex-1">
            <h2 className="text-xl font-bold text-[#171A35] dark:text-white">
              Found NIC Report Submitted
            </h2>
            <p className="mt-1 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">
              Reference: <span className="font-mono font-semibold text-[#24265B] dark:text-white">{ocrOutcome.referenceNumber}</span>
            </p>

            <div className="mt-5 rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] p-4 dark:border-[#2D3260] dark:bg-[#0F1124]">
              <div className="text-xs font-semibold text-[#5C5E78] dark:text-[#A6A9C7]">
                {dict.foundForm.ocrResultTitle}
              </div>
              <div className="mt-1 text-sm font-semibold text-[#171A35] dark:text-white">
                {ocrOutcome.ocrStatus}
                {ocrOutcome.detectedLanguage ? ` · ${ocrOutcome.detectedLanguage}` : ''}
              </div>
              {ocrOutcome.quality && (
                <div className="mt-2 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                  Orientation: {ocrOutcome.quality.orientationNote}
                  {ocrOutcome.quality.blurWarning ? ' · Blur warning detected' : ''}
                  {ocrOutcome.quality.darknessWarning ? ' · Darkness warning detected' : ''}
                </div>
              )}
              {ocrOutcome.warnings.length > 0 && (
                <ul className="mt-2 space-y-1 text-xs text-[#5C5E78] dark:text-[#A6A9C7]">
                  {ocrOutcome.warnings.map((w) => (
                    <li key={w}>· {w}</li>
                  ))}
                </ul>
              )}
            </div>

            <p className="mt-4 text-sm text-[#171A35] dark:text-[#F2F3FC]">
              {ocrOutcome.newMatchesCount > 0
                ? `${ocrOutcome.newMatchesCount} potential match(es) identified and sent for coordination.`
                : 'No immediate match found yet. We will notify you automatically if a matching Lost NIC report is submitted.'}
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onGoReports}
                className="rounded-lg bg-[#24265B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#41468B] dark:bg-[#F08075]"
              >
                View My Reports
              </button>
              <button
                type="button"
                onClick={() => {
                  setOcrOutcome(null);
                  setFrontImageData('');
                  setFrontName('');
                  setBackImageData('');
                  setBackName('');
                }}
                className="rounded-lg border border-[#E6E4F0] px-4 py-2.5 text-sm font-medium text-[#24265B] dark:border-[#2D3260] dark:text-white"
              >
                Submit Another Found Report
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#171A35] dark:text-white">{dict.foundForm.title}</h1>
        <p className="mt-1 text-sm text-[#5C5E78] dark:text-[#A6A9C7]">{dict.foundForm.subtitle}</p>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-[#41468B]/25 bg-white p-3.5 text-xs text-[#24265B] dark:border-[#2D3260] dark:bg-[#171A35] dark:text-[#C5C8E6]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2E936A]" />
        <span>{dict.foundForm.privacyNote}</span>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-xl border border-[#E6E4F0] bg-white p-6 dark:border-[#2D3260] dark:bg-[#171A35]"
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
            placeholder="e.g. Near Colombo Fort Railway footbridge"
            className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
          />
        </div>

        {/* Mandatory Front & Back Images */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#171A35] dark:text-white">
              {dict.foundForm.frontImage}
            </label>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#41468B]/40 bg-[#F4F3FA] p-4 text-center text-xs text-[#24265B] hover:border-[#F08075] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#C5C8E6]">
              <Upload className="h-5 w-5 text-[#F08075]" />
              <span className="font-medium truncate max-w-full">{frontName || 'Select Front Image'}</span>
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
              <span className="font-medium truncate max-w-full">{backName || 'Select Back Image'}</span>
              <span className="text-[11px] text-[#74758C] dark:text-[#A6A9C7]">Photo, photocopy, or scan</span>
              <input type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" className="hidden" onChange={(e) => readImageFile(e, 'back')} />
            </label>
          </div>
        </div>
        <p className="-mt-3 text-xs text-[#74758C] dark:text-[#A6A9C7]">{dict.foundForm.imageHelp}</p>

        <div>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              {dict.foundForm.additionalInfo}
            </label>
            <VoiceInputButton
              label={dict.common.voiceInput}
              onConfirmText={(txt) =>
                update('additionalInfo', formState.additionalInfo ? `${formState.additionalInfo} ${txt}` : txt)
              }
            />
          </div>
          <textarea
            rows={2}
            value={formState.additionalInfo || ''}
            onChange={(e) => update('additionalInfo', e.target.value)}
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
              {dict.foundForm.availability}
            </label>
            <input
              type="text"
              value={formState.handoverAvailability || ''}
              onChange={(e) => update('handoverAvailability', e.target.value)}
              placeholder="e.g. Weekdays after 17:30"
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              {dict.foundForm.preference}
            </label>
            <input
              type="text"
              value={formState.handoverPreference || ''}
              onChange={(e) => update('handoverPreference', e.target.value)}
              placeholder="e.g. Nearest authorized handover desk"
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5E78] dark:text-[#A6A9C7]">
              {dict.foundForm.contactInfo}
            </label>
            <input
              type="text"
              value={formState.finderContactInfo || ''}
              onChange={(e) => update('finderContactInfo', e.target.value)}
              placeholder="In-app controlled messaging"
              className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-white"
            />
          </div>
        </div>

        {duplicateRef && (
          <div className="rounded-lg border border-[#E8A34A]/50 bg-[#E8A34A]/10 p-4 text-sm">
            <div className="font-semibold text-[#171A35] dark:text-white">
              Possible Duplicate Found Report: <span className="font-mono">{duplicateRef}</span>
            </div>
            <button
              type="button"
              onClick={() => submitFound(true)}
              className="mt-3 rounded-lg bg-[#24265B] px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              Submit Anyway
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
            {submitting ? 'Uploading & Running OCR…' : dict.foundForm.submitBtn}
          </button>
        </div>
      </form>
    </div>
  );
}
