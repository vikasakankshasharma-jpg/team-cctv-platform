export default function Loading() {
  return (
    <div className="flex h-full w-full flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-col gap-2">
        <div className="h-7 w-44 animate-pulse rounded-lg bg-[#E2E6ED] dark:bg-slate-800" />
        <div className="h-3.5 w-60 animate-pulse rounded-md bg-[#E2E6ED] dark:bg-slate-800/70" />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="flex h-40 flex-col justify-between rounded-xl bg-white dark:bg-[#121721] p-5 border border-[#E2E6ED] dark:border-slate-800"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 animate-pulse rounded-lg bg-[#E2E6ED] dark:bg-slate-800" />
              <div className="flex flex-col gap-2">
                <div className="h-4 w-28 animate-pulse rounded bg-[#E2E6ED] dark:bg-slate-800" />
                <div className="h-3 w-16 animate-pulse rounded bg-[#E2E6ED] dark:bg-slate-800/70" />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <div className="h-3.5 w-full animate-pulse rounded bg-[#E2E6ED] dark:bg-slate-800/70" />
              <div className="h-3.5 w-4/5 animate-pulse rounded bg-[#E2E6ED] dark:bg-slate-800/50" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
