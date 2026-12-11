import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Camera, 
  UploadCloud, 
  Sparkles, 
  FileText, 
  ScanLine, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  X, 
  RefreshCw, 
  Zap, 
  ArrowRight,
  ClipboardPaste,
  Building2,
  Stethoscope,
  HeartPulse,
  Ambulance,
  MapPin,
  Clock,
  ShieldCheck
} from 'lucide-react';
import { cn } from '../lib/utils';
import { PatientTransfer, AmbulanceType, RecordType, VitalSigns } from '../types';

export interface ExtractedTransferData {
  patientName?: string;
  patientAge?: string;
  residentMunicipality?: string;
  diagnosis?: string;
  specialty?: string;
  recordType?: RecordType;
  ambulanceType?: AmbulanceType;
  origin?: string;
  destination?: string;
  emergencyContact?: string;
  medicalNotes?: string;
  allergies?: string;
  chronicDiseases?: string;
  routineMedications?: string;
  vitalSigns?: VitalSigns;
  detectedTextSummary?: string;
  confidenceScore?: number;
}

interface DocumentScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyData: (data: ExtractedTransferData) => void;
  darkMode: boolean;
}

export const DocumentScannerModal: React.FC<DocumentScannerModalProps> = ({
  isOpen,
  onClose,
  onApplyData,
  darkMode,
}) => {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressStep, setProgressStep] = useState<string>('');
  const [extractedData, setExtractedData] = useState<ExtractedTransferData | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // Handle paste events (Ctrl+V screenshot)
  useEffect(() => {
    if (!isOpen) return;

    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const file = items[i].getAsFile();
          if (file) {
            processFile(file);
            break;
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isOpen]);

  const processFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMessage('Por favor, selecione um arquivo de imagem válido (JPG, PNG, WEBP, etc).');
      return;
    }

    setErrorMessage(null);
    setExtractedData(null);
    setMimeType(file.type);

    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      setSelectedImage(result);
      // Auto-trigger extraction
      extractDataFromBase64(result, file.type);
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const extractDataFromBase64 = async (base64Image: string, type: string) => {
    setIsProcessing(true);
    setErrorMessage(null);
    setProgressStep('Carregando imagem em alta resolução...');

    try {
      setTimeout(() => {
        setProgressStep('Analisando caligrafia e estrutura médica com IA Gemini...');
      }, 700);

      setTimeout(() => {
        setProgressStep('Identificando paciente, diagnóstico, regulação e logística...');
      }, 1600);

      const response = await fetch('/api/extract-transfer', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          imageBase64: base64Image,
          mimeType: type,
        }),
      });

      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(json.error || 'Erro ao processar imagem.');
      }

      setExtractedData(json.data);
      setProgressStep('Extração concluída com sucesso!');
    } catch (err: any) {
      console.error('Falha ao extrair documento:', err);
      setErrorMessage(err.message || 'Não foi possível ler o documento. Tente com uma foto mais nítida ou iluminada.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleApply = () => {
    if (extractedData) {
      onApplyData(extractedData);
      handleReset();
      onClose();
    }
  };

  const handleReset = () => {
    setSelectedImage(null);
    setExtractedData(null);
    setErrorMessage(null);
    setIsProcessing(false);
    setProgressStep('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-black/70 backdrop-blur-md" 
      />

      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className={cn(
          "w-full max-w-3xl rounded-3xl shadow-2xl relative z-10 overflow-hidden flex flex-col max-h-[92vh]",
          darkMode ? "bg-[#121212] border border-white/10 text-white" : "bg-white border border-gray-100 text-gray-900"
        )}
      >
        {/* Header */}
        <div className={cn(
          "p-4 sm:p-5 border-b flex justify-between items-center transition-colors",
          darkMode ? "bg-white/[0.03] border-white/10" : "bg-gradient-to-r from-blue-50/50 to-indigo-50/50 border-gray-100"
        )}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center text-white shadow-lg shadow-blue-500/25">
              <Sparkles className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base sm:text-lg">Leitor Inteligente de Guias & Laudos</h3>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-500 border border-blue-500/20">
                  IA OCR Gemini
                </span>
              </div>
              <p className={cn("text-xs", darkMode ? "text-gray-400" : "text-gray-500")}>
                Carregue ou fotografe fichas do SUS, pedidos médicos, transferências ou laudos
              </p>
            </div>
          </div>
          <button 
            onClick={onClose} 
            className={cn(
              "p-2 rounded-full transition-colors",
              darkMode ? "hover:bg-white/10 text-gray-400 hover:text-white" : "hover:bg-gray-100 text-gray-400 hover:text-gray-700"
            )}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Area */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {/* Upload and Capture Controls */}
          {!selectedImage && (
            <div
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={cn(
                "border-2 border-dashed rounded-3xl p-8 sm:p-12 text-center transition-all flex flex-col items-center justify-center gap-4 cursor-pointer relative",
                isDragging 
                  ? "border-blue-500 bg-blue-500/10 scale-[1.01]" 
                  : darkMode 
                    ? "border-white/15 bg-white/[0.02] hover:border-blue-500/50 hover:bg-white/[0.04]" 
                    : "border-gray-200 bg-gray-50/50 hover:border-blue-400 hover:bg-blue-50/30"
              )}
              onClick={() => fileInputRef.current?.click()}
            >
              <input 
                ref={fileInputRef}
                type="file" 
                accept="image/*" 
                className="hidden" 
                onChange={handleFileChange}
              />
              <input 
                ref={cameraInputRef}
                type="file" 
                accept="image/*" 
                capture="environment" 
                className="hidden" 
                onChange={handleFileChange}
              />

              <div className="w-16 h-16 rounded-3xl bg-blue-500/10 text-blue-500 flex items-center justify-center shadow-inner">
                <ScanLine className="w-8 h-8 animate-pulse" />
              </div>

              <div>
                <h4 className="text-base sm:text-lg font-bold">Arraste a foto ou clique para escolher</h4>
                <p className={cn("text-xs sm:text-sm mt-1 max-w-md", darkMode ? "text-gray-400" : "text-gray-500")}>
                  Suporta fotos de prontuários em papel, guias do CROSS/SUS, laudos de exames, impressos ou manuscritos.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-2 transition-all shadow-md shadow-blue-500/20 active:scale-95"
                >
                  <UploadCloud className="w-4 h-4" />
                  Selecionar Arquivo
                </button>

                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className={cn(
                    "px-4 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all active:scale-95",
                    darkMode 
                      ? "bg-white/5 border-white/10 hover:bg-white/10 text-white" 
                      : "bg-white border-gray-200 hover:bg-gray-100 text-gray-700"
                  )}
                >
                  <Camera className="w-4 h-4 text-emerald-500" />
                  Tirar Foto (Câmera)
                </button>
              </div>

              <div className={cn(
                "flex items-center gap-2 text-[11px] font-medium px-3 py-1.5 rounded-full border",
                darkMode ? "bg-white/5 border-white/5 text-gray-400" : "bg-white border-gray-200 text-gray-500"
              )}>
                <ClipboardPaste className="w-3.5 h-3.5 text-indigo-400" />
                Dica: Você também pode colar uma imagem com <kbd className="px-1.5 py-0.5 rounded bg-black/20 font-mono text-[10px]">Ctrl+V</kbd>
              </div>
            </div>
          )}

          {/* Processing / Result View */}
          {selectedImage && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* Left: Image preview with scan overlay */}
                <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-white/10 bg-black/40 flex flex-col items-center justify-center min-h-[220px] max-h-[360px] group">
                  <img 
                    src={selectedImage} 
                    alt="Documento médico" 
                    className={cn(
                      "w-full h-full object-contain max-h-[340px] transition-all",
                      isProcessing ? "opacity-60 filter blur-[0.5px]" : "opacity-100"
                    )}
                  />

                  {/* Optical scanning radar line */}
                  {isProcessing && (
                    <div className="absolute inset-0 pointer-events-none flex flex-col justify-center overflow-hidden">
                      <div className="w-full h-1 bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_15px_#22d3ee] animate-bounce" />
                      <div className="absolute inset-0 bg-cyan-500/10 animate-pulse" />
                    </div>
                  )}

                  {/* Reset / Rescan button */}
                  <div className="absolute top-2 right-2 flex gap-1.5">
                    <button
                      type="button"
                      onClick={handleReset}
                      className="p-1.5 rounded-lg bg-black/70 hover:bg-black/90 text-white backdrop-blur-sm transition-colors text-xs flex items-center gap-1 shadow-lg"
                      title="Trocar imagem"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span className="text-[10px] pr-1">Trocar</span>
                    </button>
                  </div>
                </div>

                {/* Right: Status & Extraction Output */}
                <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
                  {/* Processing Status */}
                  {isProcessing && (
                    <div className={cn(
                      "p-6 rounded-2xl border flex flex-col items-center justify-center text-center gap-3 min-h-[220px]",
                      darkMode ? "bg-white/[0.02] border-white/10" : "bg-blue-50/50 border-blue-100"
                    )}>
                      <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
                      <div>
                        <h4 className="font-bold text-sm">Decodificando Documento</h4>
                        <p className={cn("text-xs mt-1 transition-all", darkMode ? "text-gray-400" : "text-gray-600")}>
                          {progressStep}
                        </p>
                      </div>
                      <div className="w-full max-w-xs bg-gray-200 dark:bg-white/10 h-1.5 rounded-full overflow-hidden mt-2">
                        <div className="bg-blue-500 h-full w-2/3 animate-pulse rounded-full" />
                      </div>
                    </div>
                  )}

                  {/* Error state */}
                  {errorMessage && !isProcessing && (
                    <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 space-y-2">
                      <div className="flex items-center gap-2 font-bold text-sm">
                        <AlertCircle className="w-4 h-4" />
                        Erro na leitura
                      </div>
                      <p className="text-xs">{errorMessage}</p>
                      <button
                        type="button"
                        onClick={() => extractDataFromBase64(selectedImage, mimeType)}
                        className="text-xs font-bold underline hover:text-red-400 pt-1"
                      >
                        Tentar novamente
                      </button>
                    </div>
                  )}

                  {/* Extracted Data Card */}
                  {extractedData && !isProcessing && (
                    <div className={cn(
                      "p-4 rounded-2xl border space-y-3 shadow-sm",
                      darkMode ? "bg-white/[0.03] border-white/10" : "bg-white border-gray-100"
                    )}>
                      <div className="flex items-center justify-between border-b pb-2 dark:border-white/10 border-gray-100">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          <span className="text-xs font-bold uppercase tracking-wider text-emerald-500">Dados Extraídos</span>
                        </div>
                        {extractedData.confidenceScore !== undefined && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400">
                            Precisão: {extractedData.confidenceScore}%
                          </span>
                        )}
                      </div>

                      {extractedData.detectedTextSummary && (
                        <div className={cn("p-2.5 rounded-xl text-xs italic", darkMode ? "bg-white/5 text-gray-300" : "bg-gray-50 text-gray-600")}>
                          "{extractedData.detectedTextSummary}"
                        </div>
                      )}

                      {/* Fields grid */}
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className={cn("p-2.5 rounded-xl border", darkMode ? "bg-black/30 border-white/5" : "bg-gray-50 border-gray-100")}>
                          <span className="text-[9px] font-bold text-gray-400 uppercase block">Paciente / Idade</span>
                          <span className="font-bold text-blue-500">{extractedData.patientName || 'Não identificado'}</span>
                          {extractedData.patientAge && <span className="text-gray-400 block text-[10px]">{extractedData.patientAge}</span>}
                        </div>

                        <div className={cn("p-2.5 rounded-xl border", darkMode ? "bg-black/30 border-white/5" : "bg-gray-50 border-gray-100")}>
                          <span className="text-[9px] font-bold text-gray-400 uppercase block">Diagnóstico</span>
                          <span className="font-bold text-amber-500 line-clamp-1">{extractedData.diagnosis || 'Não identificado'}</span>
                          {extractedData.specialty && <span className="text-gray-400 block text-[10px]">{extractedData.specialty}</span>}
                        </div>

                        <div className={cn("p-2.5 rounded-xl border", darkMode ? "bg-black/30 border-white/5" : "bg-gray-50 border-gray-100")}>
                          <span className="text-[9px] font-bold text-gray-400 uppercase block">Origem & Destino</span>
                          <span className="font-medium text-[11px] block">{extractedData.origin || 'Origem não detectada'}</span>
                          <span className="text-emerald-400 text-[11px] block font-semibold">↳ {extractedData.destination || 'Destino pendente'}</span>
                        </div>

                        <div className={cn("p-2.5 rounded-xl border", darkMode ? "bg-black/30 border-white/5" : "bg-gray-50 border-gray-100")}>
                          <span className="text-[9px] font-bold text-gray-400 uppercase block mb-1">Tipo & Transporte</span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setExtractedData(prev => prev ? ({
                                  ...prev,
                                  recordType: prev.recordType === 'Transferência' ? 'Contrarreferência' : 'Transferência'
                                }) : null);
                              }}
                              className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 text-[10px] font-bold uppercase hover:bg-blue-500/30 transition-colors"
                              title="Clique para alternar tipo"
                            >
                              {extractedData.recordType || 'Transferência'} ⇄
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setExtractedData(prev => prev ? ({
                                  ...prev,
                                  ambulanceType: prev.ambulanceType === 'USA' ? 'BASICA' : 'USA'
                                }) : null);
                              }}
                              className={cn(
                                "px-2 py-0.5 rounded text-[10px] font-black uppercase transition-all shadow-sm active:scale-95",
                                extractedData.ambulanceType === 'USA' 
                                  ? "bg-red-500 text-white hover:bg-red-600" 
                                  : "bg-emerald-600 text-white hover:bg-emerald-700"
                              )}
                              title="Clique para alternar entre BÁSICA e USA"
                            >
                              🚑 {extractedData.ambulanceType === 'USA' ? 'USA' : 'BASICA'}
                            </button>
                          </div>
                          {extractedData.residentMunicipality && (
                            <span className="text-gray-400 block text-[10px] mt-1.5">Município: {extractedData.residentMunicipality}</span>
                          )}
                        </div>
                      </div>

                      {/* Clinical Extra Details (Allergies, Medications, Comorbidities) */}
                      {(extractedData.allergies || extractedData.chronicDiseases || extractedData.routineMedications) && (
                        <div className={cn("p-2 rounded-xl text-[11px] space-y-1", darkMode ? "bg-amber-500/5 text-amber-300" : "bg-amber-50 text-amber-800")}>
                          {extractedData.allergies && (
                            <p><strong>Alergias:</strong> {extractedData.allergies}</p>
                          )}
                          {extractedData.chronicDiseases && (
                            <p><strong>Doenças Crônicas:</strong> {extractedData.chronicDiseases}</p>
                          )}
                          {extractedData.routineMedications && (
                            <p><strong>Medicações:</strong> {extractedData.routineMedications}</p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className={cn(
          "p-4 border-t flex items-center justify-between transition-colors",
          darkMode ? "bg-white/[0.02] border-white/10" : "bg-gray-50 border-gray-100"
        )}>
          <button
            type="button"
            onClick={onClose}
            className={cn(
              "px-4 py-2 rounded-xl text-xs font-bold transition-colors",
              darkMode ? "hover:bg-white/10 text-gray-400" : "hover:bg-gray-200 text-gray-600"
            )}
          >
            Cancelar
          </button>

          {extractedData && (
            <button
              type="button"
              onClick={handleApply}
              className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-2 transition-all shadow-lg shadow-blue-500/20 active:scale-95"
            >
              <CheckCircle2 className="w-4 h-4" />
              Preencher Formulário Automaticamente
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
};
