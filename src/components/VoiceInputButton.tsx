import { useState, useRef, useEffect } from 'react';
import { Mic, Square, AlertCircle, Check, RefreshCw, X } from 'lucide-react';
import { SPOKEN_LANGUAGES } from '../types';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
}

interface VoiceInputButtonProps {
  onConfirmText: (text: string) => void;
  label?: string;
}

export function VoiceInputButton({ onConfirmText, label = 'Voice Input' }: VoiceInputButtonProps) {
  const [open, setOpen] = useState(false);
  const [selectedLang, setSelectedLang] = useState('auto');
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [unsupported, setUnsupported] = useState(false);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    if (!w.SpeechRecognition && !w.webkitSpeechRecognition) {
      setUnsupported(true);
    }
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  const startListening = () => {
    setErrorMsg('');
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      setUnsupported(true);
      setErrorMsg('Your browser does not support Web Speech recognition. Please use Chrome, Edge, or type manually.');
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = selectedLang === 'auto' ? navigator.language || 'en-US' : selectedLang;
      rec.interimResults = true;
      rec.continuous = false;

      rec.onresult = (ev) => {
        const parts: string[] = [];
        for (let i = 0; i < ev.results.length; i++) {
          const item = ev.results[i]?.[0]?.transcript;
          if (item) parts.push(item);
        }
        setTranscript(parts.join(' '));
      };

      rec.onerror = (ev) => {
        setListening(false);
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setErrorMsg(
            'Microphone access was denied. Open your browser site settings (lock icon in the address bar), set Microphone to Allow, and retry.',
          );
        } else if (ev.error === 'language-not-supported') {
          setErrorMsg(
            'The selected spoken language is not supported by your browser speech engine. Try another language or type your text below.',
          );
        } else if (ev.error === 'no-speech') {
          setErrorMsg('No speech was detected. Please speak clearly and click Retry.');
        } else {
          setErrorMsg(`Speech recognition stopped (${ev.error}). You can retry or edit the text directly.`);
        }
      };

      rec.onend = () => setListening(false);

      recRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setErrorMsg('Could not start microphone. Please verify browser permissions.');
    }
  };

  const stopListening = () => {
    try {
      recRef.current?.stop();
    } catch {
      // Ignore stop error
    }
    setListening(false);
  };

  const handleConfirm = () => {
    const clean = transcript.trim();
    if (!clean) return;
    onConfirmText(clean);
    setTranscript('');
    setOpen(false);
  };

  return (
    <div className="inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E4F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#24265B] transition-colors hover:border-[#F08075] hover:text-[#F08075] dark:border-[#2D3260] dark:bg-[#171A35] dark:text-[#EEF0FA]"
        aria-label={label}
      >
        <Mic className="h-3.5 w-3.5" />
        <span className="whitespace-nowrap">{label}</span>
      </button>

      {open && (
        <div className="mt-2 rounded-xl border border-[#E6E4F0] bg-[#FFFFFF] p-4 shadow-sm dark:border-[#2D3260] dark:bg-[#171A35]">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E6E4F0] dark:border-[#2D3260]">
            <div>
              <h4 className="text-sm font-semibold text-[#171A35] dark:text-[#F2F3FC]">
                Multilingual Voice Recognition
              </h4>
              <p className="text-xs text-[#74758C] dark:text-[#A6A9C7]">
                Review and edit recognized text before confirming. Never auto-submits.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                stopListening();
                setOpen(false);
              }}
              className="rounded-lg p-1.5 text-[#74758C] hover:bg-[#F4F3FA] dark:hover:bg-[#21254A]"
              aria-label="Close voice panel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-end gap-2">
            <div className="min-w-[200px] flex-1">
              <label className="mb-1 block text-xs font-medium text-[#74758C] dark:text-[#A6A9C7]">
                Spoken Language
              </label>
              <select
                value={selectedLang}
                onChange={(e) => setSelectedLang(e.target.value)}
                disabled={listening}
                className="w-full rounded-lg border border-[#E6E4F0] bg-[#F4F3FA] px-3 py-2 text-xs text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#F2F3FC]"
              >
                {SPOKEN_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            {!listening ? (
              <button
                type="button"
                onClick={startListening}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F08075] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#E56B60]"
              >
                <Mic className="h-3.5 w-3.5" />
                {transcript ? 'Retry / Speak Again' : 'Start Listening'}
              </button>
            ) : (
              <button
                type="button"
                onClick={stopListening}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#D9535D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:opacity-90"
              >
                <Square className="h-3.5 w-3.5" />
                Stop
              </button>
            )}
          </div>

          {unsupported && !errorMsg && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#E8A34A]/40 bg-[#E8A34A]/10 p-2.5 text-xs text-[#171A35] dark:text-[#F2F3FC]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E8A34A]" />
              <span>Speech recognition depends on your browser engine and may not support every language. You can always type directly below.</span>
            </div>
          )}

          {errorMsg && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#D9535D]/40 bg-[#D9535D]/10 p-2.5 text-xs text-[#171A35] dark:text-[#F2F3FC]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D9535D]" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="mt-3">
            <label className="mb-1 block text-xs font-medium text-[#74758C] dark:text-[#A6A9C7]">
              Recognized Text (Editable Preview)
            </label>
            <textarea
              rows={2}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder={listening ? 'Listening… speak clearly into your microphone.' : 'Spoken text will appear here for review.'}
              className="w-full rounded-lg border border-[#E6E4F0] bg-white px-3 py-2 text-sm text-[#171A35] dark:border-[#2D3260] dark:bg-[#0F1124] dark:text-[#F2F3FC]"
            />
          </div>

          <div className="mt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setTranscript('');
                setErrorMsg('');
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#74758C] hover:text-[#171A35] dark:text-[#A6A9C7] dark:hover:text-white"
            >
              <RefreshCw className="h-3 w-3" />
              Clear text
            </button>
            <button
              type="button"
              disabled={!transcript.trim()}
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#24265B] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#41468B] disabled:opacity-40"
            >
              <Check className="h-3.5 w-3.5" />
              Insert into field
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
