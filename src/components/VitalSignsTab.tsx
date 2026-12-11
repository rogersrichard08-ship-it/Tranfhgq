import React, { useMemo } from 'react';
import { 
  HeartPulse, 
  Thermometer, 
  Activity, 
  Wind, 
  Droplets, 
  Scale, 
  Ruler, 
  Info, 
  Gauge,
  Sparkles
} from 'lucide-react';
import { cn } from '../lib/utils';
import { VitalSigns } from '../types';
import { calculateBMI } from '../lib/clinicalUtils';

interface VitalSignsTabProps {
  vitalSigns: VitalSigns;
  onChange: (updated: VitalSigns) => void;
  darkMode: boolean;
  isReadOnly?: boolean;
}

export const VitalSignsTab: React.FC<VitalSignsTabProps> = ({
  vitalSigns,
  onChange,
  darkMode,
  isReadOnly = false
}) => {
  const handleFieldChange = (field: keyof VitalSigns, value: string) => {
    const next = { ...vitalSigns, [field]: value };
    
    // Automatically recalculate BMI when weight or height changes
    const bmiResult = calculateBMI(
      field === 'weight' ? value : vitalSigns.weight,
      field === 'height' ? value : vitalSigns.height
    );

    if (bmiResult) {
      next.bmi = bmiResult.bmi;
      next.bmiClassification = bmiResult.classification;
    } else {
      next.bmi = undefined;
      next.bmiClassification = undefined;
    }

    onChange(next);
  };

  const bmiInfo = useMemo(() => {
    return calculateBMI(vitalSigns.weight, vitalSigns.height);
  }, [vitalSigns.weight, vitalSigns.height]);

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Header Info */}
      <div className={cn(
        "p-3 rounded-2xl border flex items-center justify-between",
        darkMode ? "bg-blue-500/5 border-blue-500/15 text-blue-300" : "bg-blue-50 border-blue-100 text-blue-800"
      )}>
        <div className="flex items-center gap-2">
          <HeartPulse className="w-4 h-4 text-blue-500 shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wider">Monitorização de SSVV & Biometria</span>
        </div>
        <span className="text-[10px] opacity-80">Parâmetros Vitais no Transporte</span>
      </div>

      {/* Primary Vital Signs Grid (T, FC, FR, PA, Glicemia, SatO2) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {/* T - Temperatura */}
        <div className={cn(
          "p-3 rounded-2xl border transition-all",
          darkMode ? "bg-white/[0.03] border-white/10 focus-within:border-amber-500/50" : "bg-gray-50/70 border-gray-200 focus-within:border-amber-500"
        )}>
          <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-500 mb-1.5">
            <Thermometer className="w-3.5 h-3.5" />
            <span>T (Temperatura)</span>
          </label>
          <div className="flex items-center gap-1">
            <input
              type="text"
              name="temperature"
              disabled={isReadOnly}
              value={vitalSigns.temperature || ''}
              onChange={(e) => handleFieldChange('temperature', e.target.value)}
              placeholder="36.5"
              className={cn(
                "w-full bg-transparent text-sm font-semibold focus:outline-none",
                darkMode ? "text-white placeholder:text-gray-600" : "text-gray-900 placeholder:text-gray-400"
              )}
            />
            <span className="text-xs font-bold text-gray-400">°C</span>
          </div>
          <span className="text-[9px] text-gray-400 block mt-1">Ref: 35.5 - 37.5 °C</span>
        </div>

        {/* FC - Frequência Cardíaca */}
        <div className={cn(
          "p-3 rounded-2xl border transition-all",
          darkMode ? "bg-white/[0.03] border-white/10 focus-within:border-red-500/50" : "bg-gray-50/70 border-gray-200 focus-within:border-red-500"
        )}>
          <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-red-500 mb-1.5">
            <Activity className="w-3.5 h-3.5" />
            <span>FC (Frequência Cardíaca)</span>
          </label>
          <div className="flex items-center gap-1">
            <input
              type="text"
              name="heartRate"
              disabled={isReadOnly}
              value={vitalSigns.heartRate || ''}
              onChange={(e) => handleFieldChange('heartRate', e.target.value)}
              placeholder="80"
              className={cn(
                "w-full bg-transparent text-sm font-semibold focus:outline-none",
                darkMode ? "text-white placeholder:text-gray-600" : "text-gray-900 placeholder:text-gray-400"
              )}
            />
            <span className="text-xs font-bold text-gray-400">bpm</span>
          </div>
          <span className="text-[9px] text-gray-400 block mt-1">Ref: 60 - 100 bpm</span>
        </div>

        {/* FR - Frequência Respiratória */}
        <div className={cn(
          "p-3 rounded-2xl border transition-all",
          darkMode ? "bg-white/[0.03] border-white/10 focus-within:border-cyan-500/50" : "bg-gray-50/70 border-gray-200 focus-within:border-cyan-500"
        )}>
          <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-cyan-500 mb-1.5">
            <Wind className="w-3.5 h-3.5" />
            <span>FR (Frequência Resp.)</span>
          </label>
          <div className="flex items-center gap-1">
            <input
              type="text"
              name="respiratoryRate"
              disabled={isReadOnly}
              value={vitalSigns.respiratoryRate || ''}
              onChange={(e) => handleFieldChange('respiratoryRate', e.target.value)}
              placeholder="16"
              className={cn(
                "w-full bg-transparent text-sm font-semibold focus:outline-none",
                darkMode ? "text-white placeholder:text-gray-600" : "text-gray-900 placeholder:text-gray-400"
              )}
            />
            <span className="text-xs font-bold text-gray-400">irpm</span>
          </div>
          <span className="text-[9px] text-gray-400 block mt-1">Ref: 12 - 20 irpm</span>
        </div>

        {/* PA - Pressão Arterial */}
        <div className={cn(
          "p-3 rounded-2xl border transition-all",
          darkMode ? "bg-white/[0.03] border-white/10 focus-within:border-blue-500/50" : "bg-gray-50/70 border-gray-200 focus-within:border-blue-500"
        )}>
          <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-blue-500 mb-1.5">
            <Gauge className="w-3.5 h-3.5" />
            <span>PA (Pressão Arterial)</span>
          </label>
          <div className="flex items-center gap-1">
            <input
              type="text"
              name="bloodPressure"
              disabled={isReadOnly}
              value={vitalSigns.bloodPressure || ''}
              onChange={(e) => handleFieldChange('bloodPressure', e.target.value)}
              placeholder="120/80"
              className={cn(
                "w-full bg-transparent text-sm font-semibold focus:outline-none",
                darkMode ? "text-white placeholder:text-gray-600" : "text-gray-900 placeholder:text-gray-400"
              )}
            />
            <span className="text-xs font-bold text-gray-400">mmHg</span>
          </div>
          <span className="text-[9px] text-gray-400 block mt-1">Ref: 120/80 mmHg</span>
        </div>

        {/* Glicemia Capilar */}
        <div className={cn(
          "p-3 rounded-2xl border transition-all",
          darkMode ? "bg-white/[0.03] border-white/10 focus-within:border-purple-500/50" : "bg-gray-50/70 border-gray-200 focus-within:border-purple-500"
        )}>
          <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-purple-500 mb-1.5">
            <Droplets className="w-3.5 h-3.5" />
            <span>Glicemia (HGT)</span>
          </label>
          <div className="flex items-center gap-1">
            <input
              type="text"
              name="bloodGlucose"
              disabled={isReadOnly}
              value={vitalSigns.bloodGlucose || ''}
              onChange={(e) => handleFieldChange('bloodGlucose', e.target.value)}
              placeholder="100"
              className={cn(
                "w-full bg-transparent text-sm font-semibold focus:outline-none",
                darkMode ? "text-white placeholder:text-gray-600" : "text-gray-900 placeholder:text-gray-400"
              )}
            />
            <span className="text-xs font-bold text-gray-400">mg/dL</span>
          </div>
          <span className="text-[9px] text-gray-400 block mt-1">Ref: 70 - 99 mg/dL</span>
        </div>

        {/* SatO2 - Saturação de Oxigênio */}
        <div className={cn(
          "p-3 rounded-2xl border transition-all",
          darkMode ? "bg-white/[0.03] border-white/10 focus-within:border-emerald-500/50" : "bg-gray-50/70 border-gray-200 focus-within:border-emerald-500"
        )}>
          <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-500 mb-1.5">
            <Wind className="w-3.5 h-3.5" />
            <span>SatO2 (Oxigenação)</span>
          </label>
          <div className="flex items-center gap-1">
            <input
              type="text"
              name="oxygenSaturation"
              disabled={isReadOnly}
              value={vitalSigns.oxygenSaturation || ''}
              onChange={(e) => handleFieldChange('oxygenSaturation', e.target.value)}
              placeholder="98"
              className={cn(
                "w-full bg-transparent text-sm font-semibold focus:outline-none",
                darkMode ? "text-white placeholder:text-gray-600" : "text-gray-900 placeholder:text-gray-400"
              )}
            />
            <span className="text-xs font-bold text-gray-400">%</span>
          </div>
          <span className="text-[9px] text-gray-400 block mt-1">Ref: 95% - 100%</span>
        </div>
      </div>

      {/* Biometry Section (Peso, Altura, IMC Calculado) */}
      <div className={cn(
        "p-4 rounded-3xl border space-y-4 shadow-sm",
        darkMode ? "bg-white/[0.02] border-white/10" : "bg-white border-gray-100"
      )}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-blue-500" />
            <h4 className="text-xs font-bold uppercase tracking-wider">Dados Antropométricos & IMC</h4>
          </div>
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Cálculo Automático</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Peso */}
          <div className={cn(
            "p-3 rounded-2xl border transition-all",
            darkMode ? "bg-black/30 border-white/5 focus-within:border-blue-500/50" : "bg-gray-50 border-gray-200 focus-within:border-blue-500"
          )}>
            <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">
              <Scale className="w-3.5 h-3.5 text-blue-500" />
              <span>Peso Corporal</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                name="weight"
                disabled={isReadOnly}
                value={vitalSigns.weight || ''}
                onChange={(e) => handleFieldChange('weight', e.target.value)}
                placeholder="Ex: 72"
                className={cn(
                  "w-full bg-transparent text-base font-bold focus:outline-none",
                  darkMode ? "text-white placeholder:text-gray-600" : "text-gray-900 placeholder:text-gray-400"
                )}
              />
              <span className="text-xs font-black text-blue-500 uppercase px-2 py-0.5 rounded bg-blue-500/10">kg</span>
            </div>
          </div>

          {/* Altura */}
          <div className={cn(
            "p-3 rounded-2xl border transition-all",
            darkMode ? "bg-black/30 border-white/5 focus-within:border-blue-500/50" : "bg-gray-50 border-gray-200 focus-within:border-blue-500"
          )}>
            <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">
              <Ruler className="w-3.5 h-3.5 text-blue-500" />
              <span>Altura</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                name="height"
                disabled={isReadOnly}
                value={vitalSigns.height || ''}
                onChange={(e) => handleFieldChange('height', e.target.value)}
                placeholder="Ex: 175 ou 1.75"
                className={cn(
                  "w-full bg-transparent text-base font-bold focus:outline-none",
                  darkMode ? "text-white placeholder:text-gray-600" : "text-gray-900 placeholder:text-gray-400"
                )}
              />
              <span className="text-xs font-black text-blue-500 uppercase px-2 py-0.5 rounded bg-blue-500/10">cm / m</span>
            </div>
          </div>
        </div>

        {/* Dynamic IMC Result Display Card */}
        {bmiInfo ? (
          <div className={cn(
            "p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4",
            bmiInfo.colorClasses.border,
            darkMode ? "bg-white/[0.03]" : "bg-gray-50/90"
          )}>
            <div className="flex items-center gap-3">
              <div className={cn(
                "w-12 h-12 rounded-2xl flex flex-col items-center justify-center font-black shadow-sm shrink-0",
                bmiInfo.colorClasses.badgeBg
              )}>
                <span className="text-base leading-none">{bmiInfo.bmi}</span>
                <span className="text-[8px] uppercase tracking-tighter opacity-80">kg/m²</span>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-gray-400">Índice de Massa Corporal (IMC)</span>
                  <span className="text-[9px] px-1.5 py-0.2 rounded font-bold bg-blue-500/10 text-blue-400">Calculado</span>
                </div>
                <h5 className={cn("text-sm font-bold mt-0.5", bmiInfo.colorClasses.badgeText)}>
                  {bmiInfo.classification}
                </h5>
              </div>
            </div>

            {/* BMI Scale Marker */}
            <div className="flex flex-col sm:items-end text-[10px] text-gray-400">
              <span className="font-semibold">Faixa Eutrófica: 18.5 a 24.9</span>
              <span className="text-[9px] opacity-75">Base: Diretrizes OMS / Ministério da Saúde</span>
            </div>
          </div>
        ) : (
          <div className={cn(
            "p-3 rounded-2xl border border-dashed text-center flex items-center justify-center gap-2 text-xs",
            darkMode ? "border-white/10 text-gray-500" : "border-gray-200 text-gray-400"
          )}>
            <Info className="w-4 h-4" />
            <span>Preencha o <strong>Peso (kg)</strong> e a <strong>Altura (cm ou m)</strong> para calcular o IMC automaticamente.</span>
          </div>
        )}
      </div>
    </div>
  );
};
