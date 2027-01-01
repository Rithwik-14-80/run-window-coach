import { motion } from "motion/react";
import { getScoreTheme } from "../utils";

interface ComfortRingProps {
  score: number;
  label: string;
}

export function ComfortRing({ score, label }: ComfortRingProps) {
  const clamped = Math.max(0, Math.min(100, score));
  const size = 124;
  const stroke = 9;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const theme = getScoreTheme(clamped);

  return (
    <div className="relative flex shrink-0 items-center justify-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={theme.ringColor}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.75, ease: "easeOut" }}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-3xl font-bold leading-none text-white tabular-nums">
          {clamped}
        </span>
        <span className={`mt-1 text-[11px] font-semibold ${theme.text}`}>{label}</span>
      </div>
    </div>
  );
}
