import { NursingCareItem, VitalSigns } from '../types';

export interface BMIResult {
  bmi: number;
  classification: string;
  categoryKey: 'underweight' | 'normal' | 'overweight' | 'obese1' | 'obese2' | 'obese3';
  colorClasses: {
    badgeBg: string;
    badgeText: string;
    border: string;
  };
}

/**
 * Calculates BMI (Índice de Massa Corporal) from weight and height.
 * Handles height in meters (e.g. 1.75) or centimeters (e.g. 175), and cleans text like "75 kg", "1,75 m".
 */
export function calculateBMI(weightInput?: string | number, heightInput?: string | number): BMIResult | null {
  if (!weightInput || !heightInput) return null;

  const cleanWeightStr = String(weightInput).replace(',', '.').replace(/[^\d.]/g, '');
  const cleanHeightStr = String(heightInput).replace(',', '.').replace(/[^\d.]/g, '');

  const weight = parseFloat(cleanWeightStr);
  let height = parseFloat(cleanHeightStr);

  if (isNaN(weight) || isNaN(height) || weight <= 0 || height <= 0) return null;

  // Convert centimeters to meters if > 3 (e.g. 170 cm -> 1.70 m)
  if (height > 3) {
    height = height / 100;
  }

  if (height <= 0.3 || height > 2.5 || weight < 1 || weight > 500) {
    return null;
  }

  const bmi = Number((weight / (height * height)).toFixed(1));

  let classification = 'Eutrofia (Peso Normal)';
  let categoryKey: BMIResult['categoryKey'] = 'normal';
  let colorClasses = {
    badgeBg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    badgeText: 'text-emerald-600 dark:text-emerald-400',
    border: 'border-emerald-500/30'
  };

  if (bmi < 18.5) {
    classification = 'Baixo Peso (Desnutrição/Magreza)';
    categoryKey = 'underweight';
    colorClasses = {
      badgeBg: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
      badgeText: 'text-amber-600 dark:text-amber-400',
      border: 'border-amber-500/30'
    };
  } else if (bmi >= 18.5 && bmi < 25.0) {
    classification = 'Eutrofia (Peso Adequado)';
    categoryKey = 'normal';
    colorClasses = {
      badgeBg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
      badgeText: 'text-emerald-600 dark:text-emerald-400',
      border: 'border-emerald-500/30'
    };
  } else if (bmi >= 25.0 && bmi < 30.0) {
    classification = 'Sobrepeso (Pré-obesidade)';
    categoryKey = 'overweight';
    colorClasses = {
      badgeBg: 'bg-yellow-500/15 text-yellow-600 dark:text-yellow-400',
      badgeText: 'text-yellow-600 dark:text-yellow-400',
      border: 'border-yellow-500/30'
    };
  } else if (bmi >= 30.0 && bmi < 35.0) {
    classification = 'Obesidade Grau I';
    categoryKey = 'obese1';
    colorClasses = {
      badgeBg: 'bg-orange-500/15 text-orange-600 dark:text-orange-400',
      badgeText: 'text-orange-600 dark:text-orange-400',
      border: 'border-orange-500/30'
    };
  } else if (bmi >= 35.0 && bmi < 40.0) {
    classification = 'Obesidade Grau II (Severa)';
    categoryKey = 'obese2';
    colorClasses = {
      badgeBg: 'bg-red-500/15 text-red-600 dark:text-red-400',
      badgeText: 'text-red-600 dark:text-red-400',
      border: 'border-red-500/30'
    };
  } else {
    classification = 'Obesidade Grau III (Mórbida)';
    categoryKey = 'obese3';
    colorClasses = {
      badgeBg: 'bg-purple-500/15 text-purple-600 dark:text-purple-400',
      badgeText: 'text-purple-600 dark:text-purple-400',
      border: 'border-purple-500/30'
    };
  }

  return {
    bmi,
    classification,
    categoryKey,
    colorClasses
  };
}

/**
 * Diagnostic-based clinical protocols for nursing care in patient transport (SUS/SAMU/COFEN)
 */
export function getProtocolsByDiagnosis(diagnosisStr: string, isUSA: boolean = false): NursingCareItem[] {
  const diag = (diagnosisStr || '').toLowerCase();

  // 1. IAM / Síndrome Coronariana Aguda / Dor Torácica / Angina
  if (diag.includes('iam') || diag.includes('infarto') || diag.includes('coronar') || diag.includes('angina') || diag.includes('dor toracica') || diag.includes('dor torácica') || diag.includes('isquem')) {
    return [
      {
        id: 'iam-1',
        title: 'Monitorização Cardíaca Contínua (ECG)',
        description: 'Manter monitor multiparâmetro ligado com derivação DII contínua e alarmes de arritmia ativos.',
        category: 'Monitorização',
        priority: 'Alta',
        isCompleted: false,
      },
      {
        id: 'iam-2',
        title: 'Acesso Venoso Periférico Calibroso (18G ou 20G)',
        description: 'Garantir acesso venoso seguro e pérvio em membro superior sem infusão de soluções hipotônicas.',
        category: 'Acesso & Medicamentos',
        priority: 'Alta',
        isCompleted: false,
      },
      {
        id: 'iam-3',
        title: 'Oxigenoterapia se SatO2 < 90% ou Desconforto',
        description: 'Manter cateter nasal de O2 a 2-3 L/min se dessaturação; evitar hiperóxia desnecessária.',
        category: 'Posicionamento & Vias Aéreas',
        priority: 'Média',
        isCompleted: false,
      },
      {
        id: 'iam-4',
        title: 'Posicionamento em Decúbito Elevado (Fowler 30°-45°)',
        description: 'Favorece o retorno venoso e reduz sobrecarga cardíaca durante o trânsito.',
        category: 'Posicionamento & Vias Aéreas',
        priority: 'Alta',
        isCompleted: false,
      },
      {
        id: 'iam-5',
        title: 'Disponibilidade Imediata de Desfibrilador (DEA/Cardioversor)',
        description: 'Verificar pás, gel condutor e bateria do cardioversor prontos para uso em caso de PCR/TV/FV.',
        category: 'Precauções & Segurança',
        priority: 'Alta',
        isCompleted: false,
      },
      {
        id: 'iam-6',
        title: 'Checagem Rítmica de PA e Escala de Dor (EVA)',
        description: 'Aferir pressão arterial a cada 10-15 minutos e reavaliar dor retroesternal.',
        category: 'Monitorização',
        priority: 'Média',
        isCompleted: false,
      }
    ];
  }

  // 2. AVC / Acidente Vascular Cerebral / Déficit Motor / AIT
  if (diag.includes('avc') || diag.includes('isquêmico') || diag.includes('isquemico') || diag.includes('hemorrag') || diag.includes('derrame') || diag.includes('ait') || diag.includes('deficit')) {
    return [
      {
        id: 'avc-1',
        title: 'Avaliação da Escala de Coma de Glasgow & Pupilas',
        description: 'Checar fotorreatividade pupilar e nível de consciência a cada 15 minutos de viagem.',
        category: 'Monitorização',
        priority: 'Alta',
        isCompleted: false,
      },
      {
        id: 'avc-2',
        title: 'Glicemia Capilar Imediata & Controle',
        description: 'Descartar hipoglicemia imitadora de AVC; manter glicemia entre 140-180 mg/dL.',
        category: 'Monitorização',
        priority: 'Alta',
        isCompleted: false,
      },
      {
        id: 'avc-3',
        title: 'Cabeceira Elevada a 30° e Alinhamento Cefálico',
        description: 'Otimiza o fluxo de drenagem venosa jugular e reduz risco de hipertensão intracraniana.',
        category: 'Posicionamento & Vias Aéreas',
        priority: 'Alta',
        isCompleted: false,
      },
      {
        id: 'avc-4',
        title: 'Vigilância Rígida da Pressão Arterial (PA)',
        description: 'Evitar quedas bruscas de PA que comprometem a área de penumbra isquêmica; avisar médico se PAS > 220 ou PAD > 120.',
        category: 'Monitorização',
        priority: 'Alta',
        isCompleted: false,
      },
      {
        id: 'avc-5',
        title: 'Manter Jejum Absoluto & Prevenção de Broncoaspiração',
        description: 'Paciente com risco de disfagia; manter aspirador de secreções conectado e testado.',
        category: 'Precauções & Segurança',
        priority: 'Alta',
        isCompleted: false,
      }
    ];
  }

  // 3. Sepse / Choque Séptico / Infecção Grave / Foco Pulmonar / Urinário
  if (diag.includes('sepse') || diag.includes('septico') || diag.includes('séptico') || diag.includes('choque') || diag.includes('infecc') || diag.includes('infecç')) {
    return [
      {
        id: 'sepse-1',
        title: 'Controle de Infusão de DVA (Noradrenalina/Vasopressores)',
        description: 'Checar velocidade em bomba de infusão contínua, verificar acesso e prevenir extravasamento.',
        category: 'Acesso & Medicamentos',
        priority: 'Alta',
        isCompleted: false,
      },
      {
        id: 'sepse-2',
        title: 'Aferição Frequente de Temperatura e Manejo Térmico',
        description: 'Vigiar picos febris ou hipotermia (< 36°C); aplicar medidas de conforto térmico.',
        category: 'Monitorização',
        priority: 'Média',
        isCompleted: false,
      },
      {
        id: 'sepse-3',
        title: 'Monitorização de PAM e Perfusão Periférica',
        description: 'Avaliar tempo de enchimento capilar (> 2s), pulsos distais e alvo de PAM >= 65 mmHg.',
        category: 'Monitorização',
        priority: 'Alta',
        isCompleted: false,
      },
      {
        id: 'sepse-4',
        title: 'Controle de Diurese (SVD)',
        description: 'Verificar aspecto e débito da sonda vesical de demora antes e durante a remoção.',
        category: 'Geral',
        priority: 'Média',
        isCompleted: false,
      }
    ];
  }

  // 4. Trauma / Politrauma / Fratura / TCE / FAF / FAB
  if (diag.includes('trauma') || diag.includes('fratura') || diag.includes('tce') || diag.includes('acidente') || diag.includes('queda') || diag.includes('colis') || diag.includes('faf') || diag.includes('fab')) {
    return [
      {
        id: 'trauma-1',
        title: 'Imobilização e Alinhamento em Prancha Rígida / Colar Cervical',
        description: 'Garantir restrição de movimento da coluna (RMC), tirantes bem ajustados e sem pontos de garroteamento.',
        category: 'Precauções & Segurança',
        priority: 'Alta',
        isCompleted: false,
      },
      {
        id: 'trauma-2',
        title: 'Controle de Hemorragias Externas e Curativos Compressivos',
        description: 'Vigiar curativos, torniquetes (se aplicados, checar tempo) e sinais de sangramento ativo.',
        category: 'Precauções & Segurança',
        priority: 'Alta',
        isCompleted: false,
      },
      {
        id: 'trauma-3',
        title: 'Prevenção Ativa da Hipotermia',
        description: 'Aquecimento com manta térmica aluminizada; o frio agrava a coagulopatia no trauma.',
        category: 'Geral',
        priority: 'Alta',
        isCompleted: false,
      },
      {
        id: 'trauma-4',
        title: 'Manutenção de Vias Aéreas e Estabilidade de Cânulas/IOT',
        description: 'Checar fixação da cânula orotraqueal e simetria da expansibilidade torácica.',
        category: 'Posicionamento & Vias Aéreas',
        priority: 'Alta',
        isCompleted: false,
      }
    ];
  }

  // 5. Insuficiência Respiratória / Asma / DPOC / Pneumonia / EAP / Bronquiolite
  if (diag.includes('respirat') || diag.includes('asma') || diag.includes('dpoc') || diag.includes('pneumonia') || diag.includes('dispne') || diag.includes('eap') || diag.includes('edema agudo') || diag.includes('bronqu')) {
    return [
      {
        id: 'resp-1',
        title: 'Otimização da Oxigenoterapia (Alvo SatO2 92-96% ou 88-92% em DPOC)',
        description: 'Ajustar fluxo em máscara com reservatório ou cânula conforme prescrição e gasometria.',
        category: 'Posicionamento & Vias Aéreas',
        priority: 'Alta',
        isCompleted: false,
      },
      {
        id: 'resp-2',
        title: 'Aspiração de Vias Aéreas se Acúmulo de Secreções',
        description: 'Sonda de aspiração traqueal estéril conectada ao vácuo portátil da ambulância.',
        category: 'Posicionamento & Vias Aéreas',
        priority: 'Alta',
        isCompleted: false,
      },
      {
        id: 'resp-3',
        title: 'Posicionamento em Fowler Alto (45°-90°)',
        description: 'Alivia o esforço da musculatura acessória e melhora a mecânica ventilatória.',
        category: 'Posicionamento & Vias Aéreas',
        priority: 'Alta',
        isCompleted: false,
      },
      {
        id: 'resp-4',
        title: 'Ausculta e Frequência Respiratória Contínua',
        description: 'Atenção para estridor, sibilos audíveis ou taquipneia progressiva (> 30 irpm).',
        category: 'Monitorização',
        priority: 'Média',
        isCompleted: false,
      }
    ];
  }

  // 6. Diabetes / Cetoacidose / Hipoglicemia / Crise Hiperglicêmica
  if (diag.includes('diabet') || diag.includes('glicem') || diag.includes('cetoacidose') || diag.includes('hipoglicemia') || diag.includes('dm1') || diag.includes('dm2')) {
    return [
      {
        id: 'dm-1',
        title: 'Controle Seriado de Glicemia Capilar (HGT)',
        description: 'Verificar glicemia antes do embarque e a cada 30-45 minutos de trajeto.',
        category: 'Monitorização',
        priority: 'Alta',
        isCompleted: false,
      },
      {
        id: 'dm-2',
        title: 'Vigilância da Hidratação Venosa e Balanço Hídrico',
        description: 'Manter hidratação conforme prescrito sem interrupção durante o transporte.',
        category: 'Acesso & Medicamentos',
        priority: 'Média',
        isCompleted: false,
      },
      {
        id: 'dm-3',
        title: 'Vigilância de Sinais de Hipoglicemia Aguda',
        description: 'Sudorese fria, tremores, agitação, rebaixamento sensório; dispor de glicose 50% para resgate.',
        category: 'Precauções & Segurança',
        priority: 'Alta',
        isCompleted: false,
      }
    ];
  }

  // 7. Convulsão / Estado de Mal Epiléptico / Epilepsia
  if (diag.includes('convuls') || diag.includes('epilep') || diag.includes('crise comicial')) {
    return [
      {
        id: 'conv-1',
        title: 'Proteção Contra Traumas e Quedas na Maca',
        description: 'Grades elevadas e acolchoadas, cintos de segurança fixados sem restrição violenta.',
        category: 'Precauções & Segurança',
        priority: 'Alta',
        isCompleted: false,
      },
      {
        id: 'conv-2',
        title: 'Manutenção de Vias Aéreas e Lateralização de Cabeça se Vômitos',
        description: 'Evitar aspiração de conteúdo gástrico no período pós-ictal; oxigênio suplementar.',
        category: 'Posicionamento & Vias Aéreas',
        priority: 'Alta',
        isCompleted: false,
      },
      {
        id: 'conv-3',
        title: 'Acesso Venoso Salinizado e Medicações Anticonvulsivantes Prontas',
        description: 'Disponibilidade de Diazepam/Midazolam na maleta de urgência para uso médico se nova crise.',
        category: 'Acesso & Medicamentos',
        priority: 'Alta',
        isCompleted: false,
      }
    ];
  }

  // Default Standard Care Protocol (Geral / Estável ou Indeterminado)
  return [
    {
      id: 'gen-1',
      title: 'Aferição e Registro de SSVV na Saída e Chegada',
      description: 'Checar Pressão Arterial, Frequência Cardíaca, FR, Temperatura, SatO2 e Glicemia Capilar.',
      category: 'Monitorização',
      priority: 'Alta',
      isCompleted: false,
    },
    {
      id: 'gen-2',
      title: 'Fixação e Segurança do Paciente na Maca',
      description: 'Cintos torácico, abdominal e de membros inferiores afivelados; grades laterais erguidas.',
      category: 'Precauções & Segurança',
      priority: 'Alta',
      isCompleted: false,
    },
    {
      id: 'gen-3',
      title: 'Verificação de Acessos Venosos, Sondas e Drenos',
      description: 'Checar permeabilidade, fixação adesiva e posicionamento dos coletores abaixo do nível do leito.',
      category: 'Acesso & Medicamentos',
      priority: 'Alta',
      isCompleted: false,
    },
    {
      id: 'gen-4',
      title: 'Conferência de Documentação e Guia de Encaminhamento',
      description: 'Garantir prontuário, exames de imagem e termo de transferência assinados pelo médico assistente.',
      category: 'Geral',
      priority: 'Média',
      isCompleted: false,
    },
    ...(isUSA ? [
      {
        id: 'usa-1',
        title: 'Checagem de Ventilador Mecânico e Oxigênio Reserva',
        description: 'Verificar pressão do torpedo de O2 (mínimo 100 bar) e bateria do ventilador de transporte.',
        category: 'Posicionamento & Vias Aéreas' as const,
        priority: 'Alta' as const,
        isCompleted: false,
      }
    ] : [])
  ];
}
