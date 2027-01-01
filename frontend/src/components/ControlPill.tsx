import { Loader2, MapPin, ArrowRight } from "lucide-react";
import { DISTANCE_PRESETS, QUICK_CITIES } from "../utils";

interface ControlPillProps {
  city: string;
  onCityChange: (val: string) => void;
  day: "today" | "tomorrow";
  onDayChange: (val: "today" | "tomorrow") => void;
  distanceMeters: number;
  onDistanceSelect: (meters: number, defaultGoal?: string) => void;
  goalTime: string;
  onGoalTimeChange: (val: string) => void;
  goalError: string | null;
  loading: boolean;
  onSubmit: () => void;
}

export function ControlPill({
  city,
  onCityChange,
  day,
  onDayChange,
  distanceMeters,
  onDistanceSelect,
  goalTime,
  onGoalTimeChange,
  goalError,
  loading,
  onSubmit,
}: ControlPillProps) {
  return (
    <section className="card rounded-3xl p-5" aria-label="Workout Planner">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-start">
        {/* Location */}
        <div className="md:col-span-4">
          <label
            htmlFor="city-input"
            className="mb-1.5 block text-xs font-medium text-slate-400"
          >
            Location
          </label>
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="city-input"
              type="text"
              value={city}
              onChange={(e) => onCityChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  onSubmit();
                }
              }}
              placeholder="Enter a city"
              className="input-box h-11 w-full rounded-xl pl-10 pr-3.5 text-sm font-medium placeholder:text-slate-500"
            />
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {QUICK_CITIES.map((preset) => {
              const active = city.trim().toLowerCase() === preset.toLowerCase();
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onCityChange(preset)}
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                    active
                      ? "bg-[#A3E635] text-[#0E1116]"
                      : "border border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.1] hover:text-white"
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
        </div>

        {/* Day */}
        <div className="md:col-span-2">
          <span className="mb-1.5 block text-xs font-medium text-slate-400">
            Day
          </span>
          <div className="grid h-11 grid-cols-2 rounded-xl border border-white/12 bg-black/40 p-1">
            {(["today", "tomorrow"] as const).map((option) => {
              const active = day === option;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => onDayChange(option)}
                  className={`rounded-lg text-xs font-bold capitalize cursor-pointer transition-colors ${
                    active
                      ? "bg-[#A3E635] text-[#0E1116]"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>
        </div>

        {/* Distance */}
        <div className="md:col-span-2">
          <label
            htmlFor="distance-select"
            className="mb-1.5 block text-xs font-medium text-slate-400"
          >
            Distance
          </label>
          <select
            id="distance-select"
            value={distanceMeters}
            onChange={(e) => {
              const m = Number(e.target.value);
              const preset = DISTANCE_PRESETS.find((p) => p.meters === m);
              onDistanceSelect(m, preset?.defaultGoal);
            }}
            className="input-box h-11 w-full rounded-xl px-3.5 text-sm font-medium cursor-pointer tabular-nums"
          >
            {DISTANCE_PRESETS.map((preset) => (
              <option key={preset.meters} value={preset.meters} className="bg-[#14171D] text-white">
                {preset.label}
              </option>
            ))}
          </select>
        </div>

        {/* Goal time */}
        <div className="md:col-span-2">
          <label
            htmlFor="goal-time-input"
            className="mb-1.5 block text-xs font-medium text-slate-400"
          >
            Goal time
          </label>
          <input
            id="goal-time-input"
            type="text"
            value={goalTime}
            onChange={(e) => onGoalTimeChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onSubmit();
              }
            }}
            placeholder="4:30"
            className="input-box h-11 w-full rounded-xl px-3.5 text-sm font-medium tabular-nums placeholder:text-slate-500"
          />
          {goalError && (
            <p className="mt-1 text-xs font-medium text-rose-400">{goalError}</p>
          )}
        </div>

        {/* Submit */}
        <div className="md:col-span-2 md:pt-[22px]">
          <button
            type="button"
            disabled={loading}
            onClick={onSubmit}
            className="btn-accent flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold cursor-pointer disabled:cursor-not-allowed disabled:opacity-65"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Checking…</span>
              </>
            ) : (
              <>
                <span>Find window</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
