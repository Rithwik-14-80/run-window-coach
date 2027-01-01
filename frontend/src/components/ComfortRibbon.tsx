import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Thermometer, Droplets, CloudRain, Wind } from "lucide-react";
import type { HourScore, ScoredWeatherHour, WeatherHour } from "../types";
import { formatHour12, formatHourShort, getScoreTheme } from "../utils";

interface ComfortRibbonProps {
  hours: WeatherHour[];
  scores: HourScore[];
  winnerTime: string | null;
  backupTime: string | null;
}

export function ComfortRibbon({
  hours,
  scores,
  winnerTime,
  backupTime,
}: ComfortRibbonProps) {
  const scoreMap = new Map(scores.map((s) => [s.time, s]));
  const combined: ScoredWeatherHour[] = hours
    .map((h) => {
      const s = scoreMap.get(h.time);
      if (!s) return null;
      return { ...h, ...s };
    })
    .filter((v): v is ScoredWeatherHour => v !== null);

  const [selectedTime, setSelectedTime] = useState<string | null>(winnerTime);
  useEffect(() => {
    setSelectedTime(winnerTime);
  }, [winnerTime, hours]);
  const selected =
    combined.find((item) => item.time === selectedTime) ??
    combined.find((item) => item.time === winnerTime) ??
    combined[0] ??
    null;

  return (
    <section className="card rounded-3xl p-5 sm:p-6" aria-label="Hourly Forecast">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-white">
            Hourly conditions (5 AM – 8 PM)
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Select any hour bar to inspect temperature, humidity, rain chance, and wind.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#A3E635]" />
            Optimal
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
            Good
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            Warm
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
            Tough
          </span>
        </div>
      </div>

      {/* Rounded vertical bars */}
      <div className="overflow-x-auto pb-2">
        <div className="grid min-w-[680px] grid-cols-16 gap-2 pt-2">
          {combined.map((item) => {
            const isWinner = item.time === winnerTime;
            const isBackup = item.time === backupTime;
            const isSelected = selected?.time === item.time;
            const theme = getScoreTheme(item.score);
            const heightPct = Math.max(16, Math.min(100, item.score));

            return (
              <button
                key={item.time}
                type="button"
                onClick={() => setSelectedTime(item.time)}
                aria-label={`${formatHour12(item.time)}, score ${item.score}, ${item.temp_c}°C`}
                className={`group flex flex-col items-center rounded-xl px-1 py-2 cursor-pointer transition-all ${
                  isSelected
                    ? "bg-white/[0.08] ring-2 ring-[#A3E635]"
                    : "hover:bg-white/[0.04]"
                }`}
              >
                <span className="mb-1.5 text-[11px] font-semibold text-slate-300 tabular-nums">
                  {Math.round(item.temp_c)}°
                </span>

                <div className="flex h-28 w-full items-end justify-center px-1">
                  <div className="flex h-full w-full items-end rounded-lg bg-white/[0.05] overflow-hidden">
                    <motion.div
                      initial={{ height: "10%" }}
                      animate={{ height: `${heightPct}%` }}
                      transition={{ duration: 0.45, ease: "easeOut" }}
                      className={`w-full rounded-t-md bg-gradient-to-t ${theme.bar}`}
                    />
                  </div>
                </div>

                <span
                  className={`mt-2 text-[11px] tabular-nums ${
                    isWinner || isSelected
                      ? "font-bold text-white"
                      : "font-medium text-slate-400"
                  }`}
                >
                  {formatHourShort(item.time)}
                </span>

                <span className="mt-1 flex h-2 items-center justify-center">
                  {isWinner ? (
                    <span title="Best window" className="h-2 w-2 rounded-full bg-[#A3E635]" />
                  ) : isBackup ? (
                    <span title="Backup window" className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Hour Details */}
      {selected && (
        <div className="mt-4 rounded-2xl border border-white/10 bg-black/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-sm font-bold text-white tabular-nums">
                {formatHour12(selected.time)}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                  getScoreTheme(selected.score).softBg
                }`}
              >
                {selected.label} · {selected.score}/100
              </span>
              {selected.time === winnerTime && (
                <span className="rounded-full bg-[#A3E635] px-2.5 py-0.5 text-[11px] font-bold text-[#0E1116]">
                  Best slot
                </span>
              )}
              {selected.time === backupTime && selected.time !== winnerTime && (
                <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  Backup
                </span>
              )}
            </div>
            <span className="text-xs text-slate-400">{selected.summary}</span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <DetailTile
              icon={Thermometer}
              label="Feels like"
              value={`${selected.feels_like_c.toFixed(1)}°C (air ${selected.temp_c.toFixed(1)}°C)`}
            />
            <DetailTile
              icon={Droplets}
              label="Humidity"
              value={`${selected.humidity_pct}%`}
            />
            <DetailTile
              icon={CloudRain}
              label="Rain chance"
              value={`${selected.rain_prob_pct}%`}
            />
            <DetailTile
              icon={Wind}
              label="Wind speed"
              value={`${selected.wind_kmh.toFixed(0)} km/h`}
            />
          </div>
        </div>
      )}
    </section>
  );
}

function DetailTile({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Thermometer;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2">
      <Icon className="h-4 w-4 shrink-0 text-[#A3E635]" />
      <div className="min-w-0">
        <div className="text-[11px] font-medium text-slate-400">{label}</div>
        <div className="truncate text-xs font-semibold text-white tabular-nums">
          {value}
        </div>
      </div>
    </div>
  );
}
