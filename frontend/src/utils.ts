export const QUICK_CITIES = ["Guntur", "Vijayawada", "Tenali", "Repalle", "Hyderabad"];

export const DISTANCE_PRESETS = [
  { label: "800m", meters: 800, defaultGoal: "2:20" },
  { label: "1600m", meters: 1600, defaultGoal: "4:30" },
  { label: "3000m", meters: 3000, defaultGoal: "11:30" },
  { label: "5K", meters: 5000, defaultGoal: "22:30" },
];

export function parseGoalTimeToSeconds(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  if (/^\d+$/.test(cleaned)) {
    const val = Number(cleaned);
    return val > 0 ? val : null;
  }
  const parts = cleaned.split(":").map((p) => p.trim());
  if (parts.some((p) => !/^\d+$/.test(p))) return null;
  if (parts.length === 2) {
    const mins = Number(parts[0]);
    const secs = Number(parts[1]);
    if (secs >= 60) return null;
    const total = mins * 60 + secs;
    return total > 0 ? total : null;
  }
  if (parts.length === 3) {
    const hrs = Number(parts[0]);
    const mins = Number(parts[1]);
    const secs = Number(parts[2]);
    if (mins >= 60 || secs >= 60) return null;
    const total = hrs * 3600 + mins * 60 + secs;
    return total > 0 ? total : null;
  }
  return null;
}

export function formatHour12(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr || "00"} ${suffix}`;
}

export function formatHourShort(hhmm: string): string {
  const [hStr] = hhmm.split(":");
  const h = Number(hStr);
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? "p" : "a";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${suffix}`;
}

export function formatShortDate(isoDate: string): string {
  const dt = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString("en-IN", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

export function getScoreTheme(score: number): {
  bar: string;
  text: string;
  softBg: string;
  ringColor: string;
  glow: string;
} {
  if (score >= 82) {
    return {
      bar: "from-[#76B80C] to-[#A3E635]",
      text: "text-[#A3E635]",
      softBg: "bg-[#A3E635]/12 text-[#A3E635] border-[#A3E635]/30",
      ringColor: "#A3E635",
      glow: "rgba(163, 230, 53, 0.16)",
    };
  }
  if (score >= 68) {
    return {
      bar: "from-sky-500 to-cyan-400",
      text: "text-sky-300",
      softBg: "bg-sky-500/12 text-sky-300 border-sky-400/30",
      ringColor: "#38bdf8",
      glow: "rgba(56, 189, 248, 0.14)",
    };
  }
  if (score >= 52) {
    return {
      bar: "from-amber-500 to-yellow-400",
      text: "text-amber-300",
      softBg: "bg-amber-500/12 text-amber-300 border-amber-400/30",
      ringColor: "#fbbf24",
      glow: "rgba(251, 191, 36, 0.14)",
    };
  }
  return {
    bar: "from-rose-500 to-orange-400",
    text: "text-rose-300",
    softBg: "bg-rose-500/12 text-rose-300 border-rose-400/30",
    ringColor: "#fb7185",
    glow: "rgba(251, 113, 133, 0.14)",
  };
}
