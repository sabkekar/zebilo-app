import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionResultLike {
  [index: number]: { transcript?: string } | undefined;
}

interface SpeechRecognitionEventLike {
  results?: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

export function useVoiceSearch(onTranscript: (spokenText: string) => void) {
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const callbackRef = useRef(onTranscript);

  useEffect(() => {
    callbackRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    const handleNativeVoice = (ev: Event) => {
      const detail = (ev as CustomEvent<{ text?: string; error?: string }>).detail;
      setIsListening(false);
      if (detail?.text && detail.text.trim()) {
        setVoiceError('');
        callbackRef.current(detail.text.trim());
        return;
      }
      if (detail?.error === 'unavailable') {
        setVoiceError(
          'سرویس جستجوی صوتی روی این دستگاه در دسترس نیست. لطفاً نام محصول را تایپ کنید.'
        );
      }
    };

    window.addEventListener('zabilo-voice-search', handleNativeVoice);
    return () => {
      window.removeEventListener('zabilo-voice-search', handleNativeVoice);
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup stop errors
      }
    };
  }, []);

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(() => {
    setVoiceError('');

    const nativeBridge = (
      window as unknown as {
        ZabiloNativeSms?: { startVoiceSearch?: () => void };
      }
    ).ZabiloNativeSms;

    if (nativeBridge?.startVoiceSearch) {
      try {
        setIsListening(true);
        nativeBridge.startVoiceSearch();
        return;
      } catch {
        setIsListening(false);
      }
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceError(
        'جستجوی صوتی در این مرورگر پشتیبانی نمی‌شود. لطفاً نام محصول را تایپ کنید یا با اپ اندروید استفاده کنید.'
      );
      return;
    }

    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore previous session cleanup
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'fa-IR';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.continuous = false;

      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript?.trim() || '';
        setIsListening(false);
        if (transcript) {
          setVoiceError('');
          callbackRef.current(transcript);
        } else {
          setVoiceError('صدایی تشخیص داده نشد. لطفاً دوباره امتحان کنید.');
        }
      };

      rec.onerror = (ev) => {
        setIsListening(false);
        if (ev?.error === 'not-allowed' || ev?.error === 'service-not-allowed') {
          setVoiceError('دسترسی میکروفن مسدود است. لطفاً مجوز میکروفن را فعال کنید.');
        } else if (ev?.error !== 'aborted') {
          setVoiceError('امکان تشخیص صدا وجود نداشت. لطفاً نام محصول را تایپ کنید.');
        }
      };

      rec.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      setVoiceError('جستجوی صوتی روی این دستگاه فعال نشد.');
    }
  }, []);

  const clearVoiceError = useCallback(() => {
    setVoiceError('');
  }, []);

  return {
    isListening,
    voiceError,
    startListening,
    stopListening,
    clearVoiceError,
  };
}
