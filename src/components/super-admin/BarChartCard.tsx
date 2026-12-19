'use client';

interface BarItem {
  label: string;
  value: number;
  secondaryValue?: number;
}

interface BarChartCardProps {
  title: string;
  subtitle?: string;
  items: BarItem[];
  primaryLabel?: string;
  secondaryLabel?: string;
  emptyText?: string;
}

export function BarChartCard({
  title,
  subtitle,
  items,
  primaryLabel = 'Count',
  secondaryLabel,
  emptyText = 'No data in this period yet.',
}: BarChartCardProps) {
  const maxVal = Math.max(
    1,
    ...items.map((i) => i.value + (i.secondaryValue ?? 0))
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {subtitle && (
            <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
          )}
        </div>
        {secondaryLabel && (
          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-slate-900" />
              {primaryLabel}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
              {secondaryLabel}
            </span>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <p className="py-8 text-center text-xs text-slate-400">{emptyText}</p>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => {
            const pWidth = Math.round((item.value / maxVal) * 100);
            const sWidth = item.secondaryValue
              ? Math.round((item.secondaryValue / maxVal) * 100)
              : 0;
            return (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-slate-600">{item.label}</span>
                  <span className="font-medium text-slate-900">
                    {item.secondaryValue !== undefined
                      ? `${item.value} / ${item.secondaryValue}`
                      : item.value}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 flex">
                  <div
                    className="h-full bg-slate-900"
                    style={{ width: `${pWidth}%` }}
                  />
                  {sWidth > 0 && (
                    <div
                      className="h-full bg-emerald-500"
                      style={{ width: `${sWidth}%` }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
