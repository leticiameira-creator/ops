export default function Loading() {
  return (
    <div
      className="space-y-5 animate-pulse"
      aria-busy="true"
      aria-label="Carregando página"
    >
      {/* Cabeçalho skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-6 w-52 rounded-lg bg-[#18181B]" />
          <div className="h-3.5 w-80 max-w-full rounded-md bg-[#111113]" />
        </div>
        <div className="h-9 w-36 rounded-lg bg-[#18181B] border border-white/[0.08]" />
      </div>

      {/* Barra de filtros skeleton */}
      <div className="rounded-xl border border-white/[0.08] bg-[#111113] p-3.5 space-y-3">
        <div className="h-4 w-44 rounded bg-[#18181B]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="h-9 rounded-lg bg-[#18181B] border border-white/[0.08] lg:col-span-2" />
          <div className="h-9 rounded-lg bg-[#18181B] border border-white/[0.08]" />
          <div className="h-9 rounded-lg bg-[#18181B] border border-white/[0.08]" />
          <div className="h-9 rounded-lg bg-[#18181B] border border-white/[0.08]" />
          <div className="h-9 rounded-lg bg-[#18181B] border border-white/[0.08]" />
        </div>
      </div>

      {/* Linhas / Cards skeleton */}
      <div className="rounded-xl border border-white/[0.08] bg-[#111113] overflow-hidden divide-y divide-white/[0.06]">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="h-10 w-10 rounded-lg bg-[#18181B] shrink-0" />
              <div className="space-y-1.5 flex-1">
                <div className="h-3.5 w-2/3 rounded bg-[#18181B]" />
                <div className="h-3 w-1/3 rounded bg-[#18181B]/70" />
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="h-7 w-20 rounded-md bg-[#18181B]" />
              <div className="h-7 w-24 rounded-md bg-[#18181B]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
