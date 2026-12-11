export type AmbulanceType = 'BASICA' | 'USA';

export type TransferStatus = 'Pendente' | 'Equipe de suporte' | 'Em Trânsito' | 'Exame' | 'Concluído' | 'Cancelado' | 'Evadiu-se' | 'Assinou termo' | 'Recusou-se' | 'Transportado pela Equipe de Suporte';

export type RecordType = 'Transferência' | 'Contrarreferência';

export type CancellationReason = 'Evasão do Paciente' | 'Recusa do Paciente' | 'Alta a Termo' | 'Outro';

export interface VitalSigns {
  temperature?: string; // T (°C)
  heartRate?: string; // FC (bpm)
  respiratoryRate?: string; // FR (irpm)
  bloodPressure?: string; // PA (mmHg, ex: 120/80)
  bloodGlucose?: string; // Glicemia (mg/dL)
  weight?: string; // Peso (kg)
  height?: string; // Altura (cm ou m)
  oxygenSaturation?: string; // SatO2 (%)
  bmi?: number; // IMC Calculado
  bmiClassification?: string; // Classificação (Eutrofia, Sobrepeso, etc.)
}

export interface NursingCareItem {
  id: string;
  title: string;
  description?: string;
  category?: 'Monitorização' | 'Acesso & Medicamentos' | 'Posicionamento & Vias Aéreas' | 'Precauções & Segurança' | 'Geral';
  priority?: 'Alta' | 'Média' | 'Baixa';
  isCompleted?: boolean;
}

export interface PatientTransfer {
  id: string;
  recordType: RecordType;
  patientName: string;
  residentMunicipality: string;
  diagnosis: string;
  specialty: string;
  ambulanceType: AmbulanceType;
  origin: string;
  destination: string;
  status: TransferStatus;
  
  // Time tracking
  departureTime?: string; // ISO String
  arrivalTimeAtDestination?: string; // ISO String
  returnTimeAtBase?: string; // ISO String
  
  // Exam clearance
  professionalClearance?: {
    name: string;
    timestamp: string;
  };
  
  // Receiving unit info
  receivingProfessional?: {
    name: string;
    role: string;
    timestamp: string;
  };
  
  // Cancellation details
  cancellationReason?: CancellationReason;
  cancellationNotes?: string;

  createdAt: string;
  
  // Detailed clinical fields
  patientAge?: string;
  medicalNotes?: string;
  emergencyContact?: string;
  allergies?: string;
  chronicDiseases?: string;
  routineMedications?: string;

  // SSVV & Biometry
  vitalSigns?: VitalSigns;

  // Nursing Conducts & Care Plan
  nursingCare?: NursingCareItem[];
  nursingNotes?: string;
}

