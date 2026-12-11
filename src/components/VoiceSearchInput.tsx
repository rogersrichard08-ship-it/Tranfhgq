import React, { useState, useEffect, useRef } from 'react';
import { Search, Mic, MicOff, X, Volume2, Sparkles, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../lib/utils';

// Declare SpeechRecognition interfaces for TypeScript
interface IWindow extends Window {
  webkitSpeechRecognition?: any;
  SpeechRecognition?: any;
}

interface VoiceSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  darkMode: boolean;
  placeholder?: string;
  totalResults?: number;
  className?: string;
}

export const VoiceSearchInput: React.FC<VoiceSearchInputProps> = ({
  value,
  onChange,
  darkMode,
  placeholder = "Pesquisar paciente, diagnóstico, município...",
  totalResults,
  className
}) => {
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isSupported, setIsSupported] = useState(true);
  const recognitionRef = useRef<any>(null);
  const feedbackTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const win = window as unknown as IWindow;
    const SpeechRecognitionClass = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionClass) {
      setIsSupported(false);
      return;
    }

    try {
      const recognition = new SpeechRecognitionClass();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = 'pt-BR';

      recognition.onstart = () => {
        setIsListening(true);
        setInterimText('');
        if (navigator.vibrate) {
          navigator.vibrate(40);
        }
      };

      recognition.onresult = (event: any) => {
        let currentInterim = '';
        let finalResult = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalResult += transcript;
          } else {
            currentInterim += transcript;
          }
        }

        if (currentInterim) {
          setInterimText(currentInterim);
        }

        if (finalResult) {
          processVoiceCommand(finalResult.trim());
        }
      };

      recognition.onerror = (event: any) => {
        console.warn('Speech recognition error:', event.error);
        setIsListening(false);
        setInterimText('');

        if (event.error === 'not-allowed') {
          showFeedback('Permissão do microfone negada. Habilite o microfone no navegador.');
        } else if (event.error === 'no-speech') {
          showFeedback('Nenhuma voz detectada. Tente falar novamente.');
        } else {
          showFeedback('Não foi possível reconhecer a fala. Tente novamente.');
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        setInterimText('');
        if (navigator.vibrate) {
          navigator.vibrate(30);
        }
      };

      recognitionRef.current = recognition;
    } catch (err) {
      console.warn('Speech recognition initialization error:', err);
      setIsSupported(false);
    }

    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      if (feedbackTimeoutRef.current) {
        clearTimeout(feedbackTimeoutRef.current);
      }
    };
  }, []);

  const showFeedback = (msg: string) => {
    setFeedback(msg);
    if (feedbackTimeoutRef.current) clearTimeout(feedbackTimeoutRef.current);
    feedbackTimeoutRef.current = setTimeout(() => {
      setFeedback(null);
    }, 4000);
  };

  const processVoiceCommand = (rawText: string) => {
    // Clean text
    let clean = rawText.replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, '').trim();
    const lower = clean.toLowerCase();

    // Check for clear/reset commands
    const clearCommands = [
      'limpar',
      'limpar pesquisa',
      'limpar busca',
      'apagar',
      'resetar',
      'cancelar busca',
      'mostrar todos',
      'ver todos',
      'todos os pacientes',
      'todos'
    ];

    if (clearCommands.some(cmd => lower === cmd || lower.startsWith(cmd + ' '))) {
      onChange('');
      showFeedback('Filtro de busca limpo.');
      return;
    }

    // Check for prefix removal like "buscar paciente", "procurar por", "paciente"
    const prefixes = [
      'buscar paciente',
      'procurar paciente',
      'pesquisar paciente',
      'buscar por',
      'procurar por',
      'pesquisar por',
      'buscar',
      'procurar',
      'pesquisar',
      'paciente'
    ];

    for (const prefix of prefixes) {
      if (lower.startsWith(prefix + ' ')) {
        clean = clean.slice(prefix.length).trim();
        break;
      }
    }

    if (clean) {
      onChange(clean);
      showFeedback(`Buscando por: "${clean}"`);
    }
  };

  const toggleListening = () => {
    if (!isSupported) {
      showFeedback('Comando de voz não suportado neste navegador. Use Chrome, Edge ou Safari.');
      return;
    }

    if (!recognitionRef.current) return;

    if (isListening) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
    } else {
      try {
        setFeedback(null);
        setInterimText('');
        recognitionRef.current.start();
      } catch (err) {
        console.warn('Could not start recognition:', err);
        // If already started, try aborting then restarting
        try {
          recognitionRef.current.abort();
          setTimeout(() => {
            try {
              recognitionRef.current.start();
            } catch {
              // ignore
            }
          }, 150);
        } catch {
          // ignore
        }
      }
    }
  };

  const handleClear = () => {
    onChange('');
    setFeedback(null);
  };

  return (
    <div className={cn("relative flex-1", className)}>
      <div className="relative flex items-center">
        {/* Search icon */}
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4 sm:w-5 sm:h-5 pointer-events-none" />

        {/* Input field */}
        <input
          id="patient-search-input"
          type="text"
          placeholder={isListening ? "Fale o nome do paciente, diagnóstico..." : placeholder}
          className={cn(
            "w-full pl-9 sm:pl-10 pr-20 sm:pr-24 py-2 sm:py-3 border rounded-xl sm:rounded-2xl focus:outline-none transition-all text-xs sm:text-sm shadow-sm",
            isListening 
              ? (darkMode ? "bg-blue-950/30 border-blue-500/60 ring-2 ring-blue-500/30 text-blue-200 placeholder:text-blue-400" : "bg-blue-50/50 border-blue-400 ring-2 ring-blue-400/20 text-blue-900 placeholder:text-blue-600 font-medium")
              : (darkMode ? "bg-white/5 border-white/10 text-white placeholder:text-gray-600 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500" : "bg-white border-gray-200 text-[#1a1a1a] focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500")
          )}
          value={isListening && interimText ? interimText : value}
          onChange={(e) => onChange(e.target.value)}
        />

        {/* Action icons right side: Clear button + Voice Mic button */}
        <div className="absolute right-1.5 sm:right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {/* Clear button when there is text */}
          {value && !isListening && (
            <button
              id="clear-search-btn"
              type="button"
              onClick={handleClear}
              className={cn(
                "p-1.5 rounded-lg text-gray-400 hover:text-gray-600 transition-colors",
                darkMode ? "hover:bg-white/10" : "hover:bg-gray-100"
              )}
              title="Limpar pesquisa"
            >
              <X className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          )}

          {/* Voice Search Button */}
          <button
            id="voice-search-mic-btn"
            type="button"
            onClick={toggleListening}
            className={cn(
              "relative p-1.5 sm:p-2 rounded-lg sm:rounded-xl font-bold flex items-center justify-center transition-all active:scale-95",
              isListening
                ? "bg-red-500 text-white shadow-lg shadow-red-500/30 animate-pulse ring-2 ring-red-400/50"
                : (darkMode 
                    ? "bg-white/10 hover:bg-white/15 text-blue-400 hover:text-blue-300 border border-white/5" 
                    : "bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-100 shadow-sm")
            )}
            title={isListening ? "Parar comando de voz" : "Pesquisar por comando de voz (mãos livres)"}
          >
            {isListening ? (
              <MicOff className="w-4 h-4 text-white" />
            ) : (
              <Mic className="w-4 h-4" />
            )}

            {/* Ripple ring animation when listening */}
            {isListening && (
              <span className="absolute -inset-1 rounded-xl bg-red-500/30 animate-ping pointer-events-none" />
            )}
          </button>
        </div>
      </div>

      {/* Floating Live Voice Listening Indicator & Real-Time Transcript Banner */}
      <AnimatePresence>
        {isListening && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            className={cn(
              "absolute left-0 right-0 top-full mt-2 z-30 p-3 rounded-2xl border shadow-xl backdrop-blur-md flex items-center justify-between gap-3 text-xs",
              darkMode 
                ? "bg-gray-900/95 border-red-500/40 text-gray-100 shadow-black/60" 
                : "bg-white/95 border-red-200 text-gray-800 shadow-red-500/10"
            )}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {/* Pulsing visual sound wave indicator */}
              <div className="flex items-center gap-0.5 shrink-0 px-1 py-1 rounded bg-red-500/10 text-red-500">
                <span className="w-1 h-3 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-1 h-5 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-1 h-2 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                <span className="w-1 h-4 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '75ms' }} />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-[10px] uppercase tracking-wider text-red-500">
                    Ouvindo...
                  </span>
                  <span className="text-[10px] text-gray-400">Diga o nome do paciente ou "Limpar"</span>
                </div>
                <p className="font-bold truncate text-xs text-blue-500 sm:text-sm">
                  {interimText ? `"${interimText}"` : 'Aguardando sua voz...'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleListening}
              className="px-2.5 py-1 rounded-xl bg-red-500 hover:bg-red-600 text-white font-bold text-[11px] shrink-0 transition-colors shadow-sm"
            >
              Concluir
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Voice search feedback / guide toast banner */}
      <AnimatePresence>
        {feedback && !isListening && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className={cn(
              "absolute left-0 right-0 top-full mt-1.5 z-20 px-3 py-1.5 rounded-xl border text-[11px] font-medium flex items-center justify-between gap-2 shadow-md transition-colors",
              darkMode 
                ? "bg-gray-900 border-blue-500/30 text-blue-300" 
                : "bg-blue-50 border-blue-200 text-blue-800"
            )}
          >
            <div className="flex items-center gap-1.5 truncate">
              <Sparkles className="w-3.5 h-3.5 text-blue-500 shrink-0" />
              <span className="truncate">{feedback}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-gray-400 hover:text-gray-600 p-0.5"
            >
              <X className="w-3 h-3" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
