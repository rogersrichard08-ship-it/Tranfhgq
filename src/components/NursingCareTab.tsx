import React, { useState, useEffect } from 'react';
import { 
  Stethoscope, 
  Sparkles, 
  CheckCircle2, 
  Circle, 
  Plus, 
  Trash2, 
  AlertCircle, 
  ShieldAlert, 
  Activity, 
  Pill, 
  Wind, 
  Layers,
  RefreshCw,
  FileText,
  UserCheck,
  Check
} from 'lucide-react';
import { cn } from '../lib/utils';
import { NursingCareItem, VitalSigns } from '../types';
import { getProtocolsByDiagnosis } from '../lib/clinicalUtils';

interface NursingCareTabProps {
  diagnosis: string;
  ambulanceType?: string;
  nursingCare: NursingCareItem[];
  nursingNotes?: string;
  vitalSigns?: VitalSigns;
  patientAge?: string;
  medicalNotes?: string;
  onChangeCare: (items: NursingCareItem[]) => void;
  onChangeNotes: (notes: string) => void;
  darkMode: boolean;
  isReadOnly?: boolean;
}

export const NursingCareTab: React.FC<NursingCareTabProps> = ({
  diagnosis,
  ambulanceType = 'BASICA',
  nursingCare,
  nursingNotes = '',
  vitalSigns,
  patientAge,
  medicalNotes,
  onChangeCare,
  onChangeNotes,
  darkMode,
  isReadOnly = false
}) => {
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<NursingCareItem['category']>('Monitorização');
  const [newPriority, setNewPriority] = useState<NursingCareItem['priority']>('Alta');
  const [isAddingCustom, setIsAddingCustom] = useState(false);

  // Auto-seed protocols if nursingCare is empty and diagnosis is filled
  useEffect(() => {
    if ((!nursingCare || nursingCare.length === 0) && diagnosis && diagnosis.trim().length > 1) {
      const suggested = getProtocolsByDiagnosis(diagnosis, ambulanceType === 'USA');
      onChangeCare(suggested);
    }
  }, [diagnosis, ambulanceType]);

  const handleToggleItem = (id: string) => {
    if (isReadOnly) return;
    const updated = nursingCare.map(item => 
      item.id === id ? { ...item, isCompleted: !item.isCompleted } : item
    );
    onChangeCare(updated);
  };

  const handleDeleteItem = (id: string) => {
    if (isReadOnly) return;
    const updated = nursingCare.filter(item => item.id !== id);
    onChangeCare(updated);
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const newItem: NursingCareItem = {
      id: `custom-${Date.now()}`,
      title: newTitle.trim(),
      category: newCategory,
      priority: newPriority,
      isCompleted: false
    };

    onChangeCare([...nursingCare, newItem]);
    setNewTitle('');
    setIsAddingCustom(false);
  };

  const handleApplyClinicalProtocol = () => {
    const defaultCare = getProtocolsByDiagnosis(diagnosis || 'Geral', ambulanceType === 'USA');
    onChangeCare(defaultCare);
  };

  const handleGenerateAINursingCare = async () => {
    if (!diagnosis) {
      setAiError('Informe o diagnóstico primeiro para gerar as condutas.');
      return;
    }

    setIsGeneratingAI(true);
    setAiError(null);

    try {
      const response = await fetch('/api/generate-nursing-care', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          diagnosis,
          patientAge,
          ambulanceType,
          medicalNotes,
          vitalSigns
        })
      });

      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Falha ao obter condutas da IA.');
      }

      if (result.data?.careItems && Array.isArray(result.data.careItems)) {
        const mappedItems: NursingCareItem[] = result.data.careItems.map((item: any, idx: number) => ({
          id: `ai-${Date.now()}-${idx}`,
          title: item.title || 'Conduta de enfermagem',
          description: item.description || '',
          category: item.category || 'Geral',
          priority: item.priority || 'Alta',
          isCompleted: false
        }));

        onChangeCare(mappedItems);

        if (result.data.nursingSummary && !nursingNotes) {
          onChangeNotes(`[Diretriz de Transporte]: ${result.data.nursingSummary}`);
        }
      }
    } catch (err: any) {
      console.warn('Erro ao gerar com IA, aplicando protocolo clínico local:', err);
      setAiError('IA indisponível no momento. Protocolo clínico de evidência aplicado.');
      handleApplyClinicalProtocol();
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const getCategoryIcon = (category?: string) => {
    switch (category) {
      case 'Monitorização': return <Activity className="w-3.5 h-3.5 text-blue-500" />;
      case 'Acesso & Medicamentos': return <Pill className="w-3.5 h-3.5 text-purple-500" />;
      case 'Posicionamento & Vias Aéreas': return <Wind className="w-3.5 h-3.5 text-cyan-500" />;
      case 'Precauções & Segurança': return <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />;
      default: return <Layers className="w-3.5 h-3.5 text-emerald-500" />;
    }
  };

  const completedCount = nursingCare.filter(i => i.isCompleted).length;
  const totalCount = nursingCare.length;

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Header with Diagnostic Context */}
      <div className={cn(
        "p-4 rounded-3xl border transition-all space-y-3",
        darkMode ? "bg-white/[0.02] border-white/10" : "bg-white border-gray-100 shadow-sm"
      )}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-xl bg-purple-500/10 text-purple-500">
                <Stethoscope className="w-4 h-4" />
              </span>
              <h4 className="text-xs font-bold uppercase tracking-wider">
                Condutas de Enfermagem Baseadas no Diagnóstico
              </h4>
            </div>
            <p className={cn("text-xs mt-1 font-medium", darkMode ? "text-gray-400" : "text-gray-600")}>
              Diagnóstico Alvo: <strong className="text-blue-500">{diagnosis || 'Não informado'}</strong> 
              {ambulanceType && <span className="ml-2 text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400">Transporte {ambulanceType}</span>}
            </p>
          </div>

          {!isReadOnly && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleGenerateAINursingCare}
                disabled={isGeneratingAI || !diagnosis}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm active:scale-95",
                  darkMode 
                    ? "bg-purple-600 hover:bg-purple-500 text-white" 
                    : "bg-purple-600 hover:bg-purple-700 text-white"
                )}
                title="Personalizar condutas para este diagnóstico via IA"
              >
                {isGeneratingAI ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{isGeneratingAI ? 'Gerando...' : 'Sugerir com IA'}</span>
              </button>

              <button
                type="button"
                onClick={handleApplyClinicalProtocol}
                className={cn(
                  "px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all",
                  darkMode 
                    ? "bg-white/5 border-white/10 text-gray-300 hover:bg-white/10" 
                    : "bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100"
                )}
                title="Recarregar protocolo padrão do diagnóstico"
              >
                Protocolo SUS
              </button>
            </div>
          )}
        </div>

        {/* Progress Bar of Completed Conducts */}
        {totalCount > 0 && (
          <div className="pt-2 border-t dark:border-white/5 border-gray-100">
            <div className="flex items-center justify-between text-[10px] font-bold mb-1.5">
              <span className="text-gray-400 uppercase tracking-wider">Ações Executadas / Checadas</span>
              <span className={cn(completedCount === totalCount ? "text-emerald-500" : "text-blue-500")}>
                {completedCount} de {totalCount} concluídas ({totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0}%)
              </span>
            </div>
            <div className={cn("h-1.5 rounded-full overflow-hidden", darkMode ? "bg-white/5" : "bg-gray-100")}>
              <div 
                className="h-full bg-emerald-500 transition-all duration-300 rounded-full"
                style={{ width: `${totalCount > 0 ? (completedCount / totalCount) * 100 : 0}%` }}
              />
            </div>
          </div>
        )}

        {aiError && (
          <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{aiError}</span>
          </div>
        )}
      </div>

      {/* Nursing Care Items List */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
            Checklist de Cuidados e Precauções
          </span>
          {!isReadOnly && (
            <button
              type="button"
              onClick={() => setIsAddingCustom(!isAddingCustom)}
              className="text-xs font-bold text-blue-500 hover:text-blue-400 flex items-center gap-1 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar Conduta</span>
            </button>
          )}
        </div>

        {/* Add Custom Care Form */}
        {isAddingCustom && !isReadOnly && (
          <form onSubmit={handleAddCustom} className={cn(
            "p-3.5 rounded-2xl border space-y-3 animate-in slide-in-from-top-2 duration-200",
            darkMode ? "bg-blue-950/20 border-blue-900/30" : "bg-blue-50/70 border-blue-200"
          )}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-blue-500 uppercase">Nova Conduta de Enfermagem</span>
              <button 
                type="button" 
                onClick={() => setIsAddingCustom(false)}
                className="text-xs text-gray-400 hover:text-gray-600"
              >
                Fechar
              </button>
            </div>

            <input
              type="text"
              required
              autoFocus
              placeholder="Ex: Instalar oxigenoterapia a 3L/min em cateter nasal..."
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className={cn(
                "w-full px-3 py-2 rounded-xl text-xs border focus:outline-none focus:ring-1 focus:ring-blue-500",
                darkMode ? "bg-black/50 border-white/10 text-white" : "bg-white border-gray-200 text-gray-900"
              )}
            />

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[9px] font-bold text-gray-400 uppercase mb-1">Categoria</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as any)}
                  className={cn(
                    "w-full px-2 py-1.5 rounded-lg text-xs border focus:outline-none",
                    darkMode ? "bg-black/50 border-white/10 text-white" : "bg-white border-gray-200 text-gray-900"
                  )}
                >
                  <option value="Monitorização">Monitorização</option>
                  <option value="Acesso & Medicamentos">Acesso & Medicamentos</option>
                  <option value="Posicionamento & Vias Aéreas">Posicionamento & Vias Aéreas</option>
                  <option value="Precauções & Segurança">Precauções & Segurança</option>
                  <option value="Geral">Geral</option>
                </select>
              </div>

              <div>
                <label className="block text-[9px] font-bold text-gray-400 uppercase mb-1">Prioridade</label>
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as any)}
                  className={cn(
                    "w-full px-2 py-1.5 rounded-lg text-xs border focus:outline-none",
                    darkMode ? "bg-black/50 border-white/10 text-white" : "bg-white border-gray-200 text-gray-900"
                  )}
                >
                  <option value="Alta">Alta</option>
                  <option value="Média">Média</option>
                  <option value="Baixa">Baixa</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all shadow-md shadow-blue-600/20"
            >
              Confirmar e Adicionar
            </button>
          </form>
        )}

        {/* List of items */}
        <div className="space-y-2">
          {nursingCare.map((item) => (
            <div
              key={item.id}
              onClick={() => handleToggleItem(item.id)}
              className={cn(
                "p-3 rounded-2xl border transition-all flex items-start justify-between gap-3 group",
                !isReadOnly && "cursor-pointer hover:scale-[1.005]",
                item.isCompleted
                  ? (darkMode ? "bg-emerald-950/15 border-emerald-900/30 text-gray-300 opacity-90" : "bg-emerald-50/70 border-emerald-200 text-gray-700")
                  : (darkMode ? "bg-white/[0.03] border-white/5 hover:border-white/15" : "bg-gray-50/80 border-gray-200/80 hover:border-gray-300")
              )}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <button
                  type="button"
                  disabled={isReadOnly}
                  className="mt-0.5 shrink-0 transition-transform active:scale-90"
                >
                  {item.isCompleted ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 fill-emerald-500/20" />
                  ) : (
                    <Circle className="w-4 h-4 text-gray-400 group-hover:text-blue-500" />
                  )}
                </button>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <span className={cn(
                      "text-xs font-bold leading-tight",
                      item.isCompleted && "line-through text-gray-400"
                    )}>
                      {item.title}
                    </span>

                    {/* Priority Badge */}
                    <span className={cn(
                      "text-[8px] font-black uppercase px-1.5 py-0.2 rounded shrink-0",
                      item.priority === 'Alta' ? "bg-red-500/15 text-red-500" :
                      item.priority === 'Média' ? "bg-amber-500/15 text-amber-500" :
                      "bg-blue-500/15 text-blue-400"
                    )}>
                      {item.priority || 'Normal'}
                    </span>
                  </div>

                  {item.description && (
                    <p className={cn(
                      "text-[11px] leading-relaxed",
                      darkMode ? "text-gray-400" : "text-gray-600"
                    )}>
                      {item.description}
                    </p>
                  )}

                  <div className="flex items-center gap-1 text-[9px] text-gray-400 mt-1.5 font-medium">
                    {getCategoryIcon(item.category)}
                    <span>{item.category || 'Geral'}</span>
                  </div>
                </div>
              </div>

              {!isReadOnly && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteItem(item.id);
                  }}
                  className="opacity-75 sm:opacity-40 sm:group-hover:opacity-100 p-1 text-red-400 hover:text-red-500 transition-all shrink-0 cursor-pointer"
                  title="Remover conduta"
                  aria-label="Remover conduta"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}

          {nursingCare.length === 0 && (
            <div className={cn(
              "p-6 rounded-2xl border border-dashed text-center space-y-2",
              darkMode ? "border-white/10 text-gray-500" : "border-gray-200 text-gray-400"
            )}>
              <FileText className="w-6 h-6 mx-auto opacity-60" />
              <p className="text-xs font-medium">Nenhuma conduta de enfermagem cadastrada ainda.</p>
              <p className="text-[10px]">Preencha o diagnóstico ou clique em "Sugerir com IA" para gerar os cuidados específicos.</p>
            </div>
          )}
        </div>
      </div>

      {/* Nursing Observations / Relatório de Enfermagem */}
      <div className={cn(
        "p-4 rounded-3xl border space-y-2 shadow-sm",
        darkMode ? "bg-white/[0.02] border-white/10" : "bg-white border-gray-100"
      )}>
        <label className="flex items-center gap-1.5 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
          <FileText className="w-3.5 h-3.5 text-purple-500" />
          <span>Observações & Relatório de Enfermagem do Transporte</span>
        </label>
        <textarea
          rows={3}
          disabled={isReadOnly}
          value={nursingNotes}
          onChange={(e) => onChangeNotes(e.target.value)}
          placeholder="Registre intercorrências, estado do paciente no embarque/desembarque, dispositivos instalados, débitos e condutas realizadas na ambulância..."
          className={cn(
            "w-full px-3 py-2.5 rounded-2xl border text-xs resize-none focus:ring-1 focus:ring-purple-500 focus:outline-none transition-colors",
            darkMode ? "bg-black/40 border-white/10 text-white placeholder:text-gray-600" : "bg-gray-50 border-gray-200 text-gray-900 placeholder:text-gray-400"
          )}
        />
      </div>
    </div>
  );
};
