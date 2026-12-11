/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  MapPin, 
  Clock, 
  User, 
  CheckCircle2, 
  Stethoscope, 
  Ambulance, 
  ArrowRight,
  ClipboardCheck,
  Search,
  History,
  LayoutDashboard,
  ShieldCheck,
  X,
  Navigation,
  Phone,
  FileText,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  BarChart3,
  TrendingUp,
  Activity,
  Users,
  Moon,
  Sun,
  LogOut,
  Lock,
  Edit2,
  Trash2,
  Building2,
  ArrowRightLeft,
  Download,
  Filter,
  AlertTriangle,
  Camera,
  Sparkles,
  ScanLine,
  HeartPulse,
  Scale,
  Gauge,
  Thermometer,
  Wind,
  Droplets,
  Ruler,
  CheckSquare,
  Square,
  Zap
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { DocumentScannerModal, ExtractedTransferData } from './components/DocumentScannerModal';
import { VitalSignsTab } from './components/VitalSignsTab';
import { NursingCareTab } from './components/NursingCareTab';
import { VoiceSearchInput } from './components/VoiceSearchInput';
import { LazyLoadSentinel } from './components/LazyLoadSentinel';
import { SyncStatusBadge, SyncState } from './components/SyncStatusBadge';
import { 
  getCachedTransfers, 
  setCachedTransfers, 
  upsertCachedTransfer, 
  deleteCachedTransfer, 
  getSyncMetadata 
} from './lib/indexedDbCache';
import { calculateBMI, getProtocolsByDiagnosis } from './lib/clinicalUtils';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell, 
  LineChart, 
  Line 
} from 'recharts';
import { format, parseISO, isWithinInterval, startOfDay, endOfDay, subDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from './lib/utils';
import { PatientTransfer, TransferStatus, AmbulanceType, RecordType, CancellationReason, VitalSigns, NursingCareItem } from './types';
import { auth, db, signInWithGoogle } from './lib/firebase';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  setDoc,
  Timestamp,
  orderBy,
  serverTimestamp
} from 'firebase/firestore';
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export default function App() {
  const [darkMode, setDarkMode] = useState(() => {
    try {
      const saved = localStorage.getItem('fluxomed_dark_mode');
      return saved === 'true';
    } catch (e) {
      return false;
    }
  });
  const [editingTransfer, setEditingTransfer] = useState<PatientTransfer | null>(null);
  const [cancellingTransferId, setCancellingTransferId] = useState<string | null>(null);
  const [deletingTransfer, setDeletingTransfer] = useState<PatientTransfer | null>(null);
  const [isDeletingTransfer, setIsDeletingTransfer] = useState(false);
  const [pendingImportData, setPendingImportData] = useState<PatientTransfer[] | null>(null);
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scannerTarget, setScannerTarget] = useState<'new' | 'edit'>('new');

  const showToast = (type: 'success' | 'error', text: string) => {
    setToastMessage({ type, text });
    setTimeout(() => {
      setToastMessage(prev => (prev?.text === text ? null : prev));
    }, 3500);
  };
  
  const [transfers, setTransfers] = useState<PatientTransfer[]>([]);
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  // IndexedDB Cache and Cloud Synchronization State
  const [syncState, setSyncState] = useState<SyncState>('loading_cache');
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  // Lazy Loading Pagination State
  const PAGE_SIZE = 10;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // 1. Instant Cache Load from IndexedDB on startup
  useEffect(() => {
    let isCancelled = false;

    async function loadInstantCache() {
      try {
        const cached = await getCachedTransfers();
        if (!isCancelled && cached && cached.length > 0) {
          setTransfers(cached);
          setSyncState('cached');
          const meta = await getSyncMetadata();
          if (meta?.lastSyncTimestamp) {
            setLastSyncedAt(new Date(meta.lastSyncTimestamp));
          }
        } else {
          // Fallback to localStorage if IndexedDB is not yet seeded
          const saved = localStorage.getItem('fluxomed_transfers');
          if (saved) {
            try {
              const parsed = JSON.parse(saved);
              if (parsed && Array.isArray(parsed) && parsed.length > 0) {
                setTransfers(parsed);
                setSyncState('cached');
                setCachedTransfers(parsed); // seed IndexedDB
              }
            } catch (e) {
              console.error('Failed to parse local transfers:', e);
            }
          }
        }
      } catch (err) {
        console.warn('Error reading from IndexedDB cache on start:', err);
      }
    }

    loadInstantCache();

    return () => {
      isCancelled = true;
    };
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAuthLoading(false);
      if (!u) {
        setSyncState('offline');
        // If not logged in to Firebase, ensure local cache is loaded
        getCachedTransfers().then(cached => {
          if (cached && cached.length > 0) {
            setTransfers(cached);
          } else {
            try {
              const saved = localStorage.getItem('fluxomed_transfers');
              setTransfers(saved ? JSON.parse(saved) : []);
            } catch (e) {
              console.error('Failed to parse transfers:', e);
            }
          }
        });
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;

    setSyncState('syncing');

    const q = query(
      collection(db, 'transfers'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => {
        const docData = doc.data();
        return {
          ...docData,
          id: doc.id,
          // Convert Firebase Timestamps back to ISO strings for the app logic
          createdAt: docData.createdAt instanceof Timestamp ? docData.createdAt.toDate().toISOString() : docData.createdAt,
          updatedAt: docData.updatedAt instanceof Timestamp ? docData.updatedAt.toDate().toISOString() : docData.updatedAt,
          departureTime: docData.departureTime instanceof Timestamp ? docData.departureTime.toDate().toISOString() : docData.departureTime,
          arrivalTimeAtDestination: docData.arrivalTimeAtDestination instanceof Timestamp ? docData.arrivalTimeAtDestination.toDate().toISOString() : docData.arrivalTimeAtDestination,
          returnTimeAtBase: docData.returnTimeAtBase instanceof Timestamp ? docData.returnTimeAtBase.toDate().toISOString() : docData.returnTimeAtBase,
          receivingProfessional: docData.receivingProfessional ? {
            ...docData.receivingProfessional,
            timestamp: docData.receivingProfessional.timestamp instanceof Timestamp ? docData.receivingProfessional.timestamp.toDate().toISOString() : docData.receivingProfessional.timestamp
          } : undefined,
          professionalClearance: docData.professionalClearance ? {
            ...docData.professionalClearance,
            timestamp: docData.professionalClearance.timestamp instanceof Timestamp ? docData.professionalClearance.timestamp.toDate().toISOString() : docData.professionalClearance.timestamp
          } : undefined
        } as unknown as PatientTransfer;
      });

      setTransfers(data);
      setSyncState('synced');
      setLastSyncedAt(new Date());

      // Save to IndexedDB cache in background
      setCachedTransfers(data).catch(err => {
        console.warn('Failed to cache transfers to IndexedDB:', err);
      });
    }, (error) => {
      setSyncState('cached');
      handleFirestoreError(error, OperationType.LIST, 'transfers');
    });

    return () => unsubscribe();
  }, [user]);

  const handleForceRefresh = async () => {
    if (!user) {
      const cached = await getCachedTransfers();
      setTransfers(cached);
      setSyncState('offline');
      return;
    }
    setSyncState('syncing');
    setTimeout(() => {
      setSyncState('synced');
      setLastSyncedAt(new Date());
    }, 600);
  };

  const handleLoadMore = () => {
    if (isLoadingMore) return;
    setIsLoadingMore(true);
    setTimeout(() => {
      setVisibleCount(prev => prev + PAGE_SIZE);
      setIsLoadingMore(false);
    }, 150);
  };
  
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formModalTab, setFormModalTab] = useState<'general' | 'ssvv' | 'nursing'>('general');
  const [editModalTab, setEditModalTab] = useState<'general' | 'ssvv' | 'nursing'>('general');

  const [formDraft, setFormDraft] = useState<Partial<PatientTransfer>>(() => {
    const saved = localStorage.getItem('fluxomed_form_draft');
    try {
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      return {};
    }
  });

  useEffect(() => {
    if (Object.keys(formDraft).length > 0) {
      localStorage.setItem('fluxomed_form_draft', JSON.stringify(formDraft));
    } else {
      localStorage.removeItem('fluxomed_form_draft');
    }
  }, [formDraft]);

  const handleDraftChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormDraft(prev => ({ ...prev, [name]: value }));
  };

  const handleApplyExtractedData = (data: ExtractedTransferData) => {
    let computedVitalSigns: VitalSigns | undefined = data.vitalSigns;
    if (computedVitalSigns && (computedVitalSigns.weight || computedVitalSigns.height)) {
      const bmiRes = calculateBMI(computedVitalSigns.weight, computedVitalSigns.height);
      if (bmiRes) {
        computedVitalSigns = {
          ...computedVitalSigns,
          bmi: bmiRes.bmi,
          bmiClassification: bmiRes.classification
        };
      }
    }

    const diagnosis = data.diagnosis || '';
    const initialProtocols = diagnosis ? getProtocolsByDiagnosis(diagnosis, data.ambulanceType === 'USA') : [];

    if (scannerTarget === 'edit' && editingTransfer) {
      setEditingTransfer(prev => {
        if (!prev) return null;
        return {
          ...prev,
          patientName: data.patientName || prev.patientName,
          patientAge: data.patientAge || prev.patientAge,
          residentMunicipality: data.residentMunicipality || prev.residentMunicipality,
          diagnosis: data.diagnosis || prev.diagnosis,
          specialty: data.specialty || prev.specialty,
          recordType: data.recordType || prev.recordType,
          ambulanceType: data.ambulanceType || prev.ambulanceType,
          origin: data.origin || prev.origin,
          destination: data.destination || prev.destination,
          emergencyContact: data.emergencyContact || prev.emergencyContact,
          medicalNotes: data.medicalNotes 
            ? (prev.medicalNotes ? `${prev.medicalNotes}\n\n[IA Guia]: ${data.medicalNotes}` : data.medicalNotes)
            : prev.medicalNotes,
          allergies: data.allergies || prev.allergies,
          chronicDiseases: data.chronicDiseases || prev.chronicDiseases,
          routineMedications: data.routineMedications || prev.routineMedications,
          vitalSigns: computedVitalSigns || prev.vitalSigns,
          nursingCare: (prev.nursingCare && prev.nursingCare.length > 0) ? prev.nursingCare : initialProtocols
        };
      });
    } else {
      setFormDraft(prev => ({
        ...prev,
        patientName: data.patientName || prev.patientName,
        patientAge: data.patientAge || prev.patientAge,
        residentMunicipality: data.residentMunicipality || prev.residentMunicipality,
        diagnosis: data.diagnosis || prev.diagnosis,
        specialty: data.specialty || prev.specialty,
        recordType: data.recordType || prev.recordType || 'Transferência',
        ambulanceType: data.ambulanceType || prev.ambulanceType || 'BASICA',
        origin: data.origin || prev.origin,
        destination: data.destination || prev.destination,
        emergencyContact: data.emergencyContact || prev.emergencyContact,
        medicalNotes: data.medicalNotes || prev.medicalNotes,
        allergies: data.allergies || prev.allergies,
        chronicDiseases: data.chronicDiseases || prev.chronicDiseases,
        routineMedications: data.routineMedications || prev.routineMedications,
        vitalSigns: computedVitalSigns || prev.vitalSigns,
        nursingCare: (prev.nursingCare && prev.nursingCare.length > 0) ? prev.nursingCare : initialProtocols
      }));
      setIsFormOpen(true);
    }
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'monitor' | 'history' | 'dashboard'>('monitor');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<TransferStatus | ''>('');
  const [municipalityFilter, setMunicipalityFilter] = useState('');
  const [specialtyFilter, setSpecialtyFilter] = useState('');

  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    return localStorage.getItem('fluxomed_logged_in') === 'true';
  });
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState(false);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    // Simple verification for the demo
    if (loginPassword === 'transfhgq') {
      setIsLoggedIn(true);
      localStorage.setItem('fluxomed_logged_in', 'true');
      setLoginError(false);
    } else {
      setLoginError(true);
    }
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    localStorage.removeItem('fluxomed_logged_in');
  };

  // Dashboard Filters
  const [dashboardStatusFilter, setDashboardStatusFilter] = useState<TransferStatus | ''>('');
  const [dashboardMunicipalityFilter, setDashboardMunicipalityFilter] = useState('');
  const [dashboardSpecialtyFilter, setDashboardSpecialtyFilter] = useState('');
  const [dashboardAmbulanceFilter, setDashboardAmbulanceFilter] = useState<AmbulanceType | ''>('');
  const [dashboardStartDate, setDashboardStartDate] = useState('');
  const [dashboardEndDate, setDashboardEndDate] = useState('');

  const dashboardTransfers = transfers.filter(t => {
    if (dashboardStatusFilter && t.status !== dashboardStatusFilter) return false;
    if (dashboardAmbulanceFilter && t.ambulanceType !== dashboardAmbulanceFilter) return false;
    if (dashboardMunicipalityFilter && !t.residentMunicipality.toLowerCase().includes(dashboardMunicipalityFilter.toLowerCase())) return false;
    if (dashboardSpecialtyFilter && !t.specialty.toLowerCase().includes(dashboardSpecialtyFilter.toLowerCase())) return false;
    
    if (dashboardStartDate || dashboardEndDate) {
      try {
        const transferDate = parseISO(t.createdAt);
        const start = dashboardStartDate ? startOfDay(parseISO(dashboardStartDate)) : new Date(0);
        const end = dashboardEndDate ? endOfDay(parseISO(dashboardEndDate)) : new Date(8640000000000000);
        if (!isWithinInterval(transferDate, { start, end })) return false;
      } catch (e) {
        return true;
      }
    }
    return true;
  });

  const getTopFrequencies = (data: string[], limit = 5) => {
    const counts: Record<string, number> = {};
    const displayNames: Record<string, string> = {};
    
    data.forEach(val => {
      if (!val || typeof val !== 'string') return;
      const trimmed = val.trim();
      if (!trimmed) return;
      
      const normalized = trimmed.toLowerCase();
      if (!counts[normalized]) {
        counts[normalized] = 0;
        // Capitalize first letter for display if it wasn't already or just use the first encountered version
        displayNames[normalized] = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
      }
      counts[normalized]++;
    });

    return Object.entries(counts)
      .map(([key, count]) => ({ name: displayNames[key], count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  };

  const municipalityStats = getTopFrequencies(dashboardTransfers.map(t => t.residentMunicipality));
  const specialtyStats = getTopFrequencies(dashboardTransfers.map(t => t.specialty));
  
  const allergyCount = dashboardTransfers.filter(t => t.allergies && t.allergies.toLowerCase() !== 'não' && t.allergies.toLowerCase() !== 'nega' && t.allergies.trim() !== '').length;
  const chronicDiseaseCount = dashboardTransfers.filter(t => t.chronicDiseases && t.chronicDiseases.toLowerCase() !== 'não' && t.chronicDiseases.toLowerCase() !== 'nega' && t.chronicDiseases.trim() !== '').length;

  useEffect(() => {
    if (user) return; // Don't sync to local storage if logged in to Firebase
    try {
      localStorage.setItem('fluxomed_transfers', JSON.stringify(transfers));
    } catch (e) {
      console.error('Local Storage error:', e);
    }
  }, [transfers, user]);

  useEffect(() => {
    try {
      localStorage.setItem('fluxomed_dark_mode', darkMode.toString());
    } catch (e) {
      console.error('Local Storage error:', e);
    }
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  const cleanForFirestore = (obj: any): any => {
    if (obj === undefined) return null;
    if (obj === null) return null;
    if (Array.isArray(obj)) return obj.map(cleanForFirestore);
    if (typeof obj === 'object' && !(obj instanceof Date) && obj.constructor?.name === 'Object') {
      const res: any = {};
      for (const [k, v] of Object.entries(obj)) {
        if (v !== undefined) {
          res[k] = cleanForFirestore(v);
        }
      }
      return res;
    }
    return obj;
  };

  const addTransfer = async (data: Partial<PatientTransfer>) => {
    const generateId = () => {
      try {
        return crypto.randomUUID();
      } catch (e) {
        return Math.random().toString(36).substring(2) + Date.now().toString(36);
      }
    };

    const newTransfer: any = {
      recordType: data.recordType || 'Transferência',
      patientName: data.patientName || '',
      residentMunicipality: data.residentMunicipality || '',
      diagnosis: data.diagnosis || '',
      specialty: data.specialty || '',
      ambulanceType: data.ambulanceType || 'BASICA',
      origin: data.origin || '',
      destination: data.destination || '',
      status: data.status || 'Pendente',
      createdAt: user ? serverTimestamp() : new Date().toISOString(),
      patientAge: data.patientAge || '',
      medicalNotes: data.medicalNotes || '',
      emergencyContact: data.emergencyContact || '',
      allergies: data.allergies || '',
      chronicDiseases: data.chronicDiseases || '',
      routineMedications: data.routineMedications || '',
      vitalSigns: data.vitalSigns || {},
      nursingCare: data.nursingCare || [],
      nursingNotes: data.nursingNotes || '',
    };

    if (user) {
      newTransfer.userId = user.uid;
      const id = generateId();
      newTransfer.id = id;
      try {
        const payload = cleanForFirestore(newTransfer);
        await setDoc(doc(db, 'transfers', id), payload);
        upsertCachedTransfer({ ...newTransfer, createdAt: new Date().toISOString() });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, 'transfers');
      }
    } else {
      newTransfer.id = generateId();
      setTransfers([newTransfer, ...transfers]);
      upsertCachedTransfer(newTransfer);
    }
    setIsFormOpen(false);
  };

  const updateTransfer = async (updated: PatientTransfer) => {
    upsertCachedTransfer(updated);
    if (user) {
      try {
        const { id, ...data } = updated;
        const updateData = {
          ...data,
          updatedAt: serverTimestamp()
        };
        const sanitized = cleanForFirestore(updateData);
        
        await updateDoc(doc(db, 'transfers', id), sanitized);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `transfers/${updated.id}`);
      }
    } else {
      setTransfers(prev => prev.map(t => t.id === updated.id ? updated : t));
    }
    setEditingTransfer(null);
  };

  const deleteTransfer = (idOrTransfer: string | PatientTransfer) => {
    const target = typeof idOrTransfer === 'string'
      ? transfers.find(t => t.id === idOrTransfer)
      : idOrTransfer;
    if (target) {
      setDeletingTransfer(target);
    }
  };

  const confirmDeleteTransfer = async () => {
    if (!deletingTransfer || isDeletingTransfer) return;
    const target = deletingTransfer;
    const id = target.id;
    setIsDeletingTransfer(true);

    // Optimistically remove from UI, IndexedDB cache, and localStorage backup
    setTransfers(prev => prev.filter(t => t.id !== id));
    await deleteCachedTransfer(id);
    try {
      const saved = localStorage.getItem('fluxomed_transfers');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          localStorage.setItem('fluxomed_transfers', JSON.stringify(parsed.filter((t: any) => t?.id !== id)));
        }
      }
    } catch (e) {
      console.warn('Error updating localStorage on delete:', e);
    }

    if (editingTransfer?.id === id) {
      setEditingTransfer(null);
    }

    if (user && target.userId) {
      try {
        await deleteDoc(doc(db, 'transfers', id));
        setDeletingTransfer(null);
        showToast('success', 'Registro excluído permanentemente.');
      } catch (error) {
        // Restore local state if cloud delete fails
        setTransfers(prev => [target, ...prev]);
        upsertCachedTransfer(target);
        setDeletingTransfer(null);
        showToast('error', 'Não foi possível excluir o registro na nuvem.');
        try {
          handleFirestoreError(error, OperationType.DELETE, `transfers/${id}`);
        } catch (handledErr) {
          console.error(handledErr);
        }
      } finally {
        setIsDeletingTransfer(false);
      }
    } else {
      setDeletingTransfer(null);
      setIsDeletingTransfer(false);
      showToast('success', 'Registro excluído permanentemente.');
    }
  };

  const receivePatient = async (id: string, name: string, role: string) => {
    const receiveData = {
      name,
      role,
      timestamp: user ? serverTimestamp() : new Date().toISOString()
    };

    if (user) {
      try {
        await updateDoc(doc(db, 'transfers', id), {
          receivingProfessional: receiveData,
          updatedAt: serverTimestamp()
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `transfers/${id}`);
      }
    } else {
      setTransfers(prev => prev.map(t => {
        if (t.id !== id) return t;
        return { ...t, receivingProfessional: receiveData as any };
      }));
    }
  };

  const updateStatus = async (id: string, status: TransferStatus, cancellationDetails?: { reason?: CancellationReason, notes: string }) => {
    const updates: any = { status, updatedAt: user ? serverTimestamp() : new Date().toISOString() };
    
    const timestamp = user ? serverTimestamp() : new Date().toISOString();

    if (status === 'Em Trânsito') {
      updates.departureTime = timestamp;
    } else if (status === 'Exame') {
      updates.arrivalTimeAtDestination = timestamp;
    } else if (status === 'Concluído' || status === 'Transportado pela Equipe de Suporte') {
      updates.returnTimeAtBase = timestamp;
    } else if (['Cancelado', 'Evadiu-se', 'Assinou termo', 'Recusou-se'].includes(status)) {
      if (status === 'Cancelado' && cancellationDetails?.reason) {
        updates.cancellationReason = cancellationDetails.reason;
      }
      updates.cancellationNotes = cancellationDetails?.notes;
      updates.returnTimeAtBase = timestamp;
    }

    if (user) {
      try {
        await updateDoc(doc(db, 'transfers', id), updates);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `transfers/${id}`);
      }
    } else {
      setTransfers(prev => prev.map(t => t.id === id ? { ...t, ...updates } : t));
    }
    
    if (['Cancelado', 'Evadiu-se', 'Assinou termo', 'Recusou-se'].includes(status)) setCancellingTransferId(null);
  };

  const setClearance = async (id: string, professionalName: string) => {
    const clearanceData = {
      name: professionalName,
      timestamp: user ? serverTimestamp() : new Date().toISOString()
    };

    if (user) {
      try {
        await updateDoc(doc(db, 'transfers', id), {
          professionalClearance: clearanceData,
          updatedAt: serverTimestamp()
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `transfers/${id}`);
      }
    } else {
      setTransfers(prev => prev.map(t => {
        if (t.id !== id) return t;
        return { ...t, professionalClearance: clearanceData as any };
      }));
    }
  };

  const filteredTransfers = transfers.filter(t => {
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch = !query || 
      t.patientName?.toLowerCase().includes(query) ||
      t.diagnosis?.toLowerCase().includes(query) ||
      t.residentMunicipality?.toLowerCase().includes(query) ||
      t.specialty?.toLowerCase().includes(query) ||
      t.origin?.toLowerCase().includes(query) ||
      t.destination?.toLowerCase().includes(query) ||
      t.ambulanceType?.toLowerCase().includes(query) ||
      t.id?.toLowerCase().includes(query);
    
    if (!matchesSearch) return false;

    // History tab filters
    if (activeTab === 'history') {
      // Status filtering
      if (statusFilter && t.status !== statusFilter) return false;

      // Date filtering
      if (startDate || endDate) {
        try {
          const transferDate = parseISO(t.createdAt);
          const start = startDate ? startOfDay(parseISO(startDate)) : new Date(0);
          const end = endDate ? endOfDay(parseISO(endDate)) : new Date(8640000000000000);
          
          if (!isWithinInterval(transferDate, { start, end })) return false;
        } catch (e) {
          // Keep it if parsing fails for some reason
        }
      }

      // Municipality filtering
      if (municipalityFilter && !t.residentMunicipality?.toLowerCase().includes(municipalityFilter.toLowerCase())) return false;

      // Specialty filtering
      if (specialtyFilter && !t.specialty?.toLowerCase().includes(specialtyFilter.toLowerCase())) return false;
    }

    return true;
  });

  const activeTransfers = filteredTransfers.filter(t => !['Concluído', 'Cancelado', 'Evadiu-se', 'Assinou termo', 'Recusou-se', 'Transportado pela Equipe de Suporte'].includes(t.status));
  const historyTransfers = filteredTransfers.filter(t => 
    statusFilter ? true : ['Concluído', 'Cancelado', 'Evadiu-se', 'Assinou termo', 'Recusou-se', 'Transportado pela Equipe de Suporte'].includes(t.status)
  );

  // Reset pagination whenever filters or tabs change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [activeTab, searchQuery, statusFilter, startDate, endDate, municipalityFilter, specialtyFilter]);

  const currentList = activeTab === 'monitor' ? activeTransfers : historyTransfers;
  const displayedTransfers = currentList.slice(0, visibleCount);

  const exportToCSV = () => {
    if (historyTransfers.length === 0) return;

    const headers = [
      'ID', 
      'Tipo de Registro', 
      'Status', 
      'Ambulância',
      'Paciente', 
      'Idade', 
      'Município de Residência', 
      'Diagnóstico', 
      'Especialidade', 
      'Origem', 
      'Destino', 
      'Data de Criação', 
      'Horário de Saída', 
      'Horário de Chegada', 
      'Horário de Retorno', 
      'T (°C)',
      'FC (bpm)',
      'FR (irpm)',
      'PA (mmHg)',
      'Glicemia (mg/dL)',
      'SatO2 (%)',
      'Peso (kg)',
      'Altura (cm/m)',
      'IMC',
      'Classificação IMC',
      'Condutas de Enfermagem',
      'Relatório de Enfermagem',
      'Alergias', 
      'Doenças Crônicas', 
      'Medicações de Rotina', 
      'Notas Médicas',
      'Motivo Cancelamento',
      'Notas Cancelamento',
      'Receptor (Nome)',
      'Receptor (Cargo)',
      'Data Recebimento',
      'Liberação Médica'
    ];

    const rows = historyTransfers.map(t => [
      t.id,
      t.recordType,
      t.status,
      t.ambulanceType || 'BASICA',
      t.patientName,
      t.patientAge || '',
      t.residentMunicipality || '',
      t.diagnosis,
      t.specialty,
      t.origin,
      t.destination,
      t.createdAt ? format(parseISO(t.createdAt), 'dd/MM/yyyy HH:mm') : '',
      t.departureTime ? format(parseISO(t.departureTime), 'dd/MM/yyyy HH:mm') : '',
      t.arrivalTimeAtDestination ? format(parseISO(t.arrivalTimeAtDestination), 'dd/MM/yyyy HH:mm') : '',
      t.returnTimeAtBase ? format(parseISO(t.returnTimeAtBase), 'dd/MM/yyyy HH:mm') : '',
      t.vitalSigns?.temperature || '',
      t.vitalSigns?.heartRate || '',
      t.vitalSigns?.respiratoryRate || '',
      t.vitalSigns?.bloodPressure || '',
      t.vitalSigns?.bloodGlucose || '',
      t.vitalSigns?.oxygenSaturation || '',
      t.vitalSigns?.weight || '',
      t.vitalSigns?.height || '',
      t.vitalSigns?.bmi || '',
      t.vitalSigns?.bmiClassification || '',
      (t.nursingCare || []).map(c => `[${c.priority || 'Normal'}] ${c.title}${c.isCompleted ? ' (Concluído)' : ''}`).join('; '),
      (t.nursingNotes || '').replace(/\n/g, ' ').replace(/"/g, '""'),
      t.allergies || '',
      t.chronicDiseases || '',
      t.routineMedications || '',
      (t.medicalNotes || '').replace(/\n/g, ' ').replace(/"/g, '""'),
      t.cancellationReason || '',
      (t.cancellationNotes || '').replace(/\n/g, ' ').replace(/"/g, '""'),
      t.receivingProfessional?.name || '',
      t.receivingProfessional?.role || '',
      t.receivingProfessional?.timestamp ? format(parseISO(t.receivingProfessional.timestamp), 'dd/MM/yyyy HH:mm') : '',
      t.professionalClearance?.name || ''
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    // Add BOM for Excel UTF-8 support
    const BOM = '\uFEFF';
    const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `fluxomed-historico-${format(new Date(), 'yyyy-MM-dd-HHmm')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportToJSON = () => {
    const data = {
      transfers,
      version: '1.0',
      exportedAt: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fluxomed-backup-${format(new Date(), 'dd-MM-yyyy-HHmm')}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const importFromJSON = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const imported = JSON.parse(content);
        
        if (imported && Array.isArray(imported.transfers)) {
          setPendingImportData(imported.transfers);
        } else {
          showToast('error', 'Arquivo de backup inválido.');
        }
      } catch (err) {
        console.error('Import error:', err);
        showToast('error', 'Erro ao processar arquivo.');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const confirmImportData = () => {
    if (!pendingImportData) return;
    const existingIds = new Set(transfers.map(t => t.id));
    const newTransfers = pendingImportData.filter((t: any) => !existingIds.has(t.id));
    setTransfers(prev => [...newTransfers, ...prev]);
    setPendingImportData(null);
    showToast('success', 'Importação concluída com sucesso!');
  };

  if (!isLoggedIn) {
    return (
      <div className={cn(
        "min-h-screen flex items-center justify-center p-4 transition-colors duration-300",
        darkMode ? "bg-[#0a0a0a]" : "bg-[#f5f5f5]"
      )}>
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className={cn(
            "w-full max-w-md p-8 sm:p-10 rounded-[2.5rem] border shadow-2xl transition-colors duration-300 relative overflow-hidden",
            darkMode ? "bg-black border-white/10" : "bg-white border-gray-100"
          )}
        >
          {/* Decorative Background Elements */}
          <div className="absolute -top-24 -right-24 w-48 h-48 bg-blue-600/10 rounded-full blur-3xl" />
          <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-blue-600/5 rounded-full blur-3xl" />

          <div className="flex flex-col items-center mb-10 relative z-10">
            <div className="bg-blue-600 p-5 rounded-3xl shadow-2xl shadow-blue-600/30 mb-5 transform hover:rotate-6 transition-transform duration-500">
              <Ambulance className="text-white w-12 h-12" />
            </div>
            <h1 className="font-bold text-4xl tracking-tight text-center">FluxoMed <span className="text-blue-600">Transfere</span></h1>
            <p className={cn(
              "text-[10px] font-black uppercase tracking-[0.3em] mt-3",
              darkMode ? "text-gray-500" : "text-gray-400"
            )}>SISTEMA DE REGULAÇÃO MÓVEL</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-6 relative z-10">
            <div className="space-y-3">
              <div className="flex justify-between items-center px-1">
                <label className={cn(
                  "text-[10px] font-bold uppercase tracking-widest",
                  darkMode ? "text-gray-500" : "text-gray-400"
                )}>Senha de Acesso</label>
                <span className={cn("text-[9px] font-bold uppercase tracking-widest", darkMode ? "text-gray-700" : "text-gray-300")}>Dica: transfhgq</span>
              </div>
              <div className="relative group">
                <div className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 transition-colors group-focus-within:text-blue-500">
                  <Lock className="w-5 h-5" />
                </div>
                <input 
                  type="password" 
                  autoFocus
                  placeholder="••••••••"
                  className={cn(
                    "w-full pl-12 pr-4 py-4 rounded-2xl border focus:outline-none focus:ring-4 transition-all text-sm font-medium tracking-widest",
                    darkMode 
                      ? "bg-white/5 border-white/10 text-white focus:ring-blue-500/20 focus:border-blue-500" 
                      : "bg-gray-50 border-gray-200 text-[#1a1a1a] focus:ring-blue-500/10 focus:border-blue-500",
                    loginError && "border-red-500 focus:ring-red-500/20"
                  )}
                  value={loginPassword}
                  onChange={(e) => {
                    setLoginPassword(e.target.value);
                    setLoginError(false);
                  }}
                />
              </div>
              {loginError && (
                <motion.p 
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="text-red-500 text-[10px] font-black uppercase tracking-wider pl-1"
                >
                  Credenciais Inválidas.
                </motion.p>
              )}
            </div>

            <button 
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-2xl font-bold flex items-center justify-center gap-3 transition-all shadow-xl shadow-blue-600/30 active:scale-[0.98] group mt-8"
            >
              Acessar Painel
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </button>
          </form>

          <div className="mt-10 pt-8 border-t border-gray-100 dark:border-white/5 text-center relative z-10">
            <p className={cn("text-[9px] font-bold uppercase tracking-[0.2em] mb-1", darkMode ? "text-gray-700" : "text-gray-300")}>
              FluxoMed Solutions v2.0
            </p>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className={cn(
      "min-h-screen font-sans pb-20 transition-colors duration-300",
      darkMode ? "bg-[#0a0a0a] text-white" : "bg-[#f5f5f5] text-[#1a1a1a]"
    )}>
      {/* Header */}
      <header className={cn(
        "border-b sticky top-0 z-40 px-4 sm:px-6 py-3 sm:py-4 transition-colors duration-300 backdrop-blur-md",
        darkMode ? "bg-black/80 border-white/10" : "bg-white/80 border-gray-200"
      )}>
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-blue-600 p-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl shadow-lg shadow-blue-600/20">
              <Ambulance className="text-white w-4 h-4 sm:w-6 sm:h-6" />
            </div>
            <div className="hidden sm:block">
              <h1 className="font-bold text-xl tracking-tight">FluxoMed <span className="text-blue-600">Transfere</span></h1>
              <p className={cn(
                "text-[10px] font-bold uppercase tracking-widest",
                darkMode ? "text-gray-500" : "text-gray-400"
              )}>Gestão de Fluxo Hospitalar</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2 sm:gap-4">
            <SyncStatusBadge 
              syncState={syncState}
              lastSyncedAt={lastSyncedAt}
              cachedCount={transfers.length}
              darkMode={darkMode}
              onRefresh={handleForceRefresh}
            />
            {user ? (
              <div className="flex items-center gap-2">
                <div className="hidden lg:flex flex-col items-end mr-1">
                  <span className="text-[8px] font-black text-emerald-500 uppercase tracking-[0.2em]">Nuvem Ativa</span>
                  <span className={cn("text-[9px] font-medium truncate max-w-[120px]", darkMode ? "text-gray-500" : "text-gray-400")}>{user.email}</span>
                </div>
                <button 
                  onClick={() => signOut(auth)}
                  className={cn(
                    "p-2 rounded-xl transition-all border flex items-center gap-2 pr-4",
                    darkMode 
                      ? "bg-red-500/10 border-red-500/20 text-red-500 hover:bg-red-500/20" 
                      : "bg-red-50 border-red-100 text-red-600 hover:bg-red-100"
                  )}
                  title="Sair da Nuvem"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden sm:inline text-[10px] font-bold uppercase tracking-widest">Sair</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button 
                  onClick={signInWithGoogle}
                  className={cn(
                    "flex items-center gap-2 px-3 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-[0.15em] border transition-all animate-pulse shadow-xl shadow-blue-500/20",
                    darkMode ? "bg-blue-600 border-blue-500 text-white hover:bg-blue-700" : "bg-blue-600 border-blue-700 text-white hover:bg-blue-700"
                  )}
                >
                  <ShieldCheck className="w-4 h-4" />
                  Salvar na Nuvem
                </button>
                
                <button 
                  onClick={handleLogout}
                  className={cn(
                    "p-2 rounded-xl transition-all border shrink-0 sm:flex items-center gap-2 pr-4 hidden",
                    darkMode 
                      ? "bg-gray-500/10 border-white/10 text-gray-500 hover:bg-white/10" 
                      : "bg-gray-50 border-gray-100 text-gray-600 hover:bg-gray-100"
                  )}
                  title="Sair do Sistema"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="text-[10px] font-bold uppercase tracking-widest">Sair</span>
                </button>
              </div>
            )}
            
            <div className={cn(
              "flex p-1 rounded-xl",
              darkMode ? "bg-white/5" : "bg-gray-100"
            )}>
              <button 
                onClick={() => setActiveTab('dashboard')}
                className={cn(
                  "flex items-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all",
                  activeTab === 'dashboard' 
                    ? (darkMode ? "bg-white/10 text-white shadow-xl" : "bg-white text-blue-600 shadow-sm") 
                    : (darkMode ? "text-gray-500 hover:text-gray-300" : "text-gray-400 hover:text-gray-600")
                )}
              >
                <BarChart3 className="w-4 h-4" />
                <span className="hidden sm:inline">Painel</span>
              </button>
              <button 
                onClick={() => setActiveTab('monitor')}
                className={cn(
                  "flex items-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all",
                  activeTab === 'monitor' 
                    ? (darkMode ? "bg-white/10 text-white shadow-xl" : "bg-white text-blue-600 shadow-sm") 
                    : (darkMode ? "text-gray-500 hover:text-gray-300" : "text-gray-400 hover:text-gray-600")
                )}
              >
                <Activity className="w-4 h-4" />
                <span className="hidden sm:inline">Registros</span>
              </button>
              <button 
                onClick={() => setActiveTab('history')}
                className={cn(
                  "flex items-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all",
                  activeTab === 'history' 
                    ? (darkMode ? "bg-white/10 text-white shadow-xl" : "bg-white text-blue-600 shadow-sm") 
                    : (darkMode ? "text-gray-500 hover:text-gray-300" : "text-gray-400 hover:text-gray-600")
                )}
              >
                <History className="w-4 h-4" />
                <span className="hidden sm:inline">Histórico</span>
              </button>
            </div>

            <button 
              onClick={() => setDarkMode(!darkMode)}
              className={cn(
                "p-2 rounded-xl transition-all border",
                darkMode 
                  ? "bg-amber-500/10 border-amber-500/20 text-amber-500 hover:bg-amber-500/20" 
                  : "bg-blue-50 border-blue-100 text-blue-600 hover:bg-blue-100"
              )}
            >
              {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-4 sm:pt-8">
        {activeTab === 'dashboard' ? (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Dashboard Filters */}
            <div className={cn(
              "p-4 sm:p-6 rounded-3xl border shadow-sm transition-colors",
              darkMode ? "bg-white/5 border-white/10" : "bg-white border-gray-100"
            )}>
              <div className="flex items-center gap-2 mb-4">
                <Filter className="w-4 h-4 text-blue-500" />
                <h3 className={cn("text-[10px] font-bold uppercase tracking-widest", darkMode ? "text-gray-400" : "text-gray-500")}>Filtros Analíticos</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
                <div className="space-y-1.5">
                  <label className="text-[8px] font-bold text-gray-500 uppercase tracking-widest pl-1">Município</label>
                  <input 
                    type="text" 
                    placeholder="Filtrar município..."
                    className={cn(
                      "w-full px-3 py-2 rounded-xl text-xs focus:ring-2 focus:outline-none transition-all",
                      darkMode ? "bg-black border-white/10 text-white focus:ring-blue-500/20" : "bg-gray-50 border-gray-100 text-[#1a1a1a] focus:ring-blue-500/10"
                    )}
                    value={dashboardMunicipalityFilter}
                    onChange={(e) => setDashboardMunicipalityFilter(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[8px] font-bold text-gray-500 uppercase tracking-widest pl-1">Especialidade</label>
                  <input 
                    type="text" 
                    placeholder="Filtrar especialidade..."
                    className={cn(
                      "w-full px-3 py-2 rounded-xl text-xs focus:ring-2 focus:outline-none transition-all",
                      darkMode ? "bg-black border-white/10 text-white focus:ring-blue-500/20" : "bg-gray-50 border-gray-100 text-[#1a1a1a] focus:ring-blue-500/10"
                    )}
                    value={dashboardSpecialtyFilter}
                    onChange={(e) => setDashboardSpecialtyFilter(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[8px] font-bold text-gray-500 uppercase tracking-widest pl-1">Inicio</label>
                  <input 
                    type="date" 
                    className={cn(
                      "w-full px-3 py-2 rounded-xl text-xs focus:ring-2 focus:outline-none transition-all",
                      darkMode ? "bg-black border-white/10 text-white focus:ring-blue-500/20" : "bg-gray-50 border-gray-100 text-[#1a1a1a] focus:ring-blue-500/10"
                    )}
                    value={dashboardStartDate}
                    onChange={(e) => setDashboardStartDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[8px] font-bold text-gray-500 uppercase tracking-widest pl-1">Fim</label>
                  <input 
                    type="date" 
                    className={cn(
                      "w-full px-3 py-2 rounded-xl text-xs focus:ring-2 focus:outline-none transition-all",
                      darkMode ? "bg-black border-white/10 text-white focus:ring-blue-500/20" : "bg-gray-50 border-gray-100 text-[#1a1a1a] focus:ring-blue-500/10"
                    )}
                    value={dashboardEndDate}
                    onChange={(e) => setDashboardEndDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[8px] font-bold text-gray-500 uppercase tracking-widest pl-1">Viatura</label>
                  <select 
                    className={cn(
                      "w-full px-3 py-2 rounded-xl text-xs focus:ring-2 focus:outline-none transition-all",
                      darkMode ? "bg-black border-white/10 text-white focus:ring-blue-500/20" : "bg-gray-50 border-gray-100 text-[#1a1a1a] focus:ring-blue-500/10"
                    )}
                    value={dashboardAmbulanceFilter}
                    onChange={(e) => setDashboardAmbulanceFilter(e.target.value as AmbulanceType | '')}
                  >
                    <option value="">Todas</option>
                    <option value="BASICA">Basica</option>
                    <option value="USA">USA</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[8px] font-bold text-gray-500 uppercase tracking-widest pl-1">Status</label>
                  <select 
                    className={cn(
                      "w-full px-3 py-2 rounded-xl text-xs focus:ring-2 focus:outline-none transition-all",
                      darkMode ? "bg-black border-white/10 text-white focus:ring-blue-500/20" : "bg-gray-50 border-gray-100 text-[#1a1a1a] focus:ring-blue-500/10"
                    )}
                    value={dashboardStatusFilter}
                    onChange={(e) => setDashboardStatusFilter(e.target.value as TransferStatus | '')}
                  >
                    <option value="">Todos</option>
                    <option value="Pendente">Pendente</option>
                    <option value="Equipe de suporte">Equipe de Suporte</option>
                    <option value="Em Trânsito">Em Trânsito</option>
                    <option value="Concluído">Concluído</option>
                    <option value="Transportado pela Equipe de Suporte">Transportado (Suporte)</option>
                  </select>
                </div>
                <div className="flex items-end sm:col-span-2 lg:col-span-1">
                  <button 
                    onClick={() => {
                      setDashboardMunicipalityFilter('');
                      setDashboardSpecialtyFilter('');
                      setDashboardStartDate('');
                      setDashboardEndDate('');
                      setDashboardStatusFilter('');
                      setDashboardAmbulanceFilter('');
                    }}
                    className={cn(
                      "w-full py-2 rounded-xl text-[10px] font-bold uppercase transition-all active:scale-95",
                      darkMode ? "bg-white/5 text-gray-400 hover:bg-white/10" : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                    )}
                  >
                    Limpar
                  </button>
                </div>
              </div>
            </div>

            {/* Stats Overview */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
              <StatCard 
                label="Resultados Filtrados" 
                value={dashboardTransfers.length} 
                icon={<Activity className="w-5 h-5 text-blue-600" />} 
                darkMode={darkMode}
              />
              <StatCard 
                label="Ativos" 
                value={dashboardTransfers.filter(t => !['Concluído', 'Cancelado', 'Evadiu-se', 'Assinou termo', 'Recusou-se', 'Transportado pela Equipe de Suporte'].includes(t.status)).length} 
                icon={<TrendingUp className="w-5 h-5 text-emerald-600" />} 
                darkMode={darkMode}
              />
              <StatCard 
                label="USA" 
                value={dashboardTransfers.filter(t => t.ambulanceType === 'USA').length} 
                icon={<Ambulance className="w-5 h-5 text-purple-600" />} 
                darkMode={darkMode}
              />
              <StatCard 
                label="Municípios" 
                value={new Set(dashboardTransfers.map(t => t.residentMunicipality)).size} 
                icon={<MapPin className="w-5 h-5 text-amber-600" />} 
                darkMode={darkMode}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Distribution Chart */}
              <div className={cn(
                "p-6 rounded-3xl border shadow-sm transition-colors",
                darkMode ? "bg-white/5 border-white/10" : "bg-white border-gray-100"
              )}>
                <h3 className={cn("text-[8px] sm:text-[10px] font-bold uppercase tracking-widest mb-4 sm:mb-6", darkMode ? "text-gray-400" : "text-gray-500")}>Status das Transferências</h3>
                <div className="h-48 sm:h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={[
                          { name: 'Pendente', value: dashboardTransfers.filter(t => t.status === 'Pendente').length },
                          { name: 'Suporte', value: dashboardTransfers.filter(t => t.status === 'Equipe de suporte').length + dashboardTransfers.filter(t => t.status === 'Transportado pela Equipe de Suporte').length },
                          { name: 'Trânsito', value: dashboardTransfers.filter(t => t.status === 'Em Trânsito').length },
                          { name: 'Exame', value: dashboardTransfers.filter(t => t.status === 'Exame').length },
                          { name: 'Padrão', value: dashboardTransfers.filter(t => t.status === 'Concluído').length },
                          { name: 'Outros', value: dashboardTransfers.filter(t => ['Cancelado', 'Evadiu-se', 'Assinou termo', 'Recusou-se'].includes(t.status)).length },
                        ]}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                        paddingAngle={5}
                        dataKey="value"
                      >
                        {['#f59e0b', '#6366f1', '#2563eb', '#9333ea', '#10b981', '#9ca3af'].map((color, index) => (
                          <Cell key={`cell-${index}`} fill={color} />
                        ))}
                      </Pie>
                      <Tooltip 
                        contentStyle={{ 
                          borderRadius: '16px', 
                          border: 'none', 
                          boxShadow: '0 4px 24px rgba(0,0,0,0.2)',
                          backgroundColor: darkMode ? '#1a1a1a' : '#fff',
                          color: darkMode ? '#fff' : '#000'
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Health Risk & Profile */}
              <div className={cn(
                "p-6 rounded-3xl border shadow-sm transition-colors",
                darkMode ? "bg-white/5 border-white/10" : "bg-white border-gray-100"
              )}>
                <h3 className={cn("text-[8px] sm:text-[10px] font-bold uppercase tracking-widest mb-4 sm:mb-6", darkMode ? "text-gray-400" : "text-gray-500")}>Perfil de Risco & Alerta</h3>
                <div className="grid grid-cols-1 gap-4">
                  <div className={cn("p-4 rounded-2xl border", darkMode ? "bg-rose-500/5 border-rose-500/20" : "bg-rose-50 border-rose-100")}>
                    <div className="flex items-center justify-between mb-2">
                       <span className="text-[10px] font-bold uppercase text-rose-500">Alergias</span>
                       <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                    </div>
                    <p className="text-2xl font-black text-rose-600 leading-none">{allergyCount} <span className="text-[10px] font-bold uppercase text-gray-400 ml-1">pacientes</span></p>
                    <div className="mt-2 w-full bg-rose-200 dark:bg-rose-900/40 h-1.5 rounded-full overflow-hidden">
                       <div className="bg-rose-500 h-full transition-all duration-1000" style={{ width: `${(allergyCount / (dashboardTransfers.length || 1)) * 100}%` }} />
                    </div>
                  </div>

                  <div className={cn("p-4 rounded-2xl border", darkMode ? "bg-amber-500/5 border-amber-500/20" : "bg-amber-50 border-amber-100")}>
                    <div className="flex items-center justify-between mb-2">
                       <span className="text-[10px] font-bold uppercase text-amber-500">Doenças Crônicas</span>
                       <Activity className="w-3.5 h-3.5 text-amber-500" />
                    </div>
                    <p className="text-2xl font-black text-amber-600 leading-none">{chronicDiseaseCount} <span className="text-[10px] font-bold uppercase text-gray-400 ml-1">pacientes</span></p>
                    <div className="mt-2 w-full bg-amber-200 dark:bg-amber-900/40 h-1.5 rounded-full overflow-hidden">
                       <div className="bg-amber-500 h-full transition-all duration-1000" style={{ width: `${(chronicDiseaseCount / (dashboardTransfers.length || 1)) * 100}%` }} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Specialty Distribution */}
              <div className={cn(
                "p-6 rounded-3xl border shadow-sm transition-colors",
                darkMode ? "bg-white/5 border-white/10" : "bg-white border-gray-100"
              )}>
                <h3 className={cn("text-[8px] sm:text-[10px] font-bold uppercase tracking-widest mb-4 sm:mb-6", darkMode ? "text-gray-400" : "text-gray-500")}>Top 5 Especialidades</h3>
                <div className="h-64">
                   <ResponsiveContainer width="100%" height="100%">
                     <BarChart data={specialtyStats} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={darkMode ? "rgba(255,255,255,0.05)" : "#f0f0f0"} />
                        <XAxis type="number" hide />
                        <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} width={80} tick={{ fontSize: 9, fontWeight: 700, fill: '#666' }} />
                        <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', backgroundColor: darkMode ? '#1a1a1a' : '#fff' }} />
                        <Bar dataKey="count" fill="#6366f1" radius={[0, 4, 4, 0]} barSize={20} />
                     </BarChart>
                   </ResponsiveContainer>
                </div>
              </div>

              {/* Municipality Distribution */}
              <div className={cn(
                "p-6 rounded-3xl border shadow-sm transition-colors",
                darkMode ? "bg-white/5 border-white/10" : "bg-white border-gray-100"
              )}>
                <h3 className={cn("text-[8px] sm:text-[10px] font-bold uppercase tracking-widest mb-4 sm:mb-6", darkMode ? "text-gray-400" : "text-gray-500")}>Top 5 Municípios</h3>
                <div className="h-64">
                   <ResponsiveContainer width="100%" height="100%">
                     <BarChart data={municipalityStats} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={darkMode ? "rgba(255,255,255,0.05)" : "#f0f0f0"} />
                        <XAxis type="number" hide />
                        <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} width={80} tick={{ fontSize: 9, fontWeight: 700, fill: '#666' }} />
                        <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', backgroundColor: darkMode ? '#1a1a1a' : '#fff' }} />
                        <Bar dataKey="count" fill="#f59e0b" radius={[0, 4, 4, 0]} barSize={20} />
                     </BarChart>
                   </ResponsiveContainer>
                </div>
              </div>

              {/* Ambulance Type Chart */}
              <div className={cn(
                "p-6 rounded-3xl border shadow-sm transition-colors",
                darkMode ? "bg-white/5 border-white/10" : "bg-white border-gray-100"
              )}>
                <h3 className={cn("text-[8px] sm:text-[10px] font-bold uppercase tracking-widest mb-4 sm:mb-6", darkMode ? "text-gray-400" : "text-gray-500")}>Tipo de Suporte (USA vs BASICA)</h3>
                <div className="h-48 sm:h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[
                        { name: 'BASICA', count: dashboardTransfers.filter(t => t.ambulanceType === 'BASICA').length },
                        { name: 'USA', count: dashboardTransfers.filter(t => t.ambulanceType === 'USA').length },
                      ]}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={darkMode ? "rgba(255,255,255,0.05)" : "#f0f0f0"} />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700, fill: '#666' }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700, fill: '#666' }} />
                      <Tooltip 
                        cursor={{ fill: darkMode ? 'rgba(255,255,255,0.05)' : '#f8fafc' }}
                        contentStyle={{ 
                          borderRadius: '16px', 
                          border: 'none', 
                          boxShadow: '0 4px 24px rgba(0,0,0,0.2)',
                          backgroundColor: darkMode ? '#1a1a1a' : '#fff',
                          color: darkMode ? '#fff' : '#000'
                        }}
                      />
                      <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} barSize={40} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Cancellation Reasons Chart */}
              <div className={cn(
                "p-6 rounded-3xl border shadow-sm transition-colors",
                darkMode ? "bg-white/5 border-white/10" : "bg-white border-gray-100"
              )}>
                <h3 className={cn("text-[8px] sm:text-[10px] font-bold uppercase tracking-widest mb-4 sm:mb-6", darkMode ? "text-gray-400" : "text-gray-500")}>Motivos de Interrupção</h3>
                <div className="h-48 sm:h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={[
                        { name: 'Evasão', count: dashboardTransfers.filter(t => t.status === 'Evadiu-se').length },
                        { name: 'Recusa', count: dashboardTransfers.filter(t => t.status === 'Recusou-se').length },
                        { name: 'Termo', count: dashboardTransfers.filter(t => t.status === 'Assinou termo').length },
                        { name: 'Outro', count: dashboardTransfers.filter(t => t.status === 'Cancelado').length },
                      ]}
                      margin={{ left: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={darkMode ? "rgba(255,255,255,0.05)" : "#f0f0f0"} />
                      <XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700, fill: '#666' }} />
                      <YAxis type="category" dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700, fill: '#666' }} />
                      <Tooltip 
                        cursor={{ fill: darkMode ? 'rgba(255,255,255,0.05)' : '#f8fafc' }}
                        contentStyle={{ 
                          borderRadius: '16px', 
                          border: 'none', 
                          boxShadow: '0 4px 24px rgba(0,0,0,0.2)',
                          backgroundColor: darkMode ? '#1a1a1a' : '#fff',
                          color: darkMode ? '#fff' : '#000'
                        }}
                      />
                      <Bar dataKey="count" fill="#ef4444" radius={[0, 6, 6, 0]} barSize={20} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
            
            {/* Recent Activity */}
            <div className={cn(
              "p-6 rounded-3xl border shadow-sm transition-colors",
              darkMode ? "bg-white/5 border-white/10" : "bg-white border-gray-100"
            )}>
               <h3 className={cn("text-[10px] font-bold uppercase tracking-widest mb-6 flex items-center gap-2", darkMode ? "text-gray-400" : "text-gray-500")}>
                 <History className="w-4 h-4" /> Atividades Recentes
               </h3>
               <div className="space-y-4">
                 {dashboardTransfers.slice(0, 3).map(t => (
                   <div 
                     key={t.id} 
                     onClick={() => {
                        const isTerminal = ['Concluído', 'Cancelado', 'Evadiu-se', 'Assinou termo', 'Recusou-se', 'Transportado pela Equipe de Suporte'].includes(t.status);
                        setActiveTab(isTerminal ? 'history' : 'monitor');
                        setSearchQuery(t.patientName);
                     }}
                     className={cn(
                       "flex items-center justify-between py-3 border-b last:border-0 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 px-2 rounded-2xl transition-all group",
                       darkMode ? "border-white/5" : "border-gray-50"
                     )}
                   >
                     <div className="flex items-center gap-3">
                       <div className={cn("w-10 h-10 rounded-full flex items-center justify-center text-gray-400", darkMode ? "bg-white/5" : "bg-gray-50")}>
                         <User className="w-5 h-5" />
                       </div>
                       <div>
                         <p className="text-sm font-bold">{t.patientName}</p>
                         <p className={cn("text-[10px] uppercase font-bold", darkMode ? "text-gray-600" : "text-gray-400")}>{format(parseISO(t.createdAt), "dd MMM, HH:mm", { locale: ptBR })}</p>
                       </div>
                     </div>
                     <div className="flex flex-col items-end gap-1">
                       <span className={cn(
                         "px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-widest",
                         ['Concluído', 'Transportado pela Equipe de Suporte'].includes(t.status) ? "bg-emerald-500/10 text-emerald-500" : "bg-blue-500/10 text-blue-500"
                       )}>
                         {t.status}
                       </span>
                       <span className="text-[7px] text-blue-500 font-bold uppercase tracking-tighter opacity-0 group-hover:opacity-100 transition-opacity">Gerenciar</span>
                     </div>
                   </div>
                 ))}
                 {transfers.length === 0 && <p className="text-center text-gray-500 text-xs py-4 italic">Nenhuma atividade registrada.</p>}
                 {transfers.length > 0 && (
                   <button 
                     onClick={() => setActiveTab('monitor')}
                     className="w-full text-center pt-2 text-[10px] font-bold text-blue-500 hover:text-blue-600 uppercase tracking-widest transition-colors"
                   >
                     Ver Todos os Registros
                   </button>
                 )}
               </div>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-4 mb-8">
              <div className="flex gap-2 sm:gap-4">
                <VoiceSearchInput
                  value={searchQuery}
                  onChange={setSearchQuery}
                  darkMode={darkMode}
                  totalResults={filteredTransfers.length}
                  placeholder="Pesquisar paciente, diagnóstico, município... ou use comando de voz 🎙️"
                />
                <button 
                  onClick={() => {
                    setScannerTarget('new');
                    setIsScannerOpen(true);
                  }}
                  className={cn(
                    "px-3 sm:px-4 py-2 sm:py-3 rounded-xl sm:rounded-2xl font-bold flex items-center gap-2 transition-all shadow-md active:scale-95 text-xs sm:text-sm border shrink-0",
                    darkMode 
                      ? "bg-gradient-to-r from-blue-600/30 to-indigo-600/30 hover:from-blue-600/40 hover:to-indigo-600/40 border-blue-500/30 text-blue-300 shadow-blue-500/10" 
                      : "bg-gradient-to-r from-blue-50 to-indigo-50 hover:from-blue-100 hover:to-indigo-100 border-blue-200 text-blue-700 shadow-blue-500/5"
                  )}
                  title="Ler imagem de guia/laudo com IA"
                >
                  <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-500 animate-pulse" />
                  <span className="hidden sm:inline">Ler Guia com IA</span>
                  <span className="sm:hidden">IA</span>
                </button>
                <button 
                  onClick={() => setIsFormOpen(true)}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-4 sm:px-6 py-2 sm:py-3 rounded-xl sm:rounded-2xl font-bold flex items-center gap-2 transition-all shadow-lg shadow-blue-600/20 active:scale-95 text-xs sm:text-sm shrink-0"
                >
                  <Plus className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span>Novo</span>
                </button>
              </div>

              {syncState === 'cached' && (
                <div className={cn(
                  "flex items-center justify-between px-3.5 py-1.5 rounded-xl text-xs border transition-all",
                  darkMode ? "bg-blue-950/20 border-blue-500/20 text-blue-300" : "bg-blue-50/80 border-blue-200 text-blue-800"
                )}>
                  <div className="flex items-center gap-2">
                    <Zap className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    <span><strong>Carregamento instantâneo via IndexedDB:</strong> Exibindo dados locais enquanto a nuvem sincroniza em segundo plano.</span>
                  </div>
                  <span className="text-[10px] font-bold opacity-70 hidden md:inline">Instant Launch</span>
                </div>
              )}

              {searchQuery && (
                <div className="flex items-center justify-between px-3 py-1.5 rounded-xl text-xs bg-blue-500/10 border border-blue-500/20 text-blue-500">
                  <div className="flex items-center gap-2">
                    <span className="font-bold">Filtro ativo:</span>
                    <span>"{searchQuery}"</span>
                    <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-blue-500 text-white">
                      {filteredTransfers.length} {filteredTransfers.length === 1 ? 'registro encontrado' : 'registros encontrados'}
                    </span>
                  </div>
                  <button
                    onClick={() => setSearchQuery('')}
                    className="text-[11px] font-bold underline hover:opacity-80 transition-opacity cursor-pointer"
                  >
                    Limpar pesquisa
                  </button>
                </div>
              )}

              {activeTab === 'history' && (
                <motion.div 
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn(
                    "flex flex-col md:flex-row md:items-center gap-4 p-4 rounded-2xl border shadow-sm transition-colors",
                    darkMode ? "bg-white/5 border-white/10" : "bg-white border-gray-100"
                  )}
                >
                  <div className="flex flex-wrap items-center gap-3 flex-1">
                    <div className="flex items-center gap-2 text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                      <Clock className="w-3 h-3 text-blue-500" />
                      Período:
                    </div>
                    <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                      <input 
                        type="date" 
                        className={cn(
                          "border rounded-lg px-3 py-1.5 text-[10px] focus:ring-2 focus:ring-blue-500/20 outline-none flex-1 transition-colors",
                          darkMode ? "bg-black border-white/10 text-gray-400" : "bg-gray-50 border-gray-200 text-gray-600"
                        )}
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                      />
                      <span className="text-gray-500 text-[10px] font-bold">~</span>
                      <input 
                        type="date" 
                        className={cn(
                          "border rounded-lg px-3 py-1.5 text-[10px] focus:ring-2 focus:ring-blue-500/20 outline-none flex-1 transition-colors",
                          darkMode ? "bg-black border-white/10 text-gray-400" : "bg-gray-50 border-gray-200 text-gray-600"
                        )}
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                      />
                    </div>
                  </div>
                  
                  <div className={cn("h-px md:h-8 md:w-px", darkMode ? "bg-white/10" : "bg-gray-100")} />

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                      <Stethoscope className="w-3 h-3 text-purple-500" />
                      Status:
                    </div>
                    <select 
                      className={cn(
                        "border rounded-lg px-3 py-1.5 text-[10px] focus:ring-2 focus:ring-blue-500/20 outline-none pr-8 cursor-pointer transition-colors font-bold",
                        darkMode ? "bg-black border-white/10 text-gray-400" : "bg-gray-50 border-gray-200 text-gray-600"
                      )}
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as TransferStatus | '')}
                    >
                      <option value="">Todos</option>
                      <option value="Pendente">Pendente</option>
                      <option value="Equipe de suporte">Equipe Suporte</option>
                      <option value="Em Trânsito">Trânsito</option>
                      <option value="Exame">Exame</option>
                      <option value="Concluído">Concluído</option>
                      <option value="Transportado pela Equipe de Suporte">Transportado (Suporte)</option>
                      <option value="Cancelado">Cancelado</option>
                      <option value="Evadiu-se">Evadiu-se</option>
                      <option value="Assinou termo">Assinou termo</option>
                      <option value="Recusou-se">Recusou-se</option>
                    </select>
                  </div>

                  <div className={cn("hidden lg:block lg:h-8 lg:w-px", darkMode ? "bg-white/10" : "bg-gray-100")} />

                  <div className="flex flex-wrap items-center gap-3 flex-1">
                    <div className="flex items-center gap-2 flex-1 min-w-[150px] relative">
                      <Building2 className="absolute left-2.5 w-3 h-3 text-gray-400" />
                      <input 
                        type="text" 
                        placeholder="Município..."
                        className={cn(
                          "w-full pl-8 pr-3 py-1.5 border rounded-lg text-[10px] focus:ring-2 focus:ring-blue-500/20 outline-none transition-colors",
                          darkMode ? "bg-black border-white/10 text-gray-300 placeholder:text-gray-700" : "bg-gray-50 border-gray-200 text-gray-600"
                        )}
                        value={municipalityFilter}
                        onChange={(e) => setMunicipalityFilter(e.target.value)}
                      />
                    </div>
                    <div className="flex items-center gap-2 flex-1 min-w-[150px] relative">
                      <Navigation className="absolute left-2.5 w-3 h-3 text-gray-400" />
                      <input 
                        type="text" 
                        placeholder="Especialidade..."
                        className={cn(
                          "w-full pl-8 pr-3 py-1.5 border rounded-lg text-[10px] focus:ring-2 focus:ring-blue-500/20 outline-none transition-colors",
                          darkMode ? "bg-black border-white/10 text-gray-300 placeholder:text-gray-700" : "bg-gray-50 border-gray-200 text-gray-600"
                        )}
                        value={specialtyFilter}
                        onChange={(e) => setSpecialtyFilter(e.target.value)}
                      />
                    </div>
                    {(startDate || endDate || statusFilter || municipalityFilter || specialtyFilter) && (
                      <button 
                        onClick={() => { setStartDate(''); setEndDate(''); setStatusFilter(''); setMunicipalityFilter(''); setSpecialtyFilter(''); }}
                        className="p-1.5 hover:bg-red-500/10 text-red-500 rounded-lg transition-colors flex items-center gap-1 text-[8px] font-black uppercase tracking-tighter"
                        title="Limpar Filtros"
                      >
                        <X className="w-3 h-3" />
                        Limpar
                      </button>
                    )}
                    
                    <button 
                      onClick={exportToCSV}
                      disabled={historyTransfers.length === 0}
                      className={cn(
                        "ml-auto p-2 rounded-xl flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider transition-all shadow-sm active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed",
                        darkMode 
                          ? "bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30" 
                          : "bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
                      )}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Exportar CSV</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </div>

            {/* Content Section */}
            <section>
              <div className="flex items-center justify-between mb-4 px-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold uppercase tracking-widest text-[#666]">
                    {activeTab === 'monitor' ? 'Fluxos em Aberto' : 'Histórico de Arquivos'}
                  </h2>
                  <span className={cn(
                    "text-[10px] font-semibold px-2 py-0.5 rounded-full hidden sm:inline-flex items-center gap-1 border",
                    darkMode ? "bg-blue-950/40 text-blue-300 border-blue-500/20" : "bg-blue-50 text-blue-700 border-blue-200"
                  )}>
                    <Zap className="w-2.5 h-2.5" /> Lazy Loading
                  </span>
                </div>
                <span className={cn(
                  "text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-widest shadow-sm",
                  darkMode ? "bg-blue-500/20 text-blue-400" : "bg-blue-600 text-white"
                )}>
                  {currentList.length > displayedTransfers.length 
                    ? `${displayedTransfers.length} de ${currentList.length} Registros`
                    : `${currentList.length} Registros`
                  }
                </span>
              </div>

              <div className="space-y-4">
                <AnimatePresence mode="popLayout">
                  {displayedTransfers.map((transfer: PatientTransfer) => (
                      <TransferCard 
                        key={transfer.id} 
                        transfer={transfer} 
                        onUpdateStatus={updateStatus}
                        onUpdateTransfer={updateTransfer}
                        onCancel={setCancellingTransferId}
                        onClearance={setClearance}
                        onReceive={receivePatient}
                        onEdit={setEditingTransfer}
                        onDelete={deleteTransfer}
                        darkMode={darkMode}
                      />
                  ))}
                </AnimatePresence>

                {/* Lazy Loading sentinel & load more triggers */}
                {currentList.length > 0 && (
                  <LazyLoadSentinel 
                    currentCount={displayedTransfers.length}
                    totalCount={currentList.length}
                    isLoadingMore={isLoadingMore}
                    onLoadMore={handleLoadMore}
                    pageSize={PAGE_SIZE}
                    darkMode={darkMode}
                  />
                )}
                
                {currentList.length === 0 && (
                  <div className={cn(
                    "text-center py-20 rounded-3xl border-2 border-dashed transition-colors",
                    darkMode ? "bg-white/5 border-white/10" : "bg-white border-gray-200"
                  )}>
                    <div className={cn("w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4", darkMode ? "bg-white/5" : "bg-gray-50")}>
                      <ClipboardCheck className="text-gray-300 w-8 h-8" />
                    </div>
                    <h3 className={cn("font-medium", darkMode ? "text-gray-400" : "text-gray-500")}>Nenhuma transferência encontrada</h3>
                    <p className="text-gray-400 text-sm">Os registros aparecerão aqui conforme forem criados.</p>
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </main>

      {/* Modals */}
      <AnimatePresence>
        {isFormOpen && (
          <div key="new-record-modal" className="fixed inset-0 z-50 flex items-center justify-center p-6 sm:p-0">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsFormOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm" 
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className={cn(
                "w-full max-w-lg rounded-3xl shadow-2xl relative z-10 overflow-hidden",
                darkMode ? "bg-black" : "bg-white"
              )}
            >
              <div className={cn(
                "p-4 sm:p-6 border-b flex justify-between items-center transition-colors",
                darkMode ? "bg-[#111] border-white/5" : "bg-gray-50 border-gray-100"
              )}>
                <div className="flex items-center gap-2 sm:gap-3">
                  <h3 className="font-bold text-base sm:text-lg">Novo Registro Hospitalar</h3>
                  <button
                    type="button"
                    onClick={() => {
                      setScannerTarget('new');
                      setIsScannerOpen(true);
                    }}
                    className="px-2.5 py-1 rounded-xl bg-blue-600/10 hover:bg-blue-600/20 text-blue-500 text-xs font-bold flex items-center gap-1.5 transition-all border border-blue-500/20"
                    title="Fotografar ou carregar imagem de guia médica"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Ler Guia com IA</span>
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  {Object.keys(formDraft).length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setFormDraft({});
                        localStorage.removeItem('fluxomed_form_draft');
                        showToast('success', 'Dados do formulário limpos.');
                      }}
                      className={cn(
                        "px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-all border cursor-pointer",
                        darkMode
                          ? "bg-red-500/10 border-red-500/20 text-red-400 hover:bg-red-500/20"
                          : "bg-red-50 border-red-200 text-red-600 hover:bg-red-100"
                      )}
                      title="Limpar dados preenchidos"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Limpar</span>
                    </button>
                  )}
                  <button type="button" onClick={() => { setIsFormOpen(false); setFormModalTab('general'); }} className="p-2 hover:bg-white/10 rounded-full transition-colors text-gray-400">
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Modal Tabs: Dados Gerais | SSVV & IMC | Condutas de Enfermagem */}
              <div className={cn(
                "flex items-center border-b px-4 sm:px-6 gap-2 sm:gap-4 overflow-x-auto text-xs font-bold transition-colors",
                darkMode ? "bg-white/[0.02] border-white/10" : "bg-gray-50/50 border-gray-100"
              )}>
                <button
                  type="button"
                  onClick={() => setFormModalTab('general')}
                  className={cn(
                    "py-3 border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap",
                    formModalTab === 'general'
                      ? "border-blue-600 text-blue-600 font-extrabold"
                      : "border-transparent text-gray-400 hover:text-gray-600"
                  )}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Dados Gerais</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFormModalTab('ssvv')}
                  className={cn(
                    "py-3 border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap",
                    formModalTab === 'ssvv'
                      ? "border-blue-600 text-blue-600 font-extrabold"
                      : "border-transparent text-gray-400 hover:text-gray-600"
                  )}
                >
                  <HeartPulse className="w-3.5 h-3.5 text-red-500" />
                  <span>SSVV & IMC</span>
                  {formDraft.vitalSigns?.bmi && (
                    <span className="text-[9px] px-1.5 py-0.2 rounded font-black bg-blue-500/10 text-blue-500">
                      {formDraft.vitalSigns.bmi}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setFormModalTab('nursing')}
                  className={cn(
                    "py-3 border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap",
                    formModalTab === 'nursing'
                      ? "border-blue-600 text-blue-600 font-extrabold"
                      : "border-transparent text-gray-400 hover:text-gray-600"
                  )}
                >
                  <Stethoscope className="w-3.5 h-3.5 text-purple-500" />
                  <span>Condutas de Enfermagem</span>
                  {formDraft.nursingCare && formDraft.nursingCare.length > 0 && (
                    <span className="text-[9px] px-1.5 py-0.2 rounded-full font-black bg-purple-500/15 text-purple-400">
                      {formDraft.nursingCare.length}
                    </span>
                  )}
                </button>
              </div>

              <form onSubmit={(e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                addTransfer({
                  ...formDraft,
                  recordType: (formData.get('recordType') as RecordType) || formDraft.recordType || 'Transferência',
                  status: (formData.get('status') as TransferStatus) || formDraft.status || 'Pendente',
                  createdAt: formData.get('createdAt') ? new Date(formData.get('createdAt') as string).toISOString() : (formDraft.createdAt || new Date().toISOString()),
                  patientName: (formData.get('patientName') as string) || formDraft.patientName || '',
                  patientAge: (formData.get('patientAge') as string) || formDraft.patientAge || '',
                  residentMunicipality: (formData.get('residentMunicipality') as string) || formDraft.residentMunicipality || '',
                  emergencyContact: (formData.get('emergencyContact') as string) || formDraft.emergencyContact || '',
                  diagnosis: (formData.get('diagnosis') as string) || formDraft.diagnosis || '',
                  specialty: (formData.get('specialty') as string) || formDraft.specialty || '',
                  medicalNotes: (formData.get('medicalNotes') as string) || formDraft.medicalNotes || '',
                  allergies: (formData.get('allergies') as string) || formDraft.allergies || '',
                  chronicDiseases: (formData.get('chronicDiseases') as string) || formDraft.chronicDiseases || '',
                  routineMedications: (formData.get('routineMedications') as string) || formDraft.routineMedications || '',
                  ambulanceType: (formData.get('ambulanceType') as AmbulanceType) || formDraft.ambulanceType || 'BASICA',
                  origin: (formData.get('origin') as string) || formDraft.origin || '',
                  destination: (formData.get('destination') as string) || formDraft.destination || '',
                  arrivalTimeAtDestination: formData.get('arrivalTimeAtDestination') ? new Date(formData.get('arrivalTimeAtDestination') as string).toISOString() : formDraft.arrivalTimeAtDestination,
                  vitalSigns: formDraft.vitalSigns,
                  nursingCare: formDraft.nursingCare,
                  nursingNotes: formDraft.nursingNotes,
                });
                setFormDraft({});
                setFormModalTab('general');
                }} 
                className={cn(
                  "p-4 sm:p-8 space-y-4 sm:space-y-6 max-h-[85vh] overflow-y-auto transition-colors",
                  darkMode ? "bg-black text-white" : "bg-white text-[#1a1a1a]"
                )}>
                  {formModalTab === 'general' && (
                  <div className="space-y-3 sm:space-y-4 animate-in fade-in duration-200">
                    <div className="grid grid-cols-2 gap-3 sm:gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Tipo de Atendimento</label>
                        <select 
                          name="recordType" 
                          value={formDraft.recordType || 'Transferência'}
                          onChange={handleDraftChange}
                          className={cn(
                            "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                            darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                          )}
                        >
                          <option value="Transferência">Transferência</option>
                          <option value="Contrarreferência">Contrarreferência</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Status Inicial</label>
                        <select 
                          name="status" 
                          value={formDraft.status || 'Pendente'}
                          onChange={handleDraftChange}
                          className={cn(
                            "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                            darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                          )}
                        >
                          <option value="Pendente">Pendente</option>
                          <option value="Equipe de suporte">Equipe de suporte</option>
                          <option value="Em Trânsito">Em Trânsito</option>
                          <option value="Exame">Em Exame</option>
                          <option value="Concluído">Concluído</option>
                          <option value="Transportado pela Equipe de Suporte">Transportado (Equipe de Suporte)</option>
                          <option value="Cancelado">Cancelado</option>
                          <option value="Evadiu-se">Evadiu-se</option>
                          <option value="Assinou termo">Assinou termo</option>
                          <option value="Recusou-se">Recusou-se</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 text-blue-500">Data de Registro</label>
                      <input 
                        type="datetime-local" 
                        name="createdAt" 
                        value={formDraft.createdAt || ''}
                        onChange={handleDraftChange}
                        className={cn(
                          "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                          darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                        )} 
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Informações do Paciente</label>
                      <div className="space-y-3">
                        <div className="grid grid-cols-3 gap-3">
                          <div className="col-span-2">
                            <input 
                              required 
                              name="patientName" 
                              value={formDraft.patientName || ''}
                              onChange={handleDraftChange}
                              placeholder="Nome Completo" 
                              className={cn(
                                "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                                darkMode ? "bg-white/5 border-white/10 placeholder:text-gray-600" : "bg-gray-50 border-gray-200"
                              )} 
                            />
                          </div>
                          <div>
                            <input 
                              name="patientAge" 
                              value={formDraft.patientAge || ''}
                              onChange={handleDraftChange}
                              placeholder="Idade" 
                              className={cn(
                                "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                                darkMode ? "bg-white/5 border-white/10 placeholder:text-gray-600" : "bg-gray-50 border-gray-200"
                              )} 
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <input 
                            name="emergencyContact" 
                            value={formDraft.emergencyContact || ''}
                            onChange={handleDraftChange}
                            placeholder="Contato de Emergência" 
                            className={cn(
                              "px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors col-span-2",
                              darkMode ? "bg-white/5 border-white/10 placeholder:text-gray-600" : "bg-gray-50 border-gray-200"
                            )} 
                          />
                        </div>
                        <div className="grid grid-cols-1 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Município de Residência</label>
                            <div className={cn(
                              "relative flex items-center border rounded-xl transition-colors",
                              darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                            )}>
                              <Building2 className="absolute left-3 w-4 h-4 text-gray-400" />
                              <input 
                                required 
                                name="residentMunicipality" 
                                value={formDraft.residentMunicipality || ''}
                                onChange={handleDraftChange}
                                placeholder="Cidade onde reside" 
                                className="w-full pl-9 pr-4 py-3 bg-transparent border-none text-sm focus:ring-0" 
                              />
                            </div>
                          </div>
                        </div>
                        <input 
                          required 
                          name="diagnosis" 
                          value={formDraft.diagnosis || ''}
                          onChange={handleDraftChange}
                          placeholder="Diagnóstico Inicial" 
                          className={cn(
                            "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                            darkMode ? "bg-white/5 border-white/10 placeholder:text-gray-600" : "bg-gray-50 border-gray-200"
                          )} 
                        />
                        <input 
                          required 
                          name="specialty" 
                          value={formDraft.specialty || ''}
                          onChange={handleDraftChange}
                          placeholder="Especialidade de Destino" 
                          className={cn(
                            "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                            darkMode ? "bg-white/5 border-white/10 placeholder:text-gray-600" : "bg-gray-50 border-gray-200"
                          )} 
                        />
                        <textarea 
                          name="medicalNotes" 
                          value={formDraft.medicalNotes || ''}
                          onChange={handleDraftChange}
                          placeholder="Observações Médicas / Histórico Relevante" 
                          rows={3} 
                          className={cn(
                            "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none resize-none transition-colors",
                            darkMode ? "bg-white/5 border-white/10 placeholder:text-gray-600" : "bg-gray-50 border-gray-200"
                          )} 
                        />
                        <div className="grid grid-cols-1 gap-3">
                          <input 
                            name="allergies" 
                            value={formDraft.allergies || ''}
                            onChange={handleDraftChange}
                            placeholder="Alergias" 
                            className={cn(
                              "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-amber-500/20 focus:outline-none transition-colors border-amber-500/20",
                              darkMode ? "bg-amber-500/5 placeholder:text-gray-600" : "bg-amber-50 placeholder:text-amber-400"
                            )} 
                          />
                          <input 
                            name="chronicDiseases" 
                            value={formDraft.chronicDiseases || ''}
                            onChange={handleDraftChange}
                            placeholder="Doenças Crônicas" 
                            className={cn(
                              "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                              darkMode ? "bg-white/5 border-white/10 placeholder:text-gray-600" : "bg-gray-50 border-gray-200"
                            )} 
                          />
                          <input 
                            name="routineMedications" 
                            value={formDraft.routineMedications || ''}
                            onChange={handleDraftChange}
                            placeholder="Medicações de Rotina" 
                            className={cn(
                              "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                              darkMode ? "bg-white/5 border-white/10 placeholder:text-gray-600" : "bg-gray-50 border-gray-200"
                            )} 
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Ambulância</label>
                        <select 
                          name="ambulanceType" 
                          value={formDraft.ambulanceType || 'BASICA'}
                          onChange={handleDraftChange}
                          className={cn(
                            "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                            darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                          )}
                        >
                          <option value="BASICA">BASICA</option>
                          <option value="USA">USA</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-3 pt-2">
                      <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider">Logística</label>
                      <div className="flex items-center gap-3">
                        <div className={cn(
                          "flex-1 px-4 py-3 border rounded-xl text-sm flex items-center gap-2 transition-colors",
                          darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                        )}>
                          <MapPin className="w-4 h-4 text-gray-400" /> 
                          <input 
                            name="origin" 
                            required 
                            value={formDraft.origin || ''}
                            onChange={handleDraftChange}
                            placeholder="Origem" 
                            className="bg-transparent border-none p-0 focus:ring-0 w-full text-current placeholder:text-gray-500" 
                          />
                        </div>
                        <ArrowRight className="w-4 h-4 text-gray-300" />
                        <div className={cn(
                          "flex-1 px-4 py-3 border rounded-xl text-sm flex items-center gap-2 transition-colors",
                          darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                        )}>
                          <Navigation className="w-4 h-4 text-gray-400" />
                          <input 
                            name="destination" 
                            required 
                            value={formDraft.destination || ''}
                            onChange={handleDraftChange}
                            placeholder="Destino" 
                            className="bg-transparent border-none p-0 focus:ring-0 w-full text-current placeholder:text-gray-500" 
                          />
                        </div>
                      </div>
                    </div>

                    <div className={cn(
                      "p-4 rounded-2xl border space-y-4",
                      darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                    )}>
                      <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest">Registros Manuais (Opcional)</label>
                      <div>
                        <label className="block text-[9px] font-bold text-gray-500 uppercase mb-1">Horário de Chegada</label>
                        <input 
                          type="datetime-local" 
                          name="arrivalTimeAtDestination" 
                          value={formDraft.arrivalTimeAtDestination || ''}
                          onChange={handleDraftChange}
                          className={cn(
                            "w-full px-2 py-2 border rounded-lg text-[10px] focus:ring-1 focus:ring-blue-500 focus:outline-none transition-colors",
                            darkMode ? "bg-black border-white/10" : "bg-white border-gray-200"
                          )} 
                        />
                      </div>
                    </div>
                  </div>
                  )}

                  {formModalTab === 'ssvv' && (
                    <VitalSignsTab
                      vitalSigns={formDraft.vitalSigns || {}}
                      onChange={(updated) => setFormDraft(prev => ({ ...prev, vitalSigns: updated }))}
                      darkMode={darkMode}
                    />
                  )}

                  {formModalTab === 'nursing' && (
                    <NursingCareTab
                      diagnosis={formDraft.diagnosis || ''}
                      ambulanceType={formDraft.ambulanceType || 'BASICA'}
                      nursingCare={formDraft.nursingCare || []}
                      nursingNotes={formDraft.nursingNotes || ''}
                      vitalSigns={formDraft.vitalSigns}
                      patientAge={formDraft.patientAge}
                      medicalNotes={formDraft.medicalNotes}
                      onChangeCare={(items) => setFormDraft(prev => ({ ...prev, nursingCare: items }))}
                      onChangeNotes={(notes) => setFormDraft(prev => ({ ...prev, nursingNotes: notes }))}
                      darkMode={darkMode}
                    />
                  )}

                <button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-2xl font-bold transition-all shadow-lg shadow-blue-600/20 active:scale-95">
                  Confirmar Início de Fluxo
                </button>
              </form>
            </motion.div>
          </div>
        )}

        {editingTransfer && (
          <div key="edit-record-modal" className="fixed inset-0 z-50 flex items-center justify-center p-6 sm:p-0">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => { setEditingTransfer(null); setEditModalTab('general'); }}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm" 
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className={cn(
                "w-full max-w-lg rounded-3xl shadow-2xl relative z-10 overflow-hidden",
                darkMode ? "bg-black" : "bg-white"
              )}
            >
              <div className={cn(
                "p-4 sm:p-6 border-b flex justify-between items-center transition-colors",
                darkMode ? "bg-[#111] border-white/5" : "bg-gray-50 border-gray-100"
              )}>
                <div className="flex items-center gap-3">
                  <h3 className="font-bold text-lg">Editar Registro</h3>
                  <button
                    type="button"
                    onClick={() => {
                      setScannerTarget('edit');
                      setIsScannerOpen(true);
                    }}
                    className="px-2.5 py-1 rounded-xl bg-blue-600/10 hover:bg-blue-600/20 text-blue-500 text-xs font-bold flex items-center gap-1.5 transition-all border border-blue-500/20"
                    title="Importar dados de foto de guia médica"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Ler Imagem (IA)</span>
                  </button>
                </div>
                <button onClick={() => { setEditingTransfer(null); setEditModalTab('general'); }} className="p-2 hover:bg-white/10 rounded-full transition-colors text-gray-400">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Tabs: Dados Gerais | SSVV & IMC | Condutas de Enfermagem */}
              <div className={cn(
                "flex items-center border-b px-4 sm:px-6 gap-2 sm:gap-4 overflow-x-auto text-xs font-bold transition-colors",
                darkMode ? "bg-white/[0.02] border-white/10" : "bg-gray-50/50 border-gray-100"
              )}>
                <button
                  type="button"
                  onClick={() => setEditModalTab('general')}
                  className={cn(
                    "py-3 border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap",
                    editModalTab === 'general'
                      ? "border-blue-600 text-blue-600 font-extrabold"
                      : "border-transparent text-gray-400 hover:text-gray-600"
                  )}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Dados Gerais</span>
                </button>

                <button
                  type="button"
                  onClick={() => setEditModalTab('ssvv')}
                  className={cn(
                    "py-3 border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap",
                    editModalTab === 'ssvv'
                      ? "border-blue-600 text-blue-600 font-extrabold"
                      : "border-transparent text-gray-400 hover:text-gray-600"
                  )}
                >
                  <HeartPulse className="w-3.5 h-3.5 text-red-500" />
                  <span>SSVV & IMC</span>
                  {editingTransfer.vitalSigns?.bmi && (
                    <span className="text-[9px] px-1.5 py-0.2 rounded font-black bg-blue-500/10 text-blue-500">
                      {editingTransfer.vitalSigns.bmi}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setEditModalTab('nursing')}
                  className={cn(
                    "py-3 border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap",
                    editModalTab === 'nursing'
                      ? "border-blue-600 text-blue-600 font-extrabold"
                      : "border-transparent text-gray-400 hover:text-gray-600"
                  )}
                >
                  <Stethoscope className="w-3.5 h-3.5 text-purple-500" />
                  <span>Condutas de Enfermagem</span>
                  {editingTransfer.nursingCare && editingTransfer.nursingCare.length > 0 && (
                    <span className="text-[9px] px-1.5 py-0.2 rounded-full font-black bg-purple-500/15 text-purple-400">
                      {editingTransfer.nursingCare.length}
                    </span>
                  )}
                </button>
              </div>

              <form onSubmit={(e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                updateTransfer({
                  ...editingTransfer,
                  recordType: (formData.get('recordType') as RecordType) || editingTransfer.recordType,
                  status: (formData.get('status') as TransferStatus) || editingTransfer.status,
                  createdAt: formData.get('createdAt') ? new Date(formData.get('createdAt') as string).toISOString() : editingTransfer.createdAt,
                  patientName: (formData.get('patientName') as string) || editingTransfer.patientName,
                  patientAge: (formData.get('patientAge') as string) || editingTransfer.patientAge,
                  residentMunicipality: (formData.get('residentMunicipality') as string) || editingTransfer.residentMunicipality,
                  emergencyContact: (formData.get('emergencyContact') as string) || editingTransfer.emergencyContact,
                  diagnosis: (formData.get('diagnosis') as string) || editingTransfer.diagnosis,
                  specialty: (formData.get('specialty') as string) || editingTransfer.specialty,
                  medicalNotes: (formData.get('medicalNotes') as string) || editingTransfer.medicalNotes,
                  allergies: (formData.get('allergies') as string) || editingTransfer.allergies,
                  chronicDiseases: (formData.get('chronicDiseases') as string) || editingTransfer.chronicDiseases,
                  routineMedications: (formData.get('routineMedications') as string) || editingTransfer.routineMedications,
                  ambulanceType: (formData.get('ambulanceType') as AmbulanceType) || editingTransfer.ambulanceType,
                  origin: (formData.get('origin') as string) || editingTransfer.origin,
                  destination: (formData.get('destination') as string) || editingTransfer.destination,
                  arrivalTimeAtDestination: formData.get('arrivalTimeAtDestination') ? new Date(formData.get('arrivalTimeAtDestination') as string).toISOString() : editingTransfer.arrivalTimeAtDestination,
                  vitalSigns: editingTransfer.vitalSigns,
                  nursingCare: editingTransfer.nursingCare,
                  nursingNotes: editingTransfer.nursingNotes,
                });
                setEditingTransfer(null);
                setEditModalTab('general');
              }} className={cn(
                "p-4 sm:p-8 space-y-4 sm:space-y-6 max-h-[85vh] overflow-y-auto transition-colors",
                darkMode ? "bg-black text-white" : "bg-white text-[#1a1a1a]"
              )}>
                {editModalTab === 'general' && (
                <div className="space-y-3 sm:space-y-4 animate-in fade-in duration-200">
                  <div className="grid grid-cols-2 gap-3 sm:gap-4">
                    <div>
                      <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Tipo de Atendimento</label>
                      <select name="recordType" defaultValue={editingTransfer.recordType} className={cn(
                        "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                        darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                      )}>
                        <option value="Transferência">Transferência</option>
                        <option value="Contrarreferência">Contrarreferência</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Status</label>
                      <select name="status" defaultValue={editingTransfer.status} className={cn(
                        "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                        darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                      )}>
                        <option value="Pendente">Pendente</option>
                        <option value="Equipe de suporte">Equipe de suporte</option>
                        <option value="Em Trânsito">Em Trânsito</option>
                        <option value="Exame">Em Exame</option>
                        <option value="Concluído">Concluído</option>
                        <option value="Transportado pela Equipe de Suporte">Transportado (Equipe de Suporte)</option>
                        <option value="Cancelado">Cancelado</option>
                        <option value="Evadiu-se">Evadiu-se</option>
                        <option value="Assinou termo">Assinou termo</option>
                        <option value="Recusou-se">Recusou-se</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 text-blue-500">Data de Registro</label>
                    <input type="datetime-local" name="createdAt" defaultValue={format(parseISO(editingTransfer.createdAt), "yyyy-MM-dd'T'HH:mm")} className={cn(
                      "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                      darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                    )} />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Informações do Paciente</label>
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-3">
                        <div className="col-span-2">
                          <input required name="patientName" defaultValue={editingTransfer.patientName} placeholder="Nome Completo" className={cn(
                            "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                            darkMode ? "bg-white/5 border-white/10 placeholder:text-gray-600" : "bg-gray-50 border-gray-200"
                          )} />
                        </div>
                        <div>
                          <input name="patientAge" defaultValue={editingTransfer.patientAge} placeholder="Idade" className={cn(
                            "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                            darkMode ? "bg-white/5 border-white/10 placeholder:text-gray-600" : "bg-gray-50 border-gray-200"
                          )} />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <input name="emergencyContact" defaultValue={editingTransfer.emergencyContact} placeholder="Contato de Emergência" className={cn(
                          "px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors col-span-2",
                          darkMode ? "bg-white/5 border-white/10 placeholder:text-gray-600" : "bg-gray-50 border-gray-200"
                        )} />
                      </div>
                      <div className="grid grid-cols-1 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Município de Residência</label>
                          <div className={cn(
                            "relative flex items-center border rounded-xl transition-colors",
                            darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                          )}>
                            <Building2 className="absolute left-3 w-4 h-4 text-gray-400" />
                            <input required name="residentMunicipality" defaultValue={editingTransfer.residentMunicipality} placeholder="Cidade onde reside" className="w-full pl-9 pr-4 py-3 bg-transparent border-none text-sm focus:ring-0" />
                          </div>
                        </div>
                      </div>
                      <input required name="diagnosis" defaultValue={editingTransfer.diagnosis} placeholder="Diagnóstico Inicial" className={cn(
                        "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                        darkMode ? "bg-white/5 border-white/10 placeholder:text-gray-600" : "bg-gray-50 border-gray-200"
                      )} />
                      <input required name="specialty" defaultValue={editingTransfer.specialty} placeholder="Especialidade de Destino" className={cn(
                        "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                        darkMode ? "bg-white/5 border-white/10 placeholder:text-gray-600" : "bg-gray-50 border-gray-200"
                      )} />
                      <textarea name="medicalNotes" defaultValue={editingTransfer.medicalNotes} placeholder="Observações Médicas / Histórico Relevante" rows={3} className={cn(
                        "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none resize-none transition-colors",
                        darkMode ? "bg-white/5 border-white/10 placeholder:text-gray-600" : "bg-gray-50 border-gray-200"
                      )} />
                      <div className="grid grid-cols-1 gap-3">
                        <input name="allergies" defaultValue={editingTransfer.allergies} placeholder="Alergias" className={cn(
                          "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-amber-500/20 focus:outline-none transition-colors border-amber-500/20",
                          darkMode ? "bg-amber-500/5 placeholder:text-gray-600" : "bg-amber-50 placeholder:text-amber-400"
                        )} />
                        <input name="chronicDiseases" defaultValue={editingTransfer.chronicDiseases} placeholder="Doenças Crônicas" className={cn(
                          "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                          darkMode ? "bg-white/5 border-white/10 placeholder:text-gray-600" : "bg-gray-50 border-gray-200"
                        )} />
                        <input name="routineMedications" defaultValue={editingTransfer.routineMedications} placeholder="Medicações de Rotina" className={cn(
                          "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                          darkMode ? "bg-white/5 border-white/10 placeholder:text-gray-600" : "bg-gray-50 border-gray-200"
                        )} />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Ambulância</label>
                      <select name="ambulanceType" defaultValue={editingTransfer.ambulanceType} className={cn(
                        "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors",
                        darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                      )}>
                        <option value="BASICA">BASICA</option>
                        <option value="USA">USA</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-3 pt-2">
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider">Logística</label>
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "flex-1 px-4 py-3 border rounded-xl text-sm flex items-center gap-2 transition-colors",
                        darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                      )}>
                        <MapPin className="w-4 h-4 text-gray-400" /> 
                        <input name="origin" required defaultValue={editingTransfer.origin} placeholder="Origem" className="bg-transparent border-none p-0 focus:ring-0 w-full text-current placeholder:text-gray-500" />
                      </div>
                      <ArrowRight className="w-4 h-4 text-gray-300" />
                      <div className={cn(
                        "flex-1 px-4 py-3 border rounded-xl text-sm flex items-center gap-2 transition-colors",
                        darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                      )}>
                        <Navigation className="w-4 h-4 text-gray-400" />
                        <input name="destination" required defaultValue={editingTransfer.destination} placeholder="Destino" className="bg-transparent border-none p-0 focus:ring-0 w-full text-current placeholder:text-gray-500" />
                      </div>
                    </div>
                  </div>

                  <div className={cn(
                    "p-4 rounded-2xl border space-y-4",
                    darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                  )}>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest">Registros Manuais (Opcional)</label>
                    <div>
                      <label className="block text-[9px] font-bold text-gray-500 uppercase mb-1">Horário de Chegada</label>
                      <input type="datetime-local" name="arrivalTimeAtDestination" defaultValue={editingTransfer.arrivalTimeAtDestination ? format(parseISO(editingTransfer.arrivalTimeAtDestination), "yyyy-MM-dd'T'HH:mm") : ''} className={cn(
                        "w-full px-2 py-2 border rounded-lg text-[10px] focus:ring-1 focus:ring-blue-500 focus:outline-none transition-colors",
                        darkMode ? "bg-black border-white/10" : "bg-white border-gray-200"
                      )} />
                    </div>
                  </div>
                </div>
                )}

                {editModalTab === 'ssvv' && (
                  <VitalSignsTab
                    vitalSigns={editingTransfer.vitalSigns || {}}
                    onChange={(updated) => setEditingTransfer(prev => prev ? ({ ...prev, vitalSigns: updated }) : null)}
                    darkMode={darkMode}
                  />
                )}

                {editModalTab === 'nursing' && (
                  <NursingCareTab
                    diagnosis={editingTransfer.diagnosis || ''}
                    ambulanceType={editingTransfer.ambulanceType || 'BASICA'}
                    nursingCare={editingTransfer.nursingCare || []}
                    nursingNotes={editingTransfer.nursingNotes || ''}
                    vitalSigns={editingTransfer.vitalSigns}
                    patientAge={editingTransfer.patientAge}
                    medicalNotes={editingTransfer.medicalNotes}
                    onChangeCare={(items) => setEditingTransfer(prev => prev ? ({ ...prev, nursingCare: items }) : null)}
                    onChangeNotes={(notes) => setEditingTransfer(prev => prev ? ({ ...prev, nursingNotes: notes }) : null)}
                    darkMode={darkMode}
                  />
                )}

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => deleteTransfer(editingTransfer.id)}
                    className={cn(
                      "px-4 py-4 rounded-2xl font-bold transition-all active:scale-95 flex items-center justify-center gap-2 border",
                      darkMode
                        ? "bg-red-500/10 border-red-500/20 text-red-400 hover:bg-red-500/20"
                        : "bg-red-50 border-red-200 text-red-600 hover:bg-red-100"
                    )}
                    title="Excluir Registro"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span className="hidden sm:inline">Excluir</span>
                  </button>
                  <button type="submit" className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-2xl font-bold transition-all shadow-lg shadow-blue-600/20 active:scale-95">
                    Salvar Alterações
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {cancellingTransferId && (
          <div key="cancel-record-modal" className="fixed inset-0 z-[60] flex items-center justify-center p-6 sm:p-0">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCancellingTransferId(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm" 
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className={cn(
                "w-full max-w-md rounded-3xl shadow-2xl relative z-10 overflow-hidden",
                darkMode ? "bg-black" : "bg-white"
              )}
            >
              <div className={cn(
                "p-4 sm:p-6 border-b flex justify-between items-center transition-colors",
                darkMode ? "bg-red-950/20 border-red-900/10" : "bg-red-50 border-red-100"
              )}>
                <h3 className="font-bold text-base sm:text-lg text-red-600 flex items-center gap-2">
                  <AlertCircle className="w-5 h-5" /> Encerrar Registro
                </h3>
                <button onClick={() => setCancellingTransferId(null)} className="p-2 hover:bg-white/10 rounded-full transition-colors text-gray-400">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={(e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                const status = formData.get('status') as TransferStatus;
                updateStatus(cancellingTransferId, status, {
                  reason: status === 'Cancelado' ? formData.get('reason') as CancellationReason : undefined,
                  notes: formData.get('notes') as string
                });
              }} className="p-4 sm:p-8 space-y-4 sm:space-y-6">
                <div className="space-y-3 sm:space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Status de Encerramento</label>
                    <select name="status" required className={cn(
                      "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-red-500/20 focus:outline-none transition-colors",
                      darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                    )} onChange={(e) => {
                      const reasonDiv = document.getElementById('reason-select-container');
                      if (reasonDiv) {
                        reasonDiv.style.display = e.target.value === 'Cancelado' ? 'block' : 'none';
                      }
                    }}>
                      <option value="Cancelado">Cancelado</option>
                      <option value="Evadiu-se">Evadiu-se</option>
                      <option value="Assinou termo">Assinou termo</option>
                      <option value="Recusou-se">Recusou-se</option>
                    </select>
                  </div>
                  <div id="reason-select-container">
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Motivo do Cancelamento</label>
                    <select name="reason" className={cn(
                      "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-red-500/20 focus:outline-none transition-colors",
                      darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                    )}>
                      <option value="Evasão do Paciente">Evasão do Paciente</option>
                      <option value="Recusa do Paciente">Recusa do Paciente</option>
                      <option value="Alta a Termo">Alta a Termo</option>
                      <option value="Outro">Outro Motivo</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Observações Adicionais</label>
                    <textarea name="notes" placeholder="Detalhes sobre o encerramento do fluxo..." rows={3} className={cn(
                      "w-full px-4 py-3 border rounded-xl text-sm focus:ring-2 focus:ring-red-500/20 focus:outline-none resize-none transition-colors",
                      darkMode ? "bg-white/5 border-white/10 placeholder:text-gray-600" : "bg-gray-50 border-gray-200"
                    )} />
                  </div>
                </div>
                <button type="submit" className="w-full bg-red-600 hover:bg-red-700 text-white py-4 rounded-2xl font-bold transition-all shadow-lg shadow-red-600/20 active:scale-95">
                  Confirmar Cancelamento
                </button>
              </form>
            </motion.div>
          </div>
        )}

        {deletingTransfer && (
          <div key="delete-transfer-modal" className="fixed inset-0 z-[70] flex items-center justify-center p-6 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isDeletingTransfer && setDeletingTransfer(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className={cn(
                "w-full max-w-md rounded-3xl shadow-2xl relative z-10 overflow-hidden border",
                darkMode ? "bg-[#0f0f0f] border-white/10 text-white" : "bg-white border-gray-100 text-[#1a1a1a]"
              )}
            >
              <div className={cn(
                "p-5 border-b flex items-center justify-between",
                darkMode ? "bg-red-950/30 border-red-900/20" : "bg-red-50 border-red-100"
              )}>
                <h3 className="font-bold text-base sm:text-lg text-red-600 flex items-center gap-2">
                  <Trash2 className="w-5 h-5" /> Excluir Registro
                </h3>
                <button
                  type="button"
                  disabled={isDeletingTransfer}
                  onClick={() => setDeletingTransfer(null)}
                  className="p-2 hover:bg-black/5 dark:hover:bg-white/10 rounded-full transition-colors text-gray-400 disabled:opacity-50"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 space-y-5">
                <div className="space-y-2">
                  <p className={cn("text-sm font-medium leading-relaxed", darkMode ? "text-gray-300" : "text-gray-700")}>
                    Tem certeza que deseja excluir permanentemente este registro?
                  </p>
                  <div className={cn(
                    "p-3.5 rounded-2xl border text-xs space-y-1",
                    darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                  )}>
                    <p className="font-bold text-sm truncate">{deletingTransfer.patientName || 'Paciente sem nome'}</p>
                    <p className={cn("truncate", darkMode ? "text-gray-400" : "text-gray-500")}>
                      {deletingTransfer.diagnosis || deletingTransfer.recordType} • {deletingTransfer.status}
                    </p>
                  </div>
                  <p className="text-xs text-red-500 font-semibold">
                    Esta ação não poderá ser desfeita.
                  </p>
                </div>

                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={isDeletingTransfer}
                    onClick={() => setDeletingTransfer(null)}
                    className={cn(
                      "flex-1 py-3.5 rounded-2xl text-xs font-bold transition-all border active:scale-95 disabled:opacity-50",
                      darkMode ? "bg-white/5 border-white/10 text-gray-300 hover:bg-white/10" : "bg-gray-100 border-gray-200 text-gray-700 hover:bg-gray-200"
                    )}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={isDeletingTransfer}
                    onClick={confirmDeleteTransfer}
                    className="flex-1 py-3.5 rounded-2xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white transition-all shadow-lg shadow-red-600/20 active:scale-95 disabled:opacity-60 flex items-center justify-center gap-2"
                  >
                    <Trash2 className="w-4 h-4" />
                    {isDeletingTransfer ? 'Excluindo...' : 'Confirmar Exclusão'}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {pendingImportData && (
          <div key="import-backup-modal" className="fixed inset-0 z-[70] flex items-center justify-center p-6 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPendingImportData(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className={cn(
                "w-full max-w-md rounded-3xl shadow-2xl relative z-10 overflow-hidden border",
                darkMode ? "bg-[#0f0f0f] border-white/10 text-white" : "bg-white border-gray-100 text-[#1a1a1a]"
              )}
            >
              <div className={cn(
                "p-5 border-b flex items-center justify-between",
                darkMode ? "bg-blue-950/30 border-blue-900/20" : "bg-blue-50 border-blue-100"
              )}>
                <h3 className="font-bold text-base sm:text-lg text-blue-600 flex items-center gap-2">
                  <Download className="w-5 h-5" /> Importar Backup
                </h3>
                <button
                  type="button"
                  onClick={() => setPendingImportData(null)}
                  className="p-2 hover:bg-black/5 dark:hover:bg-white/10 rounded-full transition-colors text-gray-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 space-y-5">
                <p className={cn("text-sm leading-relaxed", darkMode ? "text-gray-300" : "text-gray-700")}>
                  Deseja importar <strong>{pendingImportData.length}</strong> registros? Isso irá mesclar com seus dados atuais sem duplicar IDs existentes.
                </p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setPendingImportData(null)}
                    className={cn(
                      "flex-1 py-3.5 rounded-2xl text-xs font-bold transition-all border active:scale-95",
                      darkMode ? "bg-white/5 border-white/10 text-gray-300 hover:bg-white/10" : "bg-gray-100 border-gray-200 text-gray-700 hover:bg-gray-200"
                    )}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={confirmImportData}
                    className="flex-1 py-3.5 rounded-2xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition-all shadow-lg shadow-blue-600/20 active:scale-95"
                  >
                    Importar Registros
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        <DocumentScannerModal 
          isOpen={isScannerOpen} 
          onClose={() => setIsScannerOpen(false)} 
          onApplyData={handleApplyExtractedData} 
          darkMode={darkMode} 
        />

        {toastMessage && (
          <motion.div
            key="app-toast-banner"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            className={cn(
              "fixed bottom-6 right-6 z-[80] px-4 py-3 rounded-2xl shadow-2xl border text-xs font-bold flex items-center gap-2.5",
              toastMessage.type === 'success'
                ? (darkMode ? "bg-emerald-950/90 border-emerald-500/30 text-emerald-300" : "bg-emerald-600 border-emerald-500 text-white")
                : (darkMode ? "bg-red-950/90 border-red-500/30 text-red-300" : "bg-red-600 border-red-500 text-white")
            )}
          >
            {toastMessage.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{toastMessage.text}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const StatusStepper = ({ status, hasClearance, darkMode }: { status: TransferStatus, hasClearance?: boolean, darkMode?: boolean }) => {
  const steps = (status === 'Exame' || hasClearance)
    ? ['Pendente', 'Equipe de suporte', 'Em Trânsito', 'Exame', 'Concluído']
    : ['Pendente', 'Equipe de suporte', 'Em Trânsito', 'Concluído'];
  
  const currentIndex = steps.indexOf(status);
  const isTerminal = ['Concluído', 'Cancelado', 'Evadiu-se', 'Assinou termo', 'Recusou-se', 'Transportado pela Equipe de Suporte'].includes(status);

  return (
    <div className={cn("flex items-center w-full mt-2 sm:mt-4 px-2", isTerminal ? "mb-4" : "mb-6 sm:mb-8")}>
      {steps.map((step, idx) => (
        <React.Fragment key={step}>
          <div className="flex flex-col items-center relative z-10">
            <div className={cn(
              "w-2.5 h-2.5 rounded-full border-2 transition-all duration-500",
              idx <= currentIndex ? "bg-blue-600 border-blue-600 scale-125 shadow-[0_0_8px_rgba(37,99,235,0.4)]" : (darkMode ? "bg-black border-white/10" : "bg-white border-gray-200")
            )} />
            <span className={cn(
              "text-[7px] font-bold uppercase mt-2 absolute -bottom-5 whitespace-nowrap tracking-tighter transition-colors",
              idx <= currentIndex ? "text-blue-600" : (darkMode ? "text-gray-600" : "text-gray-300")
            )}>
              {step}
            </span>
          </div>
          {idx < steps.length - 1 && (
            <div className={cn(
              "flex-1 h-0.5 mx-1.5 relative rounded-full",
              darkMode ? "bg-white/5" : "bg-gray-100"
            )}>
              <div 
                className="absolute inset-0 bg-blue-600 transition-all duration-500 rounded-full" 
                style={{ width: idx < currentIndex ? '100%' : '0%' }}
              />
            </div>
          )}
        </React.Fragment>
      ))}
    </div>
  );
};

const StatCard = ({ label, value, icon, trend, darkMode }: { label: string, value: string | number, icon: React.ReactNode, trend?: string, darkMode?: boolean }) => (
  <div className={cn(
    "p-4 sm:p-6 rounded-3xl border shadow-sm transition-colors",
    darkMode ? "bg-white/5 border-white/10" : "bg-white border-gray-100"
  )}>
    <div className="flex items-center justify-between mb-3 sm:mb-4">
      <div className={cn("p-2 rounded-xl", darkMode ? "bg-white/5" : "bg-gray-50")}>{icon}</div>
      {trend && (
        <span className={cn(
          "text-[10px] font-bold px-2 py-0.5 rounded-full",
          darkMode ? "text-emerald-400 bg-emerald-400/10" : "text-emerald-600 bg-emerald-50"
        )}>
          {trend}
        </span>
      )}
    </div>
    <p className="text-[8px] sm:text-[10px] font-bold text-gray-400 uppercase tracking-widest">{label}</p>
    <p className="text-lg sm:text-2xl font-bold mt-0.5 sm:mt-1 tracking-tight">{value}</p>
  </div>
);

interface TransferCardProps {
  transfer: PatientTransfer;
  onUpdateStatus: (id: string, status: TransferStatus, cancelDetails?: any) => void;
  onUpdateTransfer?: (transfer: PatientTransfer) => void;
  onCancel: (id: string) => void;
  onClearance: (id: string, name: string) => void;
  onReceive: (id: string, name: string, role: string) => void;
  onEdit: (transfer: PatientTransfer) => void;
  onDelete: (idOrTransfer: string | PatientTransfer) => void;
  darkMode: boolean;
}

const TransferCard: React.FC<TransferCardProps> = ({ 
  transfer, 
  onUpdateStatus,
  onUpdateTransfer,
  onCancel,
  onClearance,
  onReceive,
  onEdit,
  onDelete,
  darkMode
}) => {
  const [showClearanceInput, setShowClearanceInput] = useState(false);
  const [showReceivingInput, setShowReceivingInput] = useState(false);
  const [profName, setProfName] = useState('');
  const [recRole, setRecRole] = useState('');
  const [isExpanded, setIsExpanded] = useState(false);
  const [expandedSubTab, setExpandedSubTab] = useState<'ssvv' | 'nursing' | 'profile'>('ssvv');

  const statusColors = {
    'Pendente': darkMode ? 'bg-amber-400/10 text-amber-400 border-amber-400/10' : 'bg-amber-100 text-amber-700 border-amber-200',
    'Equipe de suporte': darkMode ? 'bg-indigo-400/10 text-indigo-400 border-indigo-400/10' : 'bg-indigo-100 text-indigo-700 border-indigo-200',
    'Em Trânsito': darkMode ? 'bg-blue-400/10 text-blue-400 border-blue-400/10' : 'bg-blue-100 text-blue-700 border-blue-200',
    'Exame': darkMode ? 'bg-purple-400/10 text-purple-400 border-purple-400/10' : 'bg-purple-100 text-purple-700 border-purple-200',
    'Concluído': darkMode ? 'bg-emerald-400/10 text-emerald-400 border-emerald-400/10' : 'bg-emerald-100 text-emerald-700 border-emerald-200',
    'Cancelado': darkMode ? 'bg-gray-400/10 text-gray-400 border-gray-400/10' : 'bg-gray-100 text-gray-700 border-gray-200',
    'Evadiu-se': darkMode ? 'bg-red-400/10 text-red-400 border-red-400/10' : 'bg-red-100 text-red-700 border-red-200',
    'Assinou termo': darkMode ? 'bg-orange-400/10 text-orange-400 border-orange-400/10' : 'bg-orange-100 text-orange-700 border-orange-200',
    'Recusou-se': darkMode ? 'bg-rose-400/10 text-rose-400 border-rose-400/10' : 'bg-rose-100 text-rose-700 border-rose-200',
    'Transportado pela Equipe de Suporte': darkMode ? 'bg-emerald-400/10 text-emerald-400 border-emerald-400/10' : 'bg-emerald-100 text-emerald-700 border-emerald-200',
  };

  const getStatusIcon = (status: TransferStatus) => {
    switch (status) {
      case 'Pendente': return <Clock className="w-4 h-4" />;
      case 'Equipe de suporte': return <Users className="w-4 h-4" />;
      case 'Em Trânsito': return <Navigation className="w-4 h-4 animate-pulse" />;
      case 'Exame': return <Stethoscope className="w-4 h-4" />;
      case 'Concluído': 
      case 'Transportado pela Equipe de Suporte':
        return <CheckCircle2 className="w-4 h-4" />;
      case 'Evadiu-se':
      case 'Assinou termo':
      case 'Recusou-se':
      case 'Cancelado':
        return <AlertCircle className="w-4 h-4" />;
      default: return null;
    }
  }

  const formatShortTime = (iso?: string) => {
    if (!iso) return '--:--';
    return format(parseISO(iso), 'HH:mm');
  }

  const vs = transfer.vitalSigns;
  const hasVitals = vs && Object.values(vs).some(v => v !== undefined && v !== '');
  const careList = transfer.nursingCare || [];
  const completedCareCount = careList.filter(c => c.isCompleted).length;

  const handleToggleCareItem = (itemKey: string) => {
    if (!onUpdateTransfer) return;
    const updatedCare = careList.map(item => {
      const key = item.id || item.action;
      return key === itemKey ? { ...item, isCompleted: !item.isCompleted } : item;
    });
    onUpdateTransfer({
      ...transfer,
      nursingCare: updatedCare,
    });
  };

  return (
    <motion.div 
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className={cn(
        "rounded-3xl border shadow-sm hover:shadow-md transition-all overflow-hidden cursor-pointer",
        darkMode ? "bg-white/5 border-white/10" : "bg-white border-gray-100",
        isExpanded && (darkMode ? "ring-2 ring-blue-500/30" : "ring-2 ring-blue-500/10 shadow-lg")
      )}
      onClick={() => setIsExpanded(!isExpanded)}
    >
      <div className="p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-3">
          <div className="flex items-center gap-3">
            <div className={cn("p-3 rounded-2xl relative shrink-0", darkMode ? "bg-white/5" : "bg-gray-100")}>
              <User className="text-gray-400 w-6 h-6" />
              <div className={cn("absolute -bottom-1 -right-1 rounded-full p-0.5 border", darkMode ? "bg-black border-white/10" : "bg-white border-gray-100")}>
                {isExpanded ? <ChevronUp className="w-3 h-3 text-blue-600" /> : <ChevronDown className="w-3 h-3 text-gray-400" />}
              </div>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className={cn(
                  "text-[8px] font-black uppercase px-1.5 py-0.5 rounded tracking-widest shrink-0",
                  transfer.recordType === 'Transferência' ? "bg-blue-600 text-white" : "bg-purple-600 text-white"
                )}>
                  {transfer.recordType}
                </span>
                <span className={cn(
                  "text-[8px] font-black uppercase px-1.5 py-0.5 rounded tracking-widest shrink-0 border",
                  transfer.ambulanceType === 'USA' ? "bg-red-500/10 border-red-500/30 text-red-500 font-extrabold" : "bg-blue-500/10 border-blue-500/20 text-blue-600"
                )}>
                  {transfer.ambulanceType || 'BASICA'}
                </span>
                <h4 className="font-bold text-base leading-none truncate">
                  {transfer.patientName} {transfer.patientAge && <span className="text-gray-400 font-medium text-xs ml-1">({transfer.patientAge})</span>}
                </h4>
                {!isExpanded && <span className="text-[7px] font-black text-blue-500/60 uppercase tracking-tighter block mt-1">Clique para Detalhes</span>}
              </div>
              <div className="flex items-center gap-2 overflow-hidden">
                <p className={cn("text-xs font-medium truncate", darkMode ? "text-gray-400" : "text-gray-500")}>
                  {transfer.residentMunicipality && <span className="mr-1 inline-flex items-center gap-0.5 shrink-0"><Building2 className="w-3 h-3" /> {transfer.residentMunicipality} •</span>}
                  <span className="truncate font-semibold">{transfer.diagnosis}</span>
                </p>
                {transfer.medicalNotes && (
                  <div className="flex items-center gap-1 text-[10px] bg-amber-50 text-amber-600 px-1.5 py-0.5 rounded-full font-bold uppercase shadow-sm shrink-0">
                    <FileText className="w-2.5 h-2.5" /> Notas
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-3 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-0 border-gray-100 dark:border-white/5">
            <div className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-extrabold border uppercase tracking-wider shrink-0",
              statusColors[transfer.status]
            )}>
              {getStatusIcon(transfer.status)}
              {transfer.status}
            </div>
            <div className="flex items-center gap-2">
              <button 
                onClick={(e) => { e.stopPropagation(); onEdit(transfer); }}
                className={cn("p-2 sm:p-1.5 rounded-xl transition-all border shadow-sm active:scale-95", darkMode ? "bg-white/5 border-white/10 text-gray-500 hover:text-white" : "bg-white border-gray-100 text-gray-400 hover:text-gray-600")}
                title="Editar"
              >
                <Edit2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
              <button 
                type="button"
                onClick={(e) => { e.stopPropagation(); onDelete(transfer); }}
                className={cn(
                  "p-2 sm:p-1.5 rounded-xl transition-all border shadow-sm active:scale-95 cursor-pointer",
                  darkMode
                    ? "bg-red-500/15 border-red-500/30 text-red-400 hover:bg-red-500/25 hover:text-red-300"
                    : "bg-red-50 border-red-200 text-red-500 hover:bg-red-500 hover:text-white hover:border-red-500"
                )}
                title="Excluir registro"
                aria-label="Excluir registro"
              >
                <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Vital signs quick badge strip */}
        {(hasVitals || (careList && careList.length > 0)) && (
          <div className="flex flex-wrap items-center gap-1.5 mb-3 text-[10px] font-medium" onClick={(e) => e.stopPropagation()}>
            {vs?.bloodPressure && (
              <span className={cn("px-2 py-0.5 rounded-lg border font-bold flex items-center gap-1", darkMode ? "bg-red-500/10 border-red-500/20 text-red-400" : "bg-red-50 border-red-200 text-red-700")}>
                <HeartPulse className="w-3 h-3" /> PA: {vs.bloodPressure}
              </span>
            )}
            {vs?.heartRate && (
              <span className={cn("px-2 py-0.5 rounded-lg border font-bold flex items-center gap-1", darkMode ? "bg-rose-500/10 border-rose-500/20 text-rose-400" : "bg-rose-50 border-rose-200 text-rose-700")}>
                <Activity className="w-3 h-3" /> FC: {vs.heartRate} bpm
              </span>
            )}
            {vs?.oxygenSaturation && (
              <span className={cn("px-2 py-0.5 rounded-lg border font-bold flex items-center gap-1", darkMode ? "bg-blue-500/10 border-blue-500/20 text-blue-400" : "bg-blue-50 border-blue-200 text-blue-700")}>
                <Droplets className="w-3 h-3" /> SpO2: {vs.oxygenSaturation}%
              </span>
            )}
            {vs?.temperature && (
              <span className={cn("px-2 py-0.5 rounded-lg border font-bold flex items-center gap-1", darkMode ? "bg-amber-500/10 border-amber-500/20 text-amber-400" : "bg-amber-50 border-amber-200 text-amber-700")}>
                <Thermometer className="w-3 h-3" /> T: {vs.temperature}°C
              </span>
            )}
            {vs?.glucose && (
              <span className={cn("px-2 py-0.5 rounded-lg border font-bold flex items-center gap-1", darkMode ? "bg-teal-500/10 border-teal-500/20 text-teal-400" : "bg-teal-50 border-teal-200 text-teal-700")}>
                <Droplets className="w-3 h-3" /> Glic: {vs.glucose} mg/dL
              </span>
            )}
            {vs?.bmi && (
              <span className={cn("px-2 py-0.5 rounded-lg border font-bold flex items-center gap-1", darkMode ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" : "bg-emerald-50 border-emerald-200 text-emerald-700")}>
                <Scale className="w-3 h-3" /> IMC: {vs.bmi} {vs.bmiClassification ? `(${vs.bmiClassification})` : ''}
              </span>
            )}
            {careList.length > 0 && (
              <span className={cn("px-2 py-0.5 rounded-lg border font-bold flex items-center gap-1 ml-auto", darkMode ? "bg-purple-500/10 border-purple-500/20 text-purple-400" : "bg-purple-50 border-purple-200 text-purple-700")}>
                <Stethoscope className="w-3 h-3" /> {completedCareCount}/{careList.length} Condutas
              </span>
            )}
          </div>
        )}

        <StatusStepper status={transfer.status} hasClearance={!!transfer.professionalClearance} darkMode={darkMode} />

        <AnimatePresence>
          {isExpanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Inner Sub-Tabs */}
              <div className={cn(
                "flex items-center gap-2 border-b mt-4 mb-4 pb-2 text-xs font-bold transition-colors",
                darkMode ? "border-white/10" : "border-gray-100"
              )}>
                <button
                  type="button"
                  onClick={() => setExpandedSubTab('ssvv')}
                  className={cn(
                    "px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5",
                    expandedSubTab === 'ssvv'
                      ? "bg-red-500 text-white shadow-sm"
                      : (darkMode ? "text-gray-400 hover:bg-white/5" : "text-gray-500 hover:bg-gray-100")
                  )}
                >
                  <HeartPulse className="w-3.5 h-3.5" />
                  <span>SSVV & Biometria (IMC)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setExpandedSubTab('nursing')}
                  className={cn(
                    "px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5",
                    expandedSubTab === 'nursing'
                      ? "bg-purple-600 text-white shadow-sm"
                      : (darkMode ? "text-gray-400 hover:bg-white/5" : "text-gray-500 hover:bg-gray-100")
                  )}
                >
                  <Stethoscope className="w-3.5 h-3.5" />
                  <span>Condutas ({careList.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setExpandedSubTab('profile')}
                  className={cn(
                    "px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5",
                    expandedSubTab === 'profile'
                      ? "bg-blue-600 text-white shadow-sm"
                      : (darkMode ? "text-gray-400 hover:bg-white/5" : "text-gray-500 hover:bg-gray-100")
                  )}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Perfil Clínico & Histórico</span>
                </button>
              </div>

              {/* Sub-tab 1: SSVV & IMC */}
              {expandedSubTab === 'ssvv' && (
                <div className="space-y-4 mb-6 pt-1 animate-in fade-in duration-200">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {/* Temperature */}
                    <div className={cn("p-3 rounded-2xl border", darkMode ? "bg-amber-500/5 border-amber-500/10" : "bg-amber-50/50 border-amber-100")}>
                      <div className="flex items-center gap-1.5 text-amber-500 mb-1">
                        <Thermometer className="w-3.5 h-3.5" />
                        <span className="text-[9px] font-bold uppercase tracking-wider">Temperatura (T)</span>
                      </div>
                      <p className="text-base font-extrabold">{vs?.temperature ? `${vs.temperature} °C` : '--'}</p>
                    </div>

                    {/* Heart Rate */}
                    <div className={cn("p-3 rounded-2xl border", darkMode ? "bg-rose-500/5 border-rose-500/10" : "bg-rose-50/50 border-rose-100")}>
                      <div className="flex items-center gap-1.5 text-rose-500 mb-1">
                        <HeartPulse className="w-3.5 h-3.5" />
                        <span className="text-[9px] font-bold uppercase tracking-wider">Freq. Cardíaca (FC)</span>
                      </div>
                      <p className="text-base font-extrabold">{vs?.heartRate ? `${vs.heartRate} bpm` : '--'}</p>
                    </div>

                    {/* Respiratory Rate */}
                    <div className={cn("p-3 rounded-2xl border", darkMode ? "bg-teal-500/5 border-teal-500/10" : "bg-teal-50/50 border-teal-100")}>
                      <div className="flex items-center gap-1.5 text-teal-500 mb-1">
                        <Activity className="w-3.5 h-3.5" />
                        <span className="text-[9px] font-bold uppercase tracking-wider">Freq. Respiratória (FR)</span>
                      </div>
                      <p className="text-base font-extrabold">{vs?.respiratoryRate ? `${vs.respiratoryRate} irpm` : '--'}</p>
                    </div>

                    {/* Blood Pressure */}
                    <div className={cn("p-3 rounded-2xl border", darkMode ? "bg-red-500/5 border-red-500/10" : "bg-red-50/50 border-red-100")}>
                      <div className="flex items-center gap-1.5 text-red-500 mb-1">
                        <Activity className="w-3.5 h-3.5" />
                        <span className="text-[9px] font-bold uppercase tracking-wider">Pressão Arterial (PA)</span>
                      </div>
                      <p className="text-base font-extrabold">{vs?.bloodPressure ? `${vs.bloodPressure} mmHg` : '--'}</p>
                    </div>

                    {/* Capillary Glucose */}
                    <div className={cn("p-3 rounded-2xl border", darkMode ? "bg-indigo-500/5 border-indigo-500/10" : "bg-indigo-50/50 border-indigo-100")}>
                      <div className="flex items-center gap-1.5 text-indigo-500 mb-1">
                        <Droplets className="w-3.5 h-3.5" />
                        <span className="text-[9px] font-bold uppercase tracking-wider">Glicemia Capilar</span>
                      </div>
                      <p className="text-base font-extrabold">{vs?.glucose ? `${vs.glucose} mg/dL` : '--'}</p>
                    </div>

                    {/* Oxygen Saturation */}
                    <div className={cn("p-3 rounded-2xl border", darkMode ? "bg-blue-500/5 border-blue-500/10" : "bg-blue-50/50 border-blue-100")}>
                      <div className="flex items-center gap-1.5 text-blue-500 mb-1">
                        <Activity className="w-3.5 h-3.5" />
                        <span className="text-[9px] font-bold uppercase tracking-wider">Saturação (SpO2)</span>
                      </div>
                      <p className="text-base font-extrabold">{vs?.oxygenSaturation ? `${vs.oxygenSaturation} %` : '--'}</p>
                    </div>

                    {/* Weight */}
                    <div className={cn("p-3 rounded-2xl border", darkMode ? "bg-purple-500/5 border-purple-500/10" : "bg-purple-50/50 border-purple-100")}>
                      <div className="flex items-center gap-1.5 text-purple-500 mb-1">
                        <Scale className="w-3.5 h-3.5" />
                        <span className="text-[9px] font-bold uppercase tracking-wider">Peso (kg)</span>
                      </div>
                      <p className="text-base font-extrabold">{vs?.weight ? `${vs.weight} kg` : '--'}</p>
                    </div>

                    {/* Height */}
                    <div className={cn("p-3 rounded-2xl border", darkMode ? "bg-purple-500/5 border-purple-500/10" : "bg-purple-50/50 border-purple-100")}>
                      <div className="flex items-center gap-1.5 text-purple-500 mb-1">
                        <Ruler className="w-3.5 h-3.5" />
                        <span className="text-[9px] font-bold uppercase tracking-wider">Altura</span>
                      </div>
                      <p className="text-base font-extrabold">{vs?.height ? `${vs.height}` : '--'}</p>
                    </div>
                  </div>

                  {/* IMC Block */}
                  <div className={cn(
                    "p-4 rounded-2xl border flex flex-col sm:flex-row items-center justify-between gap-4 transition-colors",
                    vs?.bmi
                      ? (darkMode ? "bg-gradient-to-r from-blue-900/20 to-indigo-900/20 border-blue-500/20" : "bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-100")
                      : (darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-100")
                  )}>
                    <div className="flex items-center gap-3">
                      <div className="p-3 rounded-xl bg-blue-600 text-white">
                        <Scale className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Índice de Massa Corporal (IMC Calculado)</p>
                        <div className="flex items-baseline gap-2">
                          <span className="text-2xl font-black text-blue-600">
                            {vs?.bmi ? `${vs.bmi} kg/m²` : 'Não Calculado'}
                          </span>
                          {vs?.bmiClassification && (
                            <span className={cn(
                              "text-xs font-bold px-2.5 py-0.5 rounded-full border",
                              vs.bmiClassification.includes('Normal') || vs.bmiClassification.includes('Eutrofia')
                                ? (darkMode ? "bg-emerald-500/20 border-emerald-500/30 text-emerald-400" : "bg-emerald-100 border-emerald-200 text-emerald-800")
                                : vs.bmiClassification.includes('Sobrepeso')
                                  ? (darkMode ? "bg-amber-500/20 border-amber-500/30 text-amber-400" : "bg-amber-100 border-amber-200 text-amber-800")
                                  : (darkMode ? "bg-red-500/20 border-red-500/30 text-red-400" : "bg-red-100 border-red-200 text-red-800")
                            )}>
                              {vs.bmiClassification}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    {(!vs?.weight || !vs?.height) && (
                      <p className="text-xs text-gray-400 italic">Preencha Peso e Altura no Registro ou Edição para calcular automaticamente.</p>
                    )}
                  </div>
                </div>
              )}

              {/* Sub-tab 2: Nursing Conducts */}
              {expandedSubTab === 'nursing' && (
                <div className="space-y-4 mb-6 pt-1 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <h5 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 text-purple-600">
                        <Stethoscope className="w-4 h-4" /> Plano de Cuidados & Condutas de Enfermagem
                      </h5>
                      <p className="text-[11px] text-gray-400">
                        Clique na caixa para assinalar condutas realizadas durante o transporte.
                      </p>
                    </div>
                    {careList.length > 0 && (
                      <span className={cn(
                        "text-xs font-black px-2.5 py-1 rounded-xl border",
                        completedCareCount === careList.length
                          ? (darkMode ? "bg-emerald-500/20 border-emerald-500/30 text-emerald-400" : "bg-emerald-100 border-emerald-200 text-emerald-800")
                          : (darkMode ? "bg-purple-500/20 border-purple-500/30 text-purple-300" : "bg-purple-100 border-purple-200 text-purple-800")
                      )}>
                        {completedCareCount} / {careList.length} concluídas
                      </span>
                    )}
                  </div>

                  {careList.length === 0 ? (
                    <div className={cn("p-6 rounded-2xl border text-center text-xs text-gray-400 italic", darkMode ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-100")}>
                      Nenhuma conduta de enfermagem adicionada. Clique em "Editar" para gerar condutas com base no diagnóstico.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                      {careList.map((item, idx) => {
                        const itemKey = item.id || item.action || `care-${idx}`;
                        return (
                          <div
                            key={itemKey}
                            onClick={() => handleToggleCareItem(itemKey)}
                            className={cn(
                              "p-3 rounded-2xl border transition-all flex items-start gap-3 cursor-pointer",
                              item.isCompleted
                                ? (darkMode ? "bg-emerald-950/20 border-emerald-800/30 text-gray-400" : "bg-emerald-50/60 border-emerald-200 text-gray-500")
                                : (darkMode ? "bg-white/5 border-white/10 hover:border-purple-500/40" : "bg-white border-gray-200 hover:border-purple-300 shadow-sm")
                            )}
                          >
                            <div className="mt-0.5">
                              {item.isCompleted ? (
                                <CheckSquare className="w-4 h-4 text-emerald-600" />
                              ) : (
                                <Square className="w-4 h-4 text-gray-400" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className={cn(
                                "text-xs font-semibold leading-snug",
                                item.isCompleted && "line-through opacity-75"
                              )}>
                                {item.action}
                              </p>
                              {item.category && (
                                <span className={cn(
                                  "inline-block mt-1 text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded tracking-widest",
                                  darkMode ? "bg-white/10 text-gray-400" : "bg-gray-100 text-gray-600"
                                )}>
                                  {item.category}
                                </span>
                              )}
                            </div>
                            {item.priority && (
                              <span className={cn(
                                "text-[9px] font-black uppercase px-2 py-0.5 rounded-full shrink-0",
                                item.priority === 'alta'
                                  ? (darkMode ? "bg-red-500/20 text-red-400" : "bg-red-100 text-red-700")
                                  : item.priority === 'media'
                                    ? (darkMode ? "bg-amber-500/20 text-amber-400" : "bg-amber-100 text-amber-700")
                                    : (darkMode ? "bg-blue-500/20 text-blue-400" : "bg-blue-100 text-blue-700")
                              )}>
                                {item.priority}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {transfer.nursingNotes && (
                    <div className={cn("p-3.5 rounded-2xl border text-xs", darkMode ? "bg-purple-950/20 border-purple-900/30 text-purple-200" : "bg-purple-50 border-purple-100 text-purple-900")}>
                      <span className="font-bold block mb-1 uppercase text-[9px] tracking-wider text-purple-500">
                        Anotações de Enfermagem do Transporte:
                      </span>
                      <p className="whitespace-pre-wrap">{transfer.nursingNotes}</p>
                    </div>
                  )}
                </div>
              )}

              {/* Sub-tab 3: Clinical Profile */}
              {expandedSubTab === 'profile' && (
                <div className={cn(
                  "grid grid-cols-1 md:grid-cols-2 gap-4 mb-6 pt-1 pb-2 animate-in fade-in duration-200"
                )}>
                  <div className="space-y-4">
                    <div>
                      <h5 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1">
                        <Stethoscope className="w-3 h-3 text-blue-500" /> Perfil Clínico
                      </h5>
                      <div className="grid grid-cols-1 gap-2">
                        <div className={cn("p-3 rounded-xl text-sm", darkMode ? "bg-blue-500/5" : "bg-blue-50/30")}>
                          <p className="text-[9px] font-bold text-blue-500 uppercase mb-1">Alergias</p>
                          <p className={cn("font-medium", !transfer.allergies && "text-gray-400 italic")}>{transfer.allergies || 'Nenhuma informada'}</p>
                        </div>
                        <div className={cn("p-3 rounded-xl text-sm", darkMode ? "bg-blue-500/5" : "bg-blue-50/30")}>
                          <p className="text-[9px] font-bold text-blue-500 uppercase mb-1">Doenças Crônicas</p>
                          <p className={cn("font-medium", !transfer.chronicDiseases && "text-gray-400 italic")}>{transfer.chronicDiseases || 'Nenhuma informada'}</p>
                        </div>
                        <div className={cn("p-3 rounded-xl text-sm", darkMode ? "bg-blue-500/5" : "bg-blue-50/30")}>
                          <p className="text-[9px] font-bold text-blue-500 uppercase mb-1">Medicações de Rotina</p>
                          <p className={cn("font-medium", !transfer.routineMedications && "text-gray-400 italic")}>{transfer.routineMedications || 'Nenhuma informada'}</p>
                        </div>
                      </div>
                    </div>

                    <div>
                      <h5 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1">
                        <Phone className="w-3 h-3" /> Contatos & Residência
                      </h5>
                      <div className="grid grid-cols-1 gap-2">
                        <div className={cn("flex items-center justify-between p-3 rounded-xl text-sm", darkMode ? "bg-white/5" : "bg-gray-50")}>
                          <span className="text-gray-500">Residência:</span>
                          <span className="font-semibold">{transfer.residentMunicipality || 'Não informado'}</span>
                        </div>
                        <div className={cn("flex items-center justify-between p-3 rounded-xl text-sm", darkMode ? "bg-white/5" : "bg-gray-50")}>
                          <span className="text-gray-500">Emergência:</span>
                          <span className="font-semibold tracking-tight">{transfer.emergencyContact || 'Não informado'}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <h5 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 text-amber-500" /> Histórico / Observações Médicas
                      </h5>
                      <div className={cn(
                        "p-4 rounded-2xl text-sm min-h-[140px] border",
                        darkMode ? "bg-amber-400/5 text-gray-300 border-amber-400/10" : "bg-amber-50/50 text-gray-700 border-amber-100"
                      )}>
                        {transfer.medicalNotes ? (
                          <p className="whitespace-pre-wrap">{transfer.medicalNotes}</p>
                        ) : (
                          <p className="text-gray-400 italic">Nenhuma observação registrada nas notas de transferência.</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="grid grid-cols-2 gap-6 mb-6">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", darkMode ? "bg-white/5" : "bg-gray-50")}>
                <MapPin className="w-4 h-4 text-gray-400" />
              </div>
              <div className="text-xs">
                <p className="text-gray-400 font-bold uppercase tracking-widest">Origem</p>
                <p className={cn("font-semibold", darkMode ? "text-gray-300" : "text-gray-700")}>{transfer.origin}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", darkMode ? "bg-white/5" : "bg-gray-50")}>
                <Navigation className="w-4 h-4 text-blue-500" />
              </div>
              <div className="text-xs">
                <p className="text-gray-400 font-bold uppercase tracking-widest">Destino / Especialidade</p>
                <p className={cn("font-semibold", darkMode ? "text-gray-300" : "text-gray-700")}>{transfer.destination} <span className="text-blue-500 font-bold">/ {transfer.specialty}</span></p>
              </div>
            </div>
          </div>

          <div className={cn("rounded-2xl p-4 flex flex-col justify-center", darkMode ? "bg-white/5" : "bg-gray-50")}>
            <div className="flex justify-between items-center mb-3">
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Times</span>
              <span className={cn(
                "px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-widest",
                transfer.ambulanceType === 'BASICA' ? (darkMode ? "bg-white/10 text-gray-400" : "bg-gray-200 text-gray-700") : "bg-blue-600 text-white"
              )}>
                {transfer.ambulanceType}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="text-center">
                <p className="text-[10px] text-gray-400 font-bold uppercase">Saída</p>
                <p className={cn("text-xs font-bold", transfer.departureTime ? "text-blue-600" : (darkMode ? "text-gray-700" : "text-gray-300"))}>
                  {formatShortTime(transfer.departureTime)}
                </p>
              </div>
              <div className="text-center">
                <p className="text-[10px] text-gray-400 font-bold uppercase">Chegada</p>
                <p className={cn("text-xs font-bold", transfer.arrivalTimeAtDestination ? "text-blue-600" : (darkMode ? "text-gray-700" : "text-gray-300"))}>
                  {formatShortTime(transfer.arrivalTimeAtDestination)}
                </p>
              </div>
              <div className="text-center">
                <p className="text-[10px] text-gray-400 font-bold uppercase">Fim</p>
                <p className={cn("text-xs font-bold", transfer.returnTimeAtBase ? "text-blue-600" : (darkMode ? "text-gray-700" : "text-gray-300"))}>
                  {formatShortTime(transfer.returnTimeAtBase)}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Receiving Professional Section */}
        {!['Pendente', 'Equipe de suporte', 'Em Trânsito'].includes(transfer.status) && (
          <div className={cn(
            "mb-6 p-4 rounded-2xl border transition-colors",
            darkMode ? "bg-blue-900/20 border-blue-900/30 text-blue-200" : "bg-blue-50 border-blue-100 text-blue-800"
          )}>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                <span className={cn("text-[10px] font-bold uppercase tracking-widest", darkMode ? "text-blue-400" : "text-blue-700")}>Recebimento na Unidade</span>
              </div>
              {transfer.receivingProfessional && !showReceivingInput && (
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    setProfName(transfer.receivingProfessional!.name);
                    setRecRole(transfer.receivingProfessional!.role);
                    setShowReceivingInput(true);
                  }}
                  className={cn(
                    "p-1.5 rounded-lg transition-all border shadow-sm",
                    darkMode ? "bg-white/5 border-white/10 text-blue-400 hover:bg-blue-400/10" : "bg-white border-blue-100 text-blue-500 hover:bg-blue-50"
                  )}
                  title="Editar Recebimento"
                >
                  <Edit2 className="w-3 h-3" />
                </button>
              )}
            </div>

            {showReceivingInput ? (
              <div className="flex flex-col gap-2 w-full animate-in slide-in-from-top-2 duration-300" onClick={(e) => e.stopPropagation()}>
                <div className="flex gap-2">
                  <input 
                    type="text" 
                    placeholder="Nome" 
                    className={cn("flex-1 px-3 py-2 text-xs rounded-lg focus:ring-1 focus:ring-blue-500 focus:outline-none transition-colors", darkMode ? "bg-white/5 border-white/10" : "bg-white border-blue-200")}
                    value={profName}
                    onChange={(e) => setProfName(e.target.value)}
                  />
                  <input 
                    type="text" 
                    placeholder="Cargo/Reg." 
                    className={cn("flex-1 px-3 py-2 text-xs rounded-lg focus:ring-1 focus:ring-blue-500 focus:outline-none transition-colors", darkMode ? "bg-white/5 border-white/10" : "bg-white border-blue-200")}
                    value={recRole}
                    onChange={(e) => setRecRole(e.target.value)}
                  />
                </div>
                <div className="flex gap-2">
                  <button 
                    onClick={() => {
                      if (profName && recRole) {
                        onReceive(transfer.id, profName, recRole);
                        setShowReceivingInput(false);
                        setProfName('');
                        setRecRole('');
                      }
                    }}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider"
                  >
                    Confirmar {transfer.receivingProfessional ? 'Atualização' : 'Receptora'}
                  </button>
                  <button 
                    onClick={() => {
                      setShowReceivingInput(false);
                      setProfName('');
                      setRecRole('');
                    }}
                    className={cn("p-1.5 border rounded-lg text-[10px] font-bold uppercase tracking-wider", darkMode ? "bg-white/5 border-white/10" : "bg-white border-gray-200")}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ) : transfer.receivingProfessional ? (
              <div className="text-xs">
                <p>Recebido por: <strong className="text-blue-500">{transfer.receivingProfessional.name}</strong> ({transfer.receivingProfessional.role})</p>
              </div>
            ) : (
              <button 
                onClick={(e) => { e.stopPropagation(); setShowReceivingInput(true); }}
                className={cn(
                  "w-full py-2.5 border-2 border-dashed rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all",
                  darkMode ? "border-blue-500/20 text-blue-400 hover:bg-blue-500/10" : "border-blue-200 text-blue-600 hover:bg-blue-100/50"
                )}
              >
                + Protocolar Recebimento de Destino
              </button>
            )}
          </div>
        )}

        {/* Cancellation/Interruption Details */}
        {['Cancelado', 'Evadiu-se', 'Assinou termo', 'Recusou-se'].includes(transfer.status) && (
          <div className={cn(
            "mb-6 p-4 rounded-2xl border transition-colors",
            ['Evadiu-se', 'Assinou termo', 'Recusou-se'].includes(transfer.status)
              ? (darkMode ? "bg-amber-950/20 border-amber-900/20 text-amber-200" : "bg-amber-50 border-amber-100 text-amber-800")
              : (darkMode ? "bg-red-950/20 border-red-900/20 text-red-200" : "bg-red-50 border-red-100 text-red-800")
          )}>
            <div className="flex items-center gap-2 mb-2">
              <AlertCircle className="w-4 h-4" />
              <span className="text-xs font-bold uppercase tracking-widest">
                Encerramento: {transfer.status} {transfer.cancellationReason ? `(${transfer.cancellationReason})` : ''}
              </span>
            </div>
            {transfer.cancellationNotes && (
              <p className="text-xs opacity-80 italic">"{transfer.cancellationNotes}"</p>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex gap-3 pt-2" onClick={(e) => e.stopPropagation()}>
          {transfer.status === 'Pendente' && (
            <>
              <button 
                onClick={() => onUpdateStatus(transfer.id, 'Equipe de suporte')}
                className="flex-1 bg-indigo-600 text-white py-3.5 rounded-2xl text-xs font-bold hover:bg-indigo-700 transition-all active:scale-[0.98] flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/10"
              >
                <Users className="w-4 h-4" /> Equipe Suporte
              </button>
              <button 
                onClick={() => onUpdateStatus(transfer.id, 'Em Trânsito')}
                className="flex-1 bg-blue-600 text-white py-3.5 rounded-2xl text-xs font-bold hover:bg-blue-700 transition-all active:scale-[0.98] flex items-center justify-center gap-2 shadow-lg shadow-blue-600/10"
              >
                <Navigation className="w-4 h-4" /> Iniciar Saída
              </button>
            </>
          )}

          {transfer.status === 'Equipe de suporte' && (
            <>
              <button 
                onClick={() => onUpdateStatus(transfer.id, 'Em Trânsito')}
                className="flex-1 bg-blue-600 text-white py-3.5 rounded-2xl text-xs font-bold hover:bg-blue-700 transition-all active:scale-[0.98] flex items-center justify-center gap-2 shadow-lg shadow-blue-600/10"
              >
                <Navigation className="w-4 h-4" /> Iniciar Saída
              </button>
              <button 
                onClick={() => onUpdateStatus(transfer.id, 'Transportado pela Equipe de Suporte')}
                className="flex-1 bg-emerald-600 text-white py-3.5 rounded-2xl text-xs font-bold hover:bg-emerald-700 transition-all active:scale-[0.98] flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/10"
              >
                <CheckCircle2 className="w-4 h-4" /> Transportado (Suporte)
              </button>
            </>
          )}

          {transfer.status === 'Em Trânsito' && (
            <>
              <button 
                onClick={() => onUpdateStatus(transfer.id, 'Exame')}
                className="flex-1 bg-purple-600 text-white py-3.5 rounded-2xl text-xs font-bold hover:bg-purple-700 transition-all active:scale-[0.98] flex items-center justify-center gap-2 shadow-lg shadow-purple-600/10"
              >
                <Stethoscope className="w-4 h-4" /> Destino (Exame)
              </button>
              <button 
                onClick={() => onUpdateStatus(transfer.id, 'Concluído')}
                className="flex-1 bg-emerald-600 text-white py-3.5 rounded-2xl text-xs font-bold hover:bg-emerald-700 transition-all active:scale-[0.98] flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/10"
              >
                <CheckCircle2 className="w-4 h-4" /> Destino (Entrega)
              </button>
            </>
          )}

          {transfer.status === 'Exame' && (
            <button 
              onClick={() => onUpdateStatus(transfer.id, 'Concluído')}
              disabled={!transfer.professionalClearance}
              className={cn(
                "flex-1 py-3.5 rounded-2xl text-xs font-bold transition-all active:scale-[0.98] flex items-center justify-center gap-2 shadow-lg",
                transfer.professionalClearance 
                  ? "bg-emerald-600 text-white hover:bg-emerald-700 shadow-emerald-600/10" 
                  : "bg-gray-100 text-gray-400 cursor-not-allowed shadow-none"
              )}
            >
              <CheckCircle2 className="w-4 h-4" /> Registrar Retorno
            </button>
          )}
          
          {transfer.status !== 'Concluído' && transfer.status !== 'Cancelado' && (
            <button 
              onClick={() => onCancel(transfer.id)}
              className="px-4 py-3.5 bg-gray-100 text-gray-500 rounded-2xl hover:bg-red-50 hover:text-red-500 transition-all active:scale-[0.98]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

