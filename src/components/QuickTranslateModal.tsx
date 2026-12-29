import { useState } from 'react';
import { ArrowLeftRight, Copy, Check, Languages, Loader2, X, AlertCircle, ShieldAlert } from 'lucide-react';
import { TRANSLATION_LANGUAGES } from '../types';

interface QuickTranslateModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  privacyNote?: string;
}

export function QuickTranslateModal({
  open,
  onClose,
  title = 'Quick Translation',
  privacyNote = 'NIC numbers, personal names, dates of birth, and report reference codes are never altered or translated.',
}: QuickTranslateModalProps) {
  const [sourceLang, setSourceLang] = useState('auto');
  const [targetLang, setTargetLang] = useState('Tamil');
  const [inputText, setInputText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [detectedSource, setDetectedSource] = useState('');
  const [preservedTokens, setPreservedTokens] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleTranslate = async () => {
    const clean = inputText.trim();
    if (!clean) {
      setError('Please enter text to translate.');
      return;
    }
    setLoading(true);
    setError('');
    setTranslatedText('');
    setPreservedTokens([]);
    try {
      const resp = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean, sourceLang, targetLang }),
      });
      const data = (await resp.json()) as {
        translatedText?: string;
        detectedSourceLang?: string;
        preservedTokens?: string[];
        error?: string;
      };
      if (!resp.ok) {
        setError(data.error || 'Translation service unavailable. Your original text is preserved.');
        return;
      }
      setTranslatedText(data.translatedText || '');
      setDetectedSource(data.detectedSourceLang || '');
      setPreservedTokens(data.preservedTokens || []);
    } catch {
      setError('Network error while contacting the translation service. Original text preserved.');
    } finally {
      setLoading(false);
    }
  };

  const handleSwap = () => {
    if (sourceLang === 'auto') return;
    const prevSource = sourceLang;
    setSourceLang(targetLang);
    setTargetLang(prevSource);
    if (translatedText) {
      setInputText(translatedText);
      setTranslatedText(inputText);
    }
  };

  const handleCopy = async () => {
    if (!translatedText) return;
    try {
      await navigator.clipboard.writeText(translatedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#171A35]/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-3xl rounded-xl border border-[#E6E4F0] bg-white shadow-xl dark:border-[#2D3260] dark:bg-[#171A35]">
        <div className="flex items-center justify-between border-b border-[#E6E4F0] px-6 py-4 dark:border-[#2D3260]">
          <div className="flex items-center gap-2.5">
            <Languages className="h-5 w-5 text-[#F08075]" />
            <div>
              <h2 className="text-base font-semibold text-[#171A35] dark:text-[#F2F3FC]">{title}</h2>
              <p className="text-xs text-[#74758C] dark:text-[#A6A9C7]">
                Separate from website interface language · Supports international languages
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#74758C] hover:bg-[#F4F3FA] dark:hover:bg-[#21254A]"
            aria-label="Close translation modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-[#41468B]/25 bg-[#F4F3FA] p-3 text-xs text-[#24265B] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#C5C8E6]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#41468B] dark:text-[#F08075]" />
            <span>{privacyNote}</span>
          </div>

          <div className="mb-4 flex flex-wrap items-end gap-2">
            <div className="min-w-[160px] flex-1">
              <label className="mb-1 block text-xs font-medium text-[#74758C] dark:text-[#A6A9C7]">
                Source Language
              </label>
              <select
                value={sourceLang}
                onChange={(e) => setSourceLang(e.target.value)}
                className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#F2F3FC]"
              >
                <option value="auto">Auto-detect</option>
                {TRANSLATION_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleSwap}
              disabled={sourceLang === 'auto'}
              title={sourceLang === 'auto' ? 'Choose a specific source language to swap' : 'Swap languages'}
              className="mb-0.5 inline-flex h-[38px] items-center justify-center rounded-lg border border-[#E6E4F0] px-3 text-[#24265B] transition-colors hover:border-[#F08075] disabled:opacity-40 dark:border-[#2D3260] dark:text-[#EEF0FA]"
              aria-label="Swap languages"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>

            <div className="min-w-[160px] flex-1">
              <label className="mb-1 block text-xs font-medium text-[#74758C] dark:text-[#A6A9C7]">
                Target Language
              </label>
              <select
                value={targetLang}
                onChange={(e) => setTargetLang(e.target.value)}
                className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#F2F3FC]"
              >
                {TRANSLATION_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#74758C] dark:text-[#A6A9C7]">
                Original Text
              </label>
              <textarea
                rows={5}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Type or paste a message (e.g. handover availability or instructions)…"
                className="w-full rounded-lg border border-[#E6E4F0] bg-white px-3 py-2.5 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#F2F3FC]"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-[#74758C] dark:text-[#A6A9C7]">
                  Translated Result
                  {detectedSource ? ` · from ${detectedSource}` : ''}
                </label>
                <button
                  type="button"
                  onClick={handleCopy}
                  disabled={!translatedText}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#41468B] hover:text-[#F08075] disabled:opacity-40 dark:text-[#C5C8E6]"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="min-h-[126px] rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2.5 text-sm text-[#171A35] whitespace-pre-wrap dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#F2F3FC]">
                {loading ? (
                  <span className="inline-flex items-center gap-2 text-[#74758C] dark:text-[#A6A9C7]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Translating via server service…
                  </span>
                ) : translatedText ? (
                  translatedText
                ) : (
                  <span className="text-[#74758C] dark:text-[#A6A9C7]">
                    Translated text will appear here alongside your original text.
                  </span>
                )}
              </div>
              {preservedTokens.length > 0 && (
                <p className="mt-1.5 text-xs text-[#2E936A]">
                  Unchanged tokens preserved: <span className="font-mono">{preservedTokens.join(', ')}</span>
                </p>
              )}
            </div>
          </div>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-[#D9535D]/40 bg-[#D9535D]/10 p-3 text-xs text-[#171A35] dark:text-[#F2F3FC]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9535D]" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-5 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setInputText('');
                setTranslatedText('');
                setError('');
                setDetectedSource('');
                setPreservedTokens([]);
              }}
              className="rounded-lg border border-[#E6E4F0] px-4 py-2 text-sm font-medium text-[#74758C] hover:text-[#171A35] dark:border-[#2D3260] dark:text-[#A6A9C7] dark:hover:text-white"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={handleTranslate}
              disabled={loading || !inputText.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#F08075] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#E56B60] disabled:opacity-50"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Translate
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
