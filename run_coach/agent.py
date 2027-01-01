"""Outdoor Workout & Run Window Coach — Google ADK Agent & Tools."""

from __future__ import annotations

import datetime as dt
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

try:
    from google.adk.agents import Agent
except ImportError:  # pragma: no cover - fallback for older/alt ADK layouts
    from google.adk import Agent  # type: ignore

ATTRIBUTION = "Weather data by Open-Meteo.com (CC BY 4.0)"
USER_AGENT = "RunWindowCoach/1.0"
GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
WINDOW_START_HOUR = 5
WINDOW_END_HOUR = 20


def _http_get_json(url: str, params: dict[str, Any], timeout: int = 12) -> dict[str, Any]:
    """Fetch JSON via Python stdlib with required RunWindowCoach User-Agent."""
    query = urllib.parse.urlencode(params)
    full_url = f"{url}?{query}"
    req = urllib.request.Request(
        full_url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/json",
        },
        method="GET",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
    return json.loads(raw)


def _format_duration(total_seconds: float) -> str:
    """Format seconds as MM:SS or H:MM:SS cleanly."""
    rounded = max(0, int(round(total_seconds)))
    hours, rem = divmod(rounded, 3600)
    minutes, seconds = divmod(rem, 60)
    if hours > 0:
        return f"{hours}:{minutes:02d}:{seconds:02d}"
    return f"{minutes}:{seconds:02d}"


def _format_lap(seconds: float) -> str:
    """Format a lap split with tenth-of-second precision for track clarity."""
    clamped = max(0.0, round(seconds, 1))
    minutes = int(clamped // 60)
    rem = clamped - (minutes * 60)
    return f"{minutes}:{rem:04.1f}"


def _resolve_target_date(day: str, available_dates: list[str]) -> str | None:
    """Resolve 'today', 'tomorrow', or YYYY-MM-DD against forecast dates."""
    if not available_dates:
        return None
    normalized = (day or "tomorrow").strip().lower()
    if normalized == "today":
        return available_dates[0]
    if normalized == "tomorrow":
        return available_dates[1] if len(available_dates) > 1 else available_dates[0]
    if normalized in {"day after tomorrow", "day_after_tomorrow"}:
        return available_dates[2] if len(available_dates) > 2 else available_dates[-1]
    try:
        parsed = dt.date.fromisoformat(normalized).isoformat()
    except ValueError:
        return None
    return parsed if parsed in available_dates else None


def get_hourly_weather(city: str, day: str = "tomorrow") -> dict[str, Any]:
    """Fetch hourly outdoor workout weather (05:00-20:00) for a city using Open-Meteo.

    Args:
        city: City name to look up (for example, "Guntur", "Vijayawada", "Hyderabad").
        day: Forecast day — "today", "tomorrow", or an ISO date (YYYY-MM-DD) within 3 days.

    Returns:
        Dictionary containing status, resolved location metadata, timezone, target date,
        hourly forecast rows from 05:00 to 20:00 local time, and Open-Meteo attribution.
    """
    clean_city = (city or "").strip()
    if not clean_city:
        return {
            "status": "error",
            "message": "City name is required.",
            "attribution": ATTRIBUTION,
        }

    try:
        geo = _http_get_json(
            GEOCODING_URL,
            {"name": clean_city, "count": 1, "language": "en", "format": "json"},
        )
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        return {
            "status": "error",
            "message": f"Failed to geocode '{clean_city}': {exc}",
            "attribution": ATTRIBUTION,
        }

    results = geo.get("results") or []
    if not results:
        return {
            "status": "error",
            "message": f"City '{clean_city}' was not found via Open-Meteo geocoding.",
            "attribution": ATTRIBUTION,
        }

    place = results[0]
    lat = place["latitude"]
    lon = place["longitude"]

    try:
        forecast = _http_get_json(
            FORECAST_URL,
            {
                "latitude": lat,
                "longitude": lon,
                "hourly": (
                    "temperature_2m,apparent_temperature,relative_humidity_2m,"
                    "precipitation_probability,precipitation,wind_speed_10m"
                ),
                "forecast_days": 3,
                "timezone": "auto",
            },
        )
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        return {
            "status": "error",
            "message": f"Failed to fetch hourly forecast for '{clean_city}': {exc}",
            "attribution": ATTRIBUTION,
        }

    hourly = forecast.get("hourly") or {}
    times: list[str] = hourly.get("time") or []
    temps = hourly.get("temperature_2m") or []
    apparent = hourly.get("apparent_temperature") or []
    humidity = hourly.get("relative_humidity_2m") or []
    rain_prob = hourly.get("precipitation_probability") or []
    precip = hourly.get("precipitation") or []
    wind = hourly.get("wind_speed_10m") or []

    available_dates = sorted({t.split("T")[0] for t in times if "T" in t})
    target_date = _resolve_target_date(day, available_dates)
    if not target_date:
        return {
            "status": "error",
            "message": (
                f"Requested day '{day}' is unavailable. "
                f"Available dates: {', '.join(available_dates)}."
            ),
            "available_dates": available_dates,
            "attribution": ATTRIBUTION,
        }

    rows: list[dict[str, Any]] = []
    for idx, iso_time in enumerate(times):
        if not iso_time.startswith(target_date + "T"):
            continue
        hour_str = iso_time.split("T", 1)[1]
        hour_int = int(hour_str.split(":", 1)[0])
        if WINDOW_START_HOUR <= hour_int <= WINDOW_END_HOUR:
            rows.append(
                {
                    "time": hour_str[:5],
                    "iso_time": iso_time,
                    "hour": hour_int,
                    "temp_c": round(float(temps[idx]), 1) if idx < len(temps) and temps[idx] is not None else 0.0,
                    "feels_like_c": round(float(apparent[idx]), 1) if idx < len(apparent) and apparent[idx] is not None else 0.0,
                    "humidity_pct": int(round(float(humidity[idx]))) if idx < len(humidity) and humidity[idx] is not None else 0,
                    "rain_prob_pct": int(round(float(rain_prob[idx]))) if idx < len(rain_prob) and rain_prob[idx] is not None else 0,
                    "precipitation_mm": round(float(precip[idx]), 2) if idx < len(precip) and precip[idx] is not None else 0.0,
                    "wind_kmh": round(float(wind[idx]), 1) if idx < len(wind) and wind[idx] is not None else 0.0,
                }
            )

    return {
        "status": "ok",
        "location": {
            "city": place.get("name", clean_city),
            "region": place.get("admin1") or "",
            "country": place.get("country") or "",
            "latitude": round(float(lat), 4),
            "longitude": round(float(lon), 4),
        },
        "timezone": forecast.get("timezone", "auto"),
        "timezone_abbreviation": forecast.get("timezone_abbreviation", ""),
        "date": target_date,
        "day_label": (day or "tomorrow").strip().lower(),
        "hours": rows,
        "attribution": ATTRIBUTION,
    }


def score_run_window(
    temp_c: float,
    feels_like_c: float,
    humidity_pct: float,
    rain_prob_pct: float,
    wind_kmh: float,
) -> dict[str, Any]:
    """Score outdoor running comfort from 0 to 100 using transparent weather deductions.

    Args:
        temp_c: Ambient air temperature in Celsius.
        feels_like_c: Apparent (feels-like) temperature in Celsius.
        humidity_pct: Relative humidity percentage (0-100).
        rain_prob_pct: Probability of precipitation percentage (0-100).
        wind_kmh: Wind speed at 10m in km/h.

    Returns:
        Dictionary with status, score (0-100), rating label, itemized deductions,
        echoed inputs, and a concise comfort summary.
    """
    score = 100.0
    deductions: dict[str, float] = {
        "heat_or_chill": 0.0,
        "humidity": 0.0,
        "rain": 0.0,
        "wind": 0.0,
    }
    reasons: list[str] = []

    # Feels-like thermal comfort (sweet spot ~12-20 C)
    if feels_like_c > 20:
        excess = feels_like_c - 20.0
        if excess <= 6:
            penalty = excess * 1.5
        elif excess <= 12:
            penalty = (6 * 1.5) + (excess - 6) * 2.8
        else:
            penalty = (6 * 1.5) + (6 * 2.8) + (excess - 12) * 3.8
        deductions["heat_or_chill"] = round(min(48.0, penalty), 1)
        if feels_like_c >= 31:
            reasons.append(f"high heat stress (feels {feels_like_c:.1f}°C)")
        elif feels_like_c >= 26:
            reasons.append(f"warm effort (feels {feels_like_c:.1f}°C)")
        else:
            reasons.append(f"mild warmth (feels {feels_like_c:.1f}°C)")
    elif feels_like_c < 10:
        chill = 10.0 - feels_like_c
        penalty = min(28.0, chill * 1.8)
        deductions["heat_or_chill"] = round(penalty, 1)
        reasons.append(f"chilly air (feels {feels_like_c:.1f}°C)")

    # Humidity deduction (comfortable <= 55%)
    if humidity_pct > 55:
        hum_excess = humidity_pct - 55.0
        hum_penalty = min(22.0, hum_excess * 0.45)
        if feels_like_c >= 26:
            hum_penalty = min(24.0, hum_penalty * 1.2)
        deductions["humidity"] = round(hum_penalty, 1)
        if humidity_pct >= 80:
            reasons.append(f"muggy {int(round(humidity_pct))}% humidity")
        elif humidity_pct >= 68:
            reasons.append(f"elevated {int(round(humidity_pct))}% humidity")
        elif hum_penalty >= 3.0:
            reasons.append(f"{int(round(humidity_pct))}% humidity")

    # Rain probability deduction
    if rain_prob_pct > 10:
        if rain_prob_pct <= 35:
            rain_penalty = (rain_prob_pct - 10) * 0.35
        elif rain_prob_pct <= 65:
            rain_penalty = 8.75 + (rain_prob_pct - 35) * 0.65
        else:
            rain_penalty = 28.25 + (rain_prob_pct - 65) * 0.55
        deductions["rain"] = round(min(45.0, rain_penalty), 1)
        if rain_prob_pct >= 50:
            reasons.append(f"high rain risk ({int(round(rain_prob_pct))}%)")
        elif rain_prob_pct >= 25:
            reasons.append(f"passing shower risk ({int(round(rain_prob_pct))}%)")

    # Wind deduction (light breeze <= 12 km/h is fine)
    if wind_kmh > 12:
        wind_excess = wind_kmh - 12.0
        wind_penalty = min(20.0, wind_excess * 0.65)
        deductions["wind"] = round(wind_penalty, 1)
        if wind_kmh >= 24:
            reasons.append(f"gusty {wind_kmh:.0f} km/h wind")
        elif wind_kmh >= 18:
            reasons.append(f"breezy {wind_kmh:.0f} km/h wind")

    total_deduction = sum(deductions.values())
    final_score = int(round(max(0.0, min(100.0, score - total_deduction))))

    if final_score >= 82:
        label = "Optimal"
    elif final_score >= 68:
        label = "Good"
    elif final_score >= 52:
        label = "Manageable"
    else:
        label = "Tough"

    if not reasons:
        summary = f"{label} ({final_score}/100): crisp thermal comfort, low rain risk, light wind."
    else:
        summary = f"{label} ({final_score}/100): penalized for {', '.join(reasons)}."

    return {
        "status": "ok",
        "score": final_score,
        "label": label,
        "deductions": deductions,
        "inputs": {
            "temp_c": round(float(temp_c), 1),
            "feels_like_c": round(float(feels_like_c), 1),
            "humidity_pct": int(round(float(humidity_pct))),
            "rain_prob_pct": int(round(float(rain_prob_pct))),
            "wind_kmh": round(float(wind_kmh), 1),
        },
        "summary": summary,
    }


def calculate_run_splits(
    distance_meters: int,
    goal_seconds: int,
    feels_like_c: float,
    humidity_pct: float,
    wind_kmh: float = 0.0,
) -> dict[str, Any]:
    """Calculate baseline even 400m splits and weather-adjusted pacing checkpoints.

    Args:
        distance_meters: Target workout/race distance in meters (e.g., 800, 1600, 3000, 5000).
        goal_seconds: Ideal-condition goal finish time in seconds (e.g., 270 for 4:30).
        feels_like_c: Feels-like temperature in Celsius for the chosen run hour.
        humidity_pct: Relative humidity percentage (0-100) for the chosen run hour.
        wind_kmh: Wind speed in km/h (defaults to 0.0).

    Returns:
        Dictionary with original_goal, adjusted_goal, slowdown_pct, adjusted_lap_400m,
        adjusted_pace_per_km, 400m checkpoints list, and concise coaching notes.
    """
    if distance_meters <= 0 or goal_seconds <= 0:
        return {
            "status": "error",
            "message": "distance_meters and goal_seconds must both be positive integers.",
        }

    # Simple rule-of-thumb slowdown percentages (rough estimates, not medical advice)
    heat_pct = 0.0
    if feels_like_c > 20:
        excess = feels_like_c - 20.0
        heat_pct = min(8.0, excess * 0.35)
    elif feels_like_c < 5:
        heat_pct = min(2.0, (5.0 - feels_like_c) * 0.2)

    hum_pct = 0.0
    if humidity_pct > 60 and feels_like_c >= 20:
        hum_pct = min(3.5, (humidity_pct - 60.0) * 0.08)

    wind_pct = 0.0
    if wind_kmh > 12:
        wind_pct = min(3.0, (wind_kmh - 12.0) * 0.12)

    slowdown_pct = round(min(12.0, heat_pct + hum_pct + wind_pct), 1)
    factor = 1.0 + (slowdown_pct / 100.0)

    adjusted_seconds = goal_seconds * factor
    orig_sec_per_m = goal_seconds / distance_meters
    adj_sec_per_m = adjusted_seconds / distance_meters

    orig_lap_400 = orig_sec_per_m * 400.0
    adj_lap_400 = adj_sec_per_m * 400.0
    orig_pace_km = orig_sec_per_m * 1000.0
    adj_pace_km = adj_sec_per_m * 1000.0

    checkpoints: list[dict[str, Any]] = []
    prev_m = 0
    step = 400
    d = step
    while d < distance_meters:
        seg_len = d - prev_m
        checkpoints.append(
            {
                "distance_m": d,
                "label": f"{d}m",
                "target_time": _format_lap(orig_sec_per_m * d),
                "adjusted_time": _format_lap(adj_sec_per_m * d),
                "target_lap": _format_lap(orig_sec_per_m * seg_len),
                "adjusted_lap": _format_lap(adj_sec_per_m * seg_len),
            }
        )
        prev_m = d
        d += step

    final_seg = distance_meters - prev_m
    checkpoints.append(
        {
            "distance_m": distance_meters,
            "label": f"{distance_meters}m (Finish)",
            "target_time": _format_lap(goal_seconds),
            "adjusted_time": _format_lap(adjusted_seconds),
            "target_lap": _format_lap(orig_sec_per_m * final_seg),
            "adjusted_lap": _format_lap(adj_sec_per_m * final_seg),
        }
    )

    notes_parts: list[str] = []
    if slowdown_pct == 0:
        notes_parts.append("Conditions sit near ideal; even pacing from lap 1 is reasonable.")
    else:
        factors: list[str] = []
        if round(heat_pct, 1) > 0:
            factors.append(f"thermal +{heat_pct:.1f}%")
        if round(hum_pct, 1) > 0:
            factors.append(f"humidity +{hum_pct:.1f}%")
        if round(wind_pct, 1) > 0:
            factors.append(f"wind +{wind_pct:.1f}%")
        if factors:
            notes_parts.append(
                f"Added a +{slowdown_pct:.1f}% weather buffer ({', '.join(factors)}) to reduce early fade."
            )
        else:
            notes_parts.append("Conditions sit near ideal; even pacing from lap 1 is reasonable.")
    if feels_like_c >= 27:
        notes_parts.append("Start slightly conservative and hydrate before warm-up.")
    notes_parts.append("Pace adjustments are rough estimates, not medical advice.")

    return {
        "status": "ok",
        "distance_meters": int(distance_meters),
        "original_goal": _format_duration(goal_seconds),
        "original_goal_seconds": int(goal_seconds),
        "adjusted_goal": _format_duration(adjusted_seconds),
        "adjusted_goal_seconds": int(round(adjusted_seconds)),
        "slowdown_pct": slowdown_pct,
        "slowdown_breakdown": {
            "thermal_pct": round(heat_pct, 1),
            "humidity_pct": round(hum_pct, 1),
            "wind_pct": round(wind_pct, 1),
        },
        "original_lap_400m": _format_lap(orig_lap_400),
        "adjusted_lap_400m": _format_lap(adj_lap_400),
        "original_pace_per_km": f"{_format_duration(orig_pace_km)}/km",
        "adjusted_pace_per_km": f"{_format_duration(adj_pace_km)}/km",
        "checkpoints": checkpoints,
        "notes": " ".join(notes_parts),
    }


def _build_optional_thinking_config() -> dict[str, Any]:
    """Attach thinking_level='medium' via generate_content_config when SDK supports it."""
    try:
        from google.genai import types  # type: ignore

        thinking_cls = getattr(types, "ThinkingConfig", None)
        gen_cfg_cls = getattr(types, "GenerateContentConfig", None)
        if thinking_cls is None or gen_cfg_cls is None:
            return {}

        # Check whether this SDK version supports thinking_level on ThinkingConfig
        fields = getattr(thinking_cls, "model_fields", {}) or {}
        if "thinking_level" not in fields:
            return {}

        thinking_cfg = thinking_cls(thinking_level="medium")
        return {"generate_content_config": gen_cfg_cls(thinking_config=thinking_cfg)}
    except Exception:
        return {}


MODEL_ID = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

AGENT_INSTRUCTIONS = """You are Run Window Coach, a concise outdoor workout and run-window planning assistant.

Follow these rules strictly on every request:
1. Call `get_hourly_weather` first for the requested city and day before making any recommendation.
2. Call `score_run_window` on the top 2–3 promising morning (05:00–09:00) AND evening (16:00–20:00) hours from the tool output. Never score weather mentally.
3. Explicitly switch between morning and evening if heat, humidity, or rain makes one slot risky, and explain why the winning hour beats the backup slot using exact numbers from the tools.
4. Whenever the user supplies a workout distance and goal time, call `calculate_run_splits` using the winning hour's `feels_like_c`, `humidity_pct`, and `wind_kmh`.
5. Keep your final coaching note crisp (3–5 tight sentences max). Speak directly as a running coach: never mention tool names, function calls, model names, APIs, or internal steps. Always note that pace adjustments are rough estimates (not medical advice) and credit Open-Meteo ("Weather data by Open-Meteo.com (CC BY 4.0)").
"""

root_agent = Agent(
    name="run_window_coach",
    model=MODEL_ID,
    description=(
        "Finds the safest, most comfortable outdoor running window using Open-Meteo "
        "hourly forecasts and computes weather-adjusted 400m split checkpoints."
    ),
    instruction=AGENT_INSTRUCTIONS,
    tools=[get_hourly_weather, score_run_window, calculate_run_splits],
    **_build_optional_thinking_config(),
)
