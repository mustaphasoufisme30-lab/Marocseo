export function AuditSkeleton() {
  return (
    <div
      className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white"
      aria-busy="true"
      aria-label="Chargement des résultats de l'audit"
    >
      <div className="grid grid-cols-1 gap-8 p-6 lg:grid-cols-12 lg:p-8">
        <div className="flex justify-center lg:col-span-3">
          <div className="h-28 w-28 animate-pulse rounded-full bg-slate-200" />
        </div>
        <div className="space-y-4 lg:col-span-9">
          <div className="h-4 w-56 animate-pulse rounded bg-slate-200" />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {[1, 2, 3, 4].map((idx) => (
              <div key={idx} className="space-y-2">
                <div className="h-3.5 w-36 animate-pulse rounded bg-slate-200" />
                <div className="h-2 w-full animate-pulse rounded-full bg-slate-100" />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-4 p-6 lg:p-8">
        {[1, 2, 3, 4].map((row) => (
          <div key={row} className="space-y-2 py-2">
            <div className="h-3 w-44 animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
          </div>
        ))}
      </div>
    </div>
  );
}
