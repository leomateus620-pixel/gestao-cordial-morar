/** Reserve the same four indicators and analysis surface. Loading has no numeric meaning. */
export function MarketingSkeleton({ gallery = false }: { gallery?: boolean }) {
  return (
    <section
      className="result-section"
      role="status"
      aria-busy="true"
      aria-label="Carregando campanhas de marketing"
    >
      <div aria-hidden="true" className="flex justify-between gap-4 py-1">
        <span className="op-skeleton h-4 w-44" />
        <span className="op-skeleton h-4 w-28" />
      </div>
      {gallery ? (
        <div className="campaign-gallery" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => (
            <div className="result-stat min-h-56" key={i}>
              <div className="op-skeleton col-span-full h-5 w-2/3" />
              <div className="op-skeleton col-span-full my-3" />
              <div className="op-skeleton col-span-full h-6" />
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="result-stats" aria-hidden="true">
            {Array.from({ length: 4 }, (_, i) => (
              <div className="result-stat min-h-32" key={i}>
                <div className="op-skeleton col-span-full h-4 w-3/4" />
                <div className="op-skeleton col-span-full h-7 w-2/3 self-center" />
                <div className="op-skeleton col-span-full h-4 w-2/5" />
              </div>
            ))}
          </div>
          <div className="result-chart grid gap-6 pb-6" aria-hidden="true">
            <div className="op-skeleton h-6 w-2/3 max-w-72" />
            <div className="result-plot op-skeleton my-4" />
            <div className="op-skeleton mb-5 h-14" />
          </div>
        </>
      )}
    </section>
  );
}
