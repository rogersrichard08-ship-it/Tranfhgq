import React from 'react';
import { Database, Cloud, RefreshCw, CheckCircle, Zap } from 'lucide-react';
import { cn } from '../lib/utils';

export type SyncState = 'loading_cache' | 'cached' | 'syncing' | 'synced' | 'offline';

interface SyncStatusBadgeProps {
  syncState: SyncState;
  lastSyncedAt: Date | null;
  cachedCount: number;
  darkMode?: boolean;
  onRefresh?: () => void;
}

export const SyncStatusBadge: React.FC<SyncStatusBadgeProps> = ({
  syncState,
  lastSyncedAt,
  cachedCount,
  darkMode = false,
  onRefresh
}) => {
  const formatTimeAgo = (date: Date | null) => {
    if (!date) return '';
    const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
    if (diffSec < 10) return 'agora mesmo';
    if (diffSec < 60) return `há ${diffSec}s`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `há ${diffMin} min`;
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] sm:text-[11px] font-semibold border transition-all select-none",
        syncState === 'syncing'
          ? (darkMode ? "bg-amber-950/30 text-amber-300 border-amber-500/30" : "bg-amber-50 text-amber-800 border-amber-200")
          : syncState === 'cached'
          ? (darkMode ? "bg-blue-950/40 text-blue-300 border-blue-500/30" : "bg-blue-50 text-blue-700 border-blue-200")
          : syncState === 'synced'
          ? (darkMode ? "bg-emerald-950/30 text-emerald-300 border-emerald-500/30" : "bg-emerald-50 text-emerald-700 border-emerald-200")
          : (darkMode ? "bg-white/5 text-gray-400 border-white/10" : "bg-gray-100 text-gray-600 border-gray-200")
      )}
      title="Estado do Cache Local IndexedDB e sincronização em tempo real com o Firestore"
    >
      {syncState === 'syncing' && (
        <>
          <RefreshCw className="w-3 h-3 animate-spin text-amber-500 shrink-0" />
          <span className="hidden sm:inline">Sincronizando nuvem...</span>
          <span className="sm:hidden">Sincronizando...</span>
        </>
      )}

      {syncState === 'cached' && (
        <>
          <Zap className="w-3 h-3 text-blue-500 shrink-0" />
          <span>Cache Local ({cachedCount})</span>
          <span className="opacity-60 hidden md:inline">• carregado instantaneamente</span>
        </>
      )}

      {syncState === 'synced' && (
        <>
          <CheckCircle className="w-3 h-3 text-emerald-500 shrink-0" />
          <span className="hidden sm:inline">Sincronizado</span>
          <span className="sm:hidden">Nuvem OK</span>
          {lastSyncedAt && (
            <span className="opacity-60 hidden md:inline">({formatTimeAgo(lastSyncedAt)})</span>
          )}
        </>
      )}

      {syncState === 'offline' && (
        <>
          <Database className="w-3 h-3 text-gray-500 shrink-0" />
          <span>Modo Cache Offline ({cachedCount})</span>
        </>
      )}

      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          className="ml-1 p-0.5 hover:opacity-75 rounded transition-opacity"
          title="Forçar sincronização com a nuvem"
        >
          <RefreshCw className="w-2.5 h-2.5" />
        </button>
      )}
    </div>
  );
};
