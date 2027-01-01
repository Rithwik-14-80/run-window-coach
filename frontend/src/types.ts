export interface HealthResponse {
  status: string;
  ready: boolean;
}

export interface WeatherLocation {
  city: string;
  region: string;
  country: string;
  latitude: number;
  longitude: number;
}

export interface WeatherHour {
  time: string;
  iso_time: string;
  hour: number;
  temp_c: number;
  feels_like_c: number;
  humidity_pct: number;
  rain_prob_pct: number;
  precipitation_mm: number;
  wind_kmh: number;
}

export interface WeatherPayload {
  status: string;
  location: WeatherLocation;
  timezone: string;
  timezone_abbreviation?: string;
  date: string;
  day_label: string;
  hours: WeatherHour[];
  attribution: string;
}

export interface ScoreDeductions {
  heat_or_chill?: number;
  humidity?: number;
  rain?: number;
  wind?: number;
}

export interface HourScore {
  time: string;
  hour: number;
  score: number;
  label: string;
  deductions: ScoreDeductions;
  summary: string;
}

export interface ScoredWeatherHour extends WeatherHour, HourScore {}

export interface SplitCheckpoint {
  distance_m: number;
  label: string;
  target_time: string;
  adjusted_time: string;
  target_lap: string;
  adjusted_lap: string;
}

export interface SplitsPayload {
  status: string;
  distance_meters: number;
  original_goal: string;
  original_goal_seconds: number;
  adjusted_goal: string;
  adjusted_goal_seconds: number;
  slowdown_pct: number;
  slowdown_breakdown: {
    thermal_pct: number;
    humidity_pct: number;
    wind_pct: number;
  };
  original_lap_400m: string;
  adjusted_lap_400m: string;
  original_pace_per_km: string;
  adjusted_pace_per_km: string;
  checkpoints: SplitCheckpoint[];
  notes: string;
}

export interface PlanResponse {
  status: string;
  session_id: string;
  weather: WeatherPayload | null;
  scores: HourScore[];
  winner_hour: ScoredWeatherHour | null;
  backup_hour: ScoredWeatherHour | null;
  splits: SplitsPayload | null;
  coach_summary: string;
  attribution: string;
}
