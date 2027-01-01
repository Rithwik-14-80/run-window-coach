import {
  Thermometer,
  Droplets,
  CloudRain,
  Wind,
  Sun,
  CloudSun,
  Clock,
} from "lucide-react";
import type { ScoredWeatherHour, WeatherPayload } from "../types";
import { formatHour12, formatShortDate, getScoreTheme } from "../utils";
import { ComfortRing } from "./ComfortRing";

interface HeroWinnerCardProps {
  winner: ScoredWeatherHour;
  backup: ScoredWeatherHour | null;
  weather: WeatherPayload;
  coachSummary: string;
}

export function HeroWinnerCard({
  winner,
  backup,
  weather,
  coachSummary,
}: HeroWinnerCardProps) {
  const theme = getScoreTheme(winner.score);
  const locationText = [
    weather.location.city,
    weather.location.region,
    weather.location.country,
  ]
    .filter(Boolean)
    .join(", ");

  const ConditionIcon =
    winner.rain_prob_pct >= 35
      ? CloudRain
      : winner.feels_like_c >= 28
      ? Sun
      : CloudSun;

  const stats = [
    { label: "Temperature", value: `${winner.temp_c.toFixed(1)}°C`, icon: Thermometer },
    { label: "Feels like", value: `${winner.feels_like_c.toFixed(1)}°C`, icon: Sun },
    { label: "Humidity", value: `${winner.humidity_pct}%`, icon: Droplets },
    { label: "Rain chance", value: `${winner.rain_prob_pct}%`, icon: CloudRain },
    { label: "Wind", value: `${winner.wind_kmh.toFixed(0)} km/h`, icon: Wind },
  ];

  return (
    <section className="card relative overflow-hidden rounded-3xl" aria-label="Best Run Window">
      {/* Subtle atmospheric glow tinted by comfort score */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full blur-3xl"
        style={{ background: theme.glow }}
      />

      <div className="relative p-6 sm:p-7">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium text-slate-400">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#A3E635] px-2.5 py-1 text-[11px] font-bold text-[#0E1116]">
                <ConditionIcon className="h-3.5 w-3.5" />
                Best window
              </span>
              <span>{locationText}</span>
            </div>

            <div className="mt-3 text-4xl font-bold tracking-tight text-white sm:text-5xl tabular-nums">
              {formatHour12(winner.time)}
            </div>

            <p className="mt-1.5 text-sm text-slate-300">
              {formatShortDate(weather.date)} · {winner.summary}
            </p>
          </div>

          <ComfortRing score={winner.score} label={winner.label} />
        </div>

        {/* Crisp dark metric strip */}
        <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {stats.map(({ label, value, icon: Icon }) => (
            <div
              key={label}
              className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                <Icon className="h-3.5 w-3.5 shrink-0 text-[#A3E635]" />
                <span>{label}</span>
              </div>
              <div className="mt-1 text-sm font-semibold text-white tabular-nums">
                {value}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Coach recommendation note */}
      {coachSummary && (
        <div className="border-t border-white/10 px-6 py-5">
          <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-[#A3E635]">
            Coach summary
          </h3>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-300">
            {coachSummary}
          </p>
        </div>
      )}

      {/* Backup slot footer bar */}
      {backup && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-black/25 px-6 py-3.5">
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-300">
            <Clock className="h-4 w-4 text-slate-400" />
            <span className="font-semibold text-white">Backup slot:</span>
            <span className="font-bold text-white tabular-nums">
              {formatHour12(backup.time)}
            </span>
            <span className="text-xs text-slate-400">
              Feels {backup.feels_like_c.toFixed(1)}°C · {backup.humidity_pct}% humidity ·{" "}
              {backup.rain_prob_pct}% rain
            </span>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
              getScoreTheme(backup.score).softBg
            }`}
          >
            {backup.score}/100
          </span>
        </div>
      )}
    </section>
  );
}
