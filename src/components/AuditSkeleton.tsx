import { useLanguage } from '../i18n/LanguageContext';

export function AuditSkeleton() {
  const { t } = useLanguage();

  return (
    <div
      className="divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.03)]"
      aria-busy="true"
      aria-label={t.results.loadingAuditAria}
    >
      {/* Top Gauge + Pillars Skeleton */}
      <div className="grid grid-cols-1 gap-8 p-6 lg:grid-cols-12 lg:items-center lg:p-8">
        <div className="flex flex-col items-center justify-center gap-3 lg:col-span-3 lg:border-e lg:border-slate-200/80 lg:pe-8">
          <div className="skeleton-shimmer h-32 w-32 rounded-full" />
          <div className="skeleton-shimmer h-3.5 w-28 rounded-md" />
          <div className="skeleton-shimmer h-3 w-16 rounded-md" />
        </div>

        <div className="space-y-5 lg:col-span-9">
          <div className="flex items-center justify-between gap-4">
            <div className="skeleton-shimmer h-4 w-56 rounded-md" />
            <div className="skeleton-shimmer h-3 w-40 rounded-md" />
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-100 bg-slate-50/50 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div className="skeleton-shimmer h-3.5 w-36 rounded" />
                  <div className="skeleton-shimmer h-3.5 w-12 rounded" />
                </div>
                <div className="skeleton-shimmer h-2 w-full rounded-full" />
                <div className="skeleton-shimmer h-3 w-28 rounded" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Cards Skeleton */}
      <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-3 lg:p-8">
        {[1, 2, 3].map((card) => (
          <div
            key={card}
            className="rounded-xl border border-slate-200/70 bg-white p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="skeleton-shimmer h-8 w-8 rounded-lg" />
              <div className="skeleton-shimmer h-3.5 w-16 rounded" />
            </div>
            <div className="skeleton-shimmer h-7 w-24 rounded-md" />
            <div className="skeleton-shimmer h-3 w-full rounded" />
          </div>
        ))}
      </div>

      {/* Checklist Rows Skeleton */}
      <div className="space-y-4 p-6 lg:p-8">
        {[1, 2, 3, 4].map((row) => (
          <div key={row} className="space-y-2 border-b border-slate-100 pb-4 last:border-b-0 last:pb-0">
            <div className="skeleton-shimmer h-3 w-48 rounded" />
            <div className="skeleton-shimmer h-4 w-3/4 rounded" />
            <div className="skeleton-shimmer h-3 w-2/3 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}
