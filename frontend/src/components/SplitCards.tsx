import { Flag } from "lucide-react";
import type { SplitsPayload } from "../types";

interface SplitCardsProps {
  splits: SplitsPayload;
}

export function SplitCards({ splits }: SplitCardsProps) {
  const breakdown = [
    { label: "Heat", pct: splits.slowdown_breakdown.thermal_pct },
    { label: "Humidity", pct: splits.slowdown_breakdown.humidity_pct },
    { label: "Wind", pct: splits.slowdown_breakdown.wind_pct },
  ];

  return (
    <section className="card overflow-hidden rounded-3xl" aria-label="Pacing Splits">
      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-white">
            Pace &amp; splits ({splits.distance_meters}m)
          </h3>
          <span className="rounded-full border border-[#A3E635]/35 bg-[#A3E635]/12 px-2.5 py-0.5 text-xs font-bold text-[#A3E635] tabular-nums">
            +{splits.slowdown_pct.toFixed(1)}% buffer
          </span>
        </div>

        {/* Target vs Adjusted summary */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
            <div className="text-xs font-medium text-slate-400">Your target</div>
            <div className="mt-1 text-2xl font-bold text-slate-200 tabular-nums">
              {splits.original_goal}
            </div>
            <div className="mt-0.5 text-xs text-slate-400 tabular-nums">
              {splits.original_lap_400m} / 400m
            </div>
          </div>

          <div className="rounded-2xl border border-[#A3E635]/40 bg-[#A3E635]/10 p-3.5">
            <div className="text-xs font-semibold text-[#A3E635]">Adjusted goal</div>
            <div className="mt-1 text-2xl font-bold text-white tabular-nums">
              {splits.adjusted_goal}
            </div>
            <div className="mt-0.5 text-xs font-medium text-slate-200 tabular-nums">
              {splits.adjusted_lap_400m} / 400m
            </div>
          </div>
        </div>

        {/* Mini buffer breakdown */}
        <div className="mt-3.5 flex flex-wrap gap-2 text-xs text-slate-300">
          {breakdown.map((item) => (
            <span
              key={item.label}
              className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 font-medium tabular-nums"
            >
              {item.label}:{" "}
              <span className="font-semibold text-white">+{item.pct.toFixed(1)}%</span>
            </span>
          ))}
        </div>

        <p className="mt-3 text-xs leading-relaxed text-slate-400">
          {splits.notes}
        </p>
      </div>

      {/* Lap Split Table */}
      <div className="overflow-x-auto border-t border-white/10">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="bg-black/30 text-xs font-semibold text-slate-400">
              <th className="px-5 py-2.5">Checkpoint</th>
              <th className="px-3 py-2.5 text-right">Target</th>
              <th className="px-3 py-2.5 text-right">Adjusted</th>
              <th className="px-5 py-2.5 text-right">Lap</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.07]">
            {splits.checkpoints.map((cp, idx) => {
              const isFinish = idx === splits.checkpoints.length - 1;
              return (
                <tr
                  key={`${cp.distance_m}-${idx}`}
                  className={
                    isFinish
                      ? "bg-[#A3E635]/12 font-semibold"
                      : "hover:bg-white/[0.03] transition-colors"
                  }
                >
                  <td className="px-5 py-2.5 text-white tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      {isFinish && <Flag className="h-3.5 w-3.5 text-[#A3E635]" />}
                      {cp.label}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-400 tabular-nums">
                    {cp.target_time}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-white tabular-nums">
                    {cp.adjusted_time}
                  </td>
                  <td className="px-5 py-2.5 text-right text-slate-300 tabular-nums">
                    {cp.adjusted_lap}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
