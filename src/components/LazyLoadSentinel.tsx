import React, { useEffect, useRef } from 'react';
import { Loader2, ChevronDown, CheckCircle2, Database } from 'lucide-react';
import { cn } from '../lib/utils';

interface LazyLoadSentinelProps {
  currentCount: number;
  totalCount: number;
  isLoadingMore: boolean;
  onLoadMore: () => void;
  pageSize?: number;
  darkMode?: boolean;
}

export const LazyLoadSentinel: React.FC<LazyLoadSentinelProps> = ({
  currentCount,
  totalCount,
  isLoadingMore,
  onLoadMore,
  darkMode = false
}) => {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const hasMore = currentCount < totalCount;

  useEffect(() => {
    if (!hasMore || isLoadingMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (first.isIntersecting) {
          onLoadMore();
        }
      },
      {
        root: null,
        rootMargin: '200px', // Pre-fetch 200px before reaching the end for seamless infinite scroll
        threshold: 0.1
      }
    );

    const currentSentinel = sentinelRef.current;
    if (currentSentinel) {
      observer.observe(currentSentinel);
    }

    return () => {
      if (currentSentinel) {
        observer.unobserve(currentSentinel);
      }
    };
  }, [hasMore, isLoadingMore, onLoadMore]);

  if (totalCount === 0) return null;

  return (
    <div className="pt-3 pb-8 flex flex-col items-center justify-center gap-3">
      {hasMore ? (
        <>
          {/* Intersection Observer target element */}
          <div ref={sentinelRef} className="h-4 w-full" aria-hidden="true" />

          {/* Status info and manual load more button */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2 text-xs">
            <span className={cn(
              "px-3 py-1 rounded-full text-[11px] font-semibold transition-colors flex items-center gap-1.5",
              darkMode ? "bg-white/5 text-gray-400" : "bg-gray-100 text-gray-600"
            )}>
              <Database className="w-3 h-3 text-blue-500" />
              Exibindo <span className="font-bold text-blue-500">{currentCount}</span> de <span className="font-bold">{totalCount}</span> registros
            </span>

            <button
              type="button"
              onClick={onLoadMore}
              disabled={isLoadingMore}
              className={cn(
                "px-4 py-1.5 rounded-xl font-bold flex items-center gap-2 transition-all text-xs active:scale-95 shadow-sm border",
                darkMode
                  ? "bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border-blue-500/30"
                  : "bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200"
              )}
            >
              {isLoadingMore ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                  <span>Carregando mais...</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>Carregar mais ({totalCount - currentCount})</span>
                </>
              )}
            </button>
          </div>

          {/* Skeleton placeholders when loading more */}
          {isLoadingMore && (
            <div className="w-full space-y-3 mt-3 animate-pulse">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className={cn(
                    "w-full h-24 rounded-2xl border p-4 flex flex-col justify-between",
                    darkMode ? "bg-white/[0.02] border-white/5" : "bg-gray-50/70 border-gray-200/60"
                  )}
                >
                  <div className="flex justify-between items-center">
                    <div className="h-4 w-48 bg-gray-300 dark:bg-gray-700 rounded" />
                    <div className="h-4 w-20 bg-gray-200 dark:bg-gray-800 rounded-full" />
                  </div>
                  <div className="flex gap-4">
                    <div className="h-3 w-32 bg-gray-200 dark:bg-gray-800 rounded" />
                    <div className="h-3 w-40 bg-gray-200 dark:bg-gray-800 rounded" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className={cn(
          "px-4 py-2 rounded-2xl text-[11px] font-medium flex items-center gap-2 transition-colors border",
          darkMode 
            ? "bg-white/[0.02] border-white/5 text-gray-400" 
            : "bg-gray-50 border-gray-200 text-gray-500"
        )}>
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span>Todos os <strong>{totalCount}</strong> registros foram carregados</span>
        </div>
      )}
    </div>
  );
};
