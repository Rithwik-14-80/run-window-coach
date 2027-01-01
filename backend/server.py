"""FastAPI backend wrapper for the Run Window Coach Google ADK agent."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import json
import os
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# Load run_coach/.env BEFORE importing root_agent so GEMINI_MODEL and GOOGLE_API_KEY are set.
ENV_PATH = Path(__file__).resolve().parent.parent / "run_coach" / ".env"
load_dotenv(dotenv_path=ENV_PATH, override=False)

from google.adk.runners import Runner  # noqa: E402
from google.adk.sessions import InMemorySessionService  # noqa: E402
from google.genai import types as genai_types  # noqa: E402

from run_coach.agent import (  # noqa: E402
    ATTRIBUTION,
    calculate_run_splits,
    root_agent,
    score_run_window,
)

APP_NAME = "run_window_coach"
PLACEHOLDER_KEYS = {
    "",
    "your_google_ai_studio_key_here",
    "YOUR_GOOGLE_API_KEY",
    "REPLACE_ME",
}

session_service = InMemorySessionService()
_session_cache: dict[str, dict[str, Any]] = {}
MAX_CACHED_SESSIONS = 200
runner = Runner(
    agent=root_agent,
    app_name=APP_NAME,
    session_service=session_service,
)

app = FastAPI(title="Run Window Coach API", version="1.0.0")
_allowed_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://run-window-coach.vercel.app",
    "https://run-window-coach-rithwik16.vercel.app",
]
_extra_origin = (os.getenv("FRONTEND_URL") or "").strip().rstrip("/")
if _extra_origin and _extra_origin not in _allowed_origins:
    _allowed_origins.append(_extra_origin)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class PlanRequest(BaseModel):
    city: str = Field(..., min_length=1, max_length=120)
    day: str = Field(default="tomorrow")
    distance_meters: int = Field(default=1600, gt=0, le=100000)
    goal_seconds: int = Field(default=270, gt=0, le=86400)
    session_id: str | None = Field(default=None)
    question: str | None = Field(default=None)


class CheckoutRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)
    name: str = Field(default="Runner", max_length=120)
    plan_id: str = Field(default="pro_monthly")
    return_url: str | None = Field(default=None)


# In-memory subscription store updated by Dodo Payments webhooks (swap for Firestore/DB in prod)
_subscriptions: dict[str, dict[str, Any]] = {}

DODO_PLANS: list[dict[str, Any]] = [
    {
        "id": "free",
        "name": "Free Trial",
        "price_inr": 0,
        "currency": "INR",
        "interval": "month",
        "daily_limit": 3,
        "provider": None,
        "features": [
            "3 run plans per day (auto-reset timer)",
            "5 AM – 8 PM hourly comfort scan",
            "Winning hour & backup slot scoring",
            "400m weather-adjusted split table",
            "Saved search history on this device",
        ],
    },
    {
        "id": "pro_monthly",
        "name": "Pro",
        "price_inr": 1,
        "currency": "INR",
        "interval": "month",
        "daily_limit": None,
        "provider": "dodo_payments",
        "features": [
            "Unlimited daily run plans & refreshes",
            "Multi-city weather comparison anytime",
            "Full saved forecast snapshots & history",
            "Priority coaching follow-ups",
            "Cancel anytime via Dodo Payments",
        ],
    },
]

DODO_PLACEHOLDER_VALUES = {
    "",
    "your_dodo_payments_api_key_here",
    "pdt_your_1inr_monthly_subscription_id",
    "whsec_your_dodo_webhook_secret_here",
}


def _dodo_env() -> str:
    val = (os.getenv("DODO_PAYMENTS_ENV") or "test_mode").strip().lower()
    return "live_mode" if val == "live_mode" else "test_mode"


def _dodo_base_url() -> str:
    return (
        "https://live.dodopayments.com"
        if _dodo_env() == "live_mode"
        else "https://test.dodopayments.com"
    )


def _is_dodo_configured() -> bool:
    api_key = (os.getenv("DODO_PAYMENTS_API_KEY") or "").strip()
    product_id = (os.getenv("DODO_PRO_PRODUCT_ID") or "").strip()
    return (
        api_key not in DODO_PLACEHOLDER_VALUES
        and product_id not in DODO_PLACEHOLDER_VALUES
    )


def _create_dodo_checkout_session(payload: dict[str, Any]) -> dict[str, Any]:
    """Call Dodo Payments POST /checkouts using Python stdlib."""
    api_key = (os.getenv("DODO_PAYMENTS_API_KEY") or "").strip()
    url = f"{_dodo_base_url()}/checkouts"
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "RunWindowCoach/1.0",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _is_api_key_configured() -> bool:
    key = (os.getenv("GOOGLE_API_KEY") or "").strip()
    return key not in PLACEHOLDER_KEYS


def _format_duration_simple(seconds: int) -> str:
    hours, rem = divmod(max(0, int(seconds)), 3600)
    minutes, secs = divmod(rem, 60)
    if hours > 0:
        return f"{hours}:{minutes:02d}:{secs:02d}"
    return f"{minutes}:{secs:02d}"


def _pick_winner_and_backup(
    hours: list[dict[str, Any]],
    scores_by_time: dict[str, dict[str, Any]],
) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    """Select the highest-scoring hour as winner and a meaningful backup slot."""
    if not hours:
        return None, None

    enriched: list[dict[str, Any]] = []
    for row in hours:
        t = row["time"]
        sc = scores_by_time.get(t)
        if sc:
            enriched.append({**row, **sc})

    if not enriched:
        return None, None

    ranked = sorted(
        enriched,
        key=lambda x: (
            x.get("score", 0),
            -x.get("rain_prob_pct", 0),
            -abs(x.get("feels_like_c", 18) - 18),
        ),
        reverse=True,
    )
    winner = ranked[0]

    # Prefer a backup from the opposite half of the day or at least 2 hours apart
    backup = None
    for candidate in ranked[1:]:
        if abs(candidate.get("hour", 0) - winner.get("hour", 0)) >= 2:
            backup = candidate
            break
    if backup is None and len(ranked) > 1:
        backup = ranked[1]

    return winner, backup


def _match_hour_by_inputs(
    hours: list[dict[str, Any]],
    score_response: dict[str, Any],
) -> str | None:
    """Match a score_run_window tool response back to its forecast hour time string."""
    inp = score_response.get("inputs") or {}
    if not inp:
        return None
    for row in hours:
        if (
            abs(float(row["temp_c"]) - float(inp.get("temp_c", -999))) <= 0.15
            and abs(float(row["feels_like_c"]) - float(inp.get("feels_like_c", -999))) <= 0.15
            and abs(int(row["humidity_pct"]) - int(inp.get("humidity_pct", -999))) <= 1
            and abs(int(row["rain_prob_pct"]) - int(inp.get("rain_prob_pct", -999))) <= 1
            and abs(float(row["wind_kmh"]) - float(inp.get("wind_kmh", -999))) <= 0.3
        ):
            return row["time"]
    return None


def _build_direct_coach_summary(
    weather: dict[str, Any],
    winner: dict[str, Any] | None,
    backup: dict[str, Any] | None,
    splits: dict[str, Any] | None,
    question: str | None = None,
) -> str:
    """Compose a concise grounded coaching summary directly from live weather & split data."""
    if not winner:
        return (
            "No hourly forecast rows were returned for that location and day. "
            f"Try another nearby city. {ATTRIBUTION}"
        )

    loc = (weather.get("location") or {}).get("city") or "your city"
    date = weather.get("date") or ""
    q = (question or "").strip().lower()

    if q:
        hours = weather.get("hours") or []
        if "6 am" in q or "6am" in q or "morning" in q:
            six_am = next((h for h in hours if h.get("hour") == 6), None)
            if six_am:
                sc6 = score_run_window(
                    temp_c=six_am["temp_c"],
                    feels_like_c=six_am["feels_like_c"],
                    humidity_pct=six_am["humidity_pct"],
                    rain_prob_pct=six_am["rain_prob_pct"],
                    wind_kmh=six_am["wind_kmh"],
                )
                winner_time = winner["time"]
                if winner.get("hour") == 6:
                    compare_note = "6:00 AM is already your top-scoring window."
                elif abs(winner["score"] - sc6["score"]) <= 4:
                    compare_note = "6:00 AM is nearly as good."
                else:
                    compare_note = f"{winner_time} stays more comfortable."
                return (
                    f"At 6:00 AM in {loc}, comfort scores {sc6['score']}/100 "
                    f"(feels {six_am['feels_like_c']:.1f}°C, {six_am['humidity_pct']}% humidity, "
                    f"{six_am['rain_prob_pct']}% rain, {six_am['wind_kmh']:.0f} km/h wind). "
                    f"Compared with the top slot at {winner_time} ({winner['score']}/100), "
                    f"{compare_note} "
                    f"Pace adjustments are rough estimates, not medical advice. {ATTRIBUTION}"
                )
        if "rain" in q:
            wet = [h for h in hours if h.get("rain_prob_pct", 0) >= 30]
            if wet:
                peak = max(wet, key=lambda x: x.get("rain_prob_pct", 0))
                return (
                    f"Peak rain chance reaches {peak['rain_prob_pct']}% around {peak['time']}. "
                    f"If rain picks up, shift to {backup['time'] if backup else winner['time']} "
                    f"or shorten hard speed reps on wet surfaces. "
                    f"Pace adjustments are rough estimates, not medical advice. {ATTRIBUTION}"
                )
            return (
                f"Rain risk stays low across {loc} on {date} (winner {winner['time']} is "
                f"{winner['rain_prob_pct']}% rain chance). If unexpected showers arrive, use "
                f"{backup['time'] if backup else winner['time']} as backup and take turns cautiously. "
                f"Pace adjustments are rough estimates, not medical advice. {ATTRIBUTION}"
            )
        if "lap" in q or "pace" in q:
            if splits:
                return (
                    f"Open lap 1 right around {splits['adjusted_lap_400m']} per 400m "
                    f"(+{splits['slowdown_pct']}% weather buffer for {winner['feels_like_c']:.1f}°C feels-like). "
                    f"Stay relaxed early so you finish close to {splits['adjusted_goal']}. "
                    f"Pace adjustments are rough estimates, not medical advice. {ATTRIBUTION}"
                )

    parts = [
        (
            f"Best window in {loc} on {date} is {winner['time']} "
            f"({winner['score']}/100, {winner['label']}): air {winner['temp_c']:.1f}°C, "
            f"feels {winner['feels_like_c']:.1f}°C, {winner['humidity_pct']}% humidity, "
            f"{winner['rain_prob_pct']}% rain, {winner['wind_kmh']:.0f} km/h wind."
        )
    ]
    if backup:
        parts.append(
            f"Backup slot is {backup['time']} ({backup['score']}/100, feels "
            f"{backup['feels_like_c']:.1f}°C, {backup['rain_prob_pct']}% rain)."
        )
    if splits:
        parts.append(
            f"For {splits['distance_meters']}m (target {splits['original_goal']}), aim for "
            f"{splits['adjusted_goal']} ({splits['adjusted_lap_400m']} per 400m, "
            f"+{splits['slowdown_pct']}% buffer)."
        )
    parts.append(f"Pace adjustments are rough estimates, not medical advice. {ATTRIBUTION}")
    return " ".join(parts)


@app.get("/")
async def root() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "run-window-coach-api",
        "ready": True,
    }


@app.get("/api/health")
async def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "ready": True,
    }


@app.get("/api/billing/plans")
async def billing_plans() -> dict[str, Any]:
    return {
        "status": "ok",
        "provider": "dodo_payments",
        "environment": _dodo_env(),
        "billing_configured": _is_dodo_configured(),
        "plans": DODO_PLANS,
    }


@app.get("/api/billing/status")
async def billing_status(email: str) -> dict[str, Any]:
    key = email.strip().lower()
    sub = _subscriptions.get(key)
    if sub and sub.get("status") == "active":
        return {
            "status": "ok",
            "plan": "pro",
            "subscription_status": "active",
            "provider": "dodo_payments",
            "price_inr": 1,
            "currency": "INR",
            "subscription_id": sub.get("subscription_id"),
            "next_billing_date": sub.get("next_billing_date"),
        }
    return {
        "status": "ok",
        "plan": "free",
        "subscription_status": sub.get("status", "none") if sub else "none",
        "provider": "dodo_payments",
        "price_inr": 0,
        "currency": "INR",
        "subscription_id": sub.get("subscription_id") if sub else None,
        "next_billing_date": None,
    }


@app.post("/api/billing/checkout")
async def create_billing_checkout(req: CheckoutRequest) -> dict[str, Any]:
    if req.plan_id != "pro_monthly":
        raise HTTPException(status_code=400, detail="Unsupported plan selected.")

    if not _is_dodo_configured():
        raise HTTPException(
            status_code=503,
            detail=(
                "Dodo Payments is not configured yet. Add DODO_PAYMENTS_API_KEY and "
                "DODO_PRO_PRODUCT_ID (your ₹1/month INR recurring product) to run_coach/.env "
                "and restart the backend."
            ),
        )

    product_id = (os.getenv("DODO_PRO_PRODUCT_ID") or "").strip()
    default_origin = (os.getenv("FRONTEND_URL") or "http://127.0.0.1:5173").rstrip("/")
    return_url = req.return_url or f"{default_origin}/?checkout=success&plan=pro"

    dodo_payload: dict[str, Any] = {
        "product_cart": [
            {
                "product_id": product_id,
                "quantity": 1,
            }
        ],
        "customer": {
            "email": req.email.strip(),
            "name": (req.name or "Runner").strip(),
        },
        "return_url": return_url,
        "metadata": {
            "plan_id": req.plan_id,
            "user_email": req.email.strip().lower(),
            "price_inr": "1",
        },
    }

    try:
        session = await asyncio.to_thread(_create_dodo_checkout_session, dodo_payload)
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="replace")[:300]
        raise HTTPException(
            status_code=502,
            detail=f"Dodo Payments checkout error ({exc.code}): {err_body}",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Unable to reach Dodo Payments right now: {exc}",
        ) from exc

    checkout_url = session.get("checkout_url")
    if not checkout_url:
        raise HTTPException(
            status_code=502,
            detail="Dodo Payments did not return a checkout_url.",
        )

    return {
        "status": "ok",
        "provider": "dodo_payments",
        "environment": _dodo_env(),
        "session_id": session.get("session_id"),
        "checkout_url": checkout_url,
    }


def _verify_dodo_signature(
    raw_body: bytes,
    webhook_id: str,
    webhook_timestamp: str,
    webhook_signature: str,
    secret: str,
) -> bool:
    """Verify Standard Webhooks HMAC-SHA256 signature sent by Dodo Payments."""
    if not (webhook_id and webhook_timestamp and webhook_signature and secret):
        return False

    try:
        ts = int(webhook_timestamp)
    except ValueError:
        return False
    # Reject stale/replayed webhooks older than 5 minutes
    if abs(int(time.time()) - ts) > 300:
        return False

    key_str = secret[len("whsec_") :] if secret.startswith("whsec_") else secret
    try:
        key_bytes = base64.b64decode(key_str)
    except Exception:
        key_bytes = secret.encode("utf-8")

    signed_payload = f"{webhook_id}.{webhook_timestamp}.".encode("utf-8") + raw_body
    expected_b64 = base64.b64encode(
        hmac.new(key_bytes, signed_payload, hashlib.sha256).digest()
    ).decode("ascii")

    for candidate in webhook_signature.split(" "):
        parts = candidate.strip().split(",", 1)
        if len(parts) == 2 and parts[0] == "v1":
            if hmac.compare_digest(parts[1], expected_b64):
                return True
    return False


@app.post("/api/billing/webhook")
async def dodo_webhook(request: Request) -> dict[str, Any]:
    """Handle Dodo Payments subscription lifecycle webhooks securely.

    Expected event types: subscription.active, subscription.renewed,
    subscription.on_hold, subscription.cancelled, subscription.failed,
    subscription.expired.
    """
    secret = (os.getenv("DODO_WEBHOOK_SECRET") or "").strip()
    if not secret or secret in DODO_PLACEHOLDER_VALUES:
        raise HTTPException(
            status_code=503,
            detail="Webhook secret is not configured; refusing unverified webhook.",
        )

    raw_body = await request.body()
    webhook_id = request.headers.get("webhook-id", "")
    webhook_timestamp = request.headers.get("webhook-timestamp", "")
    webhook_signature = request.headers.get("webhook-signature", "")

    if not _verify_dodo_signature(
        raw_body, webhook_id, webhook_timestamp, webhook_signature, secret
    ):
        raise HTTPException(status_code=401, detail="Invalid webhook signature.")

    try:
        raw_request = json.loads(raw_body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=400, detail="Invalid JSON payload.") from exc

    event_type = str(raw_request.get("type") or "").strip().lower()
    data = raw_request.get("data") or {}
    customer = data.get("customer") or {}
    metadata = data.get("metadata") or {}
    email = str(metadata.get("user_email") or customer.get("email") or "").strip().lower()

    if not email:
        return {"status": "ignored", "reason": "missing customer email"}

    if event_type in {"subscription.active", "subscription.renewed"}:
        _subscriptions[email] = {
            "status": "active",
            "subscription_id": data.get("subscription_id"),
            "next_billing_date": data.get("next_billing_date"),
        }
    elif event_type in {
        "subscription.cancelled",
        "subscription.on_hold",
        "subscription.failed",
        "subscription.expired",
    }:
        _subscriptions[email] = {
            "status": event_type.split(".", 1)[-1],
            "subscription_id": data.get("subscription_id"),
            "next_billing_date": None,
        }

    return {"status": "ok", "event": event_type, "email": email}


@app.post("/api/plan")
async def create_plan(req: PlanRequest) -> dict[str, Any]:
    user_id = "local_runner"
    session_id = (req.session_id or "").strip() or f"run-{uuid.uuid4().hex[:10]}"

    weather_data: dict[str, Any] | None = None
    agent_scored_items: list[dict[str, Any]] = []
    splits_data: dict[str, Any] | None = None
    final_texts: list[str] = []

    if _is_api_key_configured():
        existing = await session_service.get_session(
            app_name=APP_NAME,
            user_id=user_id,
            session_id=session_id,
        )
        if existing is None:
            await session_service.create_session(
                app_name=APP_NAME,
                user_id=user_id,
                session_id=session_id,
            )

        goal_str = _format_duration_simple(req.goal_seconds)
        if req.question and req.question.strip():
            prompt = (
                f"Context: city={req.city}, day={req.day}, "
                f"distance={req.distance_meters}m, goal_time={goal_str} ({req.goal_seconds}s). "
                f"Follow-up question: {req.question.strip()}"
            )
        else:
            prompt = (
                f"Plan my outdoor run in {req.city} for {req.day}. "
                f"Target workout: {req.distance_meters}m in {goal_str} ({req.goal_seconds} seconds). "
                "Check hourly weather, score the best morning and evening hours using the scoring tool, "
                "pick the winning hour and backup hour, and calculate weather-adjusted 400m splits "
                "for the winning hour."
            )

        content = genai_types.Content(
            role="user",
            parts=[genai_types.Part(text=prompt)],
        )

        try:
            async for event in runner.run_async(
                user_id=user_id,
                session_id=session_id,
                new_message=content,
            ):
                ev_content = getattr(event, "content", None)
                parts = getattr(ev_content, "parts", None) or []
                for part in parts:
                    fn_resp = getattr(part, "function_response", None)
                    if fn_resp is not None:
                        resp_obj = getattr(fn_resp, "response", None)
                        if hasattr(resp_obj, "model_dump"):
                            resp_dict = resp_obj.model_dump()
                        elif hasattr(resp_obj, "items"):
                            resp_dict = dict(resp_obj)
                        elif isinstance(resp_obj, dict):
                            resp_dict = resp_obj
                        else:
                            resp_dict = {"result": str(resp_obj)}

                        if fn_resp.name == "get_hourly_weather" and resp_dict.get("status") == "ok":
                            weather_data = resp_dict
                        elif fn_resp.name == "score_run_window" and resp_dict.get("status") == "ok":
                            agent_scored_items.append(resp_dict)
                        elif fn_resp.name == "calculate_run_splits" and resp_dict.get("status") == "ok":
                            splits_data = resp_dict

                    # Skip internal reasoning/thought parts when extracting user-facing text
                    if getattr(part, "thought", False):
                        continue
                    text_val = getattr(part, "text", None)
                    if text_val and text_val.strip() and not getattr(part, "function_call", None):
                        if getattr(event, "is_final_response", None) and event.is_final_response():
                            final_texts.append(text_val.strip())

                # Fallback: capture plain model text if runner did not mark event final
                if not final_texts and ev_content and getattr(ev_content, "role", None) == "model":
                    model_texts = [
                        p.text.strip()
                        for p in parts
                        if not getattr(p, "thought", False)
                        and getattr(p, "text", None)
                        and p.text.strip()
                    ]
                    if model_texts and not any(getattr(p, "function_call", None) for p in parts):
                        final_texts.extend(model_texts)
        except Exception:
            # Fall back seamlessly to direct live Open-Meteo planning if AI call errors
            final_texts = []

    cached = _session_cache.get(session_id) or {}
    cached_weather = cached.get("weather")
    if weather_data is None and cached_weather:
        cached_city = str((cached_weather.get("location") or {}).get("city", "")).strip().lower()
        cached_day = str(cached_weather.get("day_label", "")).strip().lower()
        if (
            cached_day == req.day.strip().lower()
            and (
                cached_city == req.city.strip().lower()
                or req.city.strip().lower() in cached_city
                or cached_city in req.city.strip().lower()
            )
        ):
            weather_data = cached_weather

    # If the agent returned text without calling get_hourly_weather on a fresh session
    # (or if the user changed city/day), fetch off the event loop so UI stays grounded.
    if weather_data is None:
        from run_coach.agent import get_hourly_weather as _fetch_weather

        fallback_weather = await asyncio.to_thread(_fetch_weather, req.city, req.day)
        if fallback_weather.get("status") == "ok":
            weather_data = fallback_weather

    hours: list[dict[str, Any]] = (weather_data or {}).get("hours") or []
    agent_scored_times: dict[str, dict[str, Any]] = {}
    for item in agent_scored_items:
        matched_time = _match_hour_by_inputs(hours, item)
        if matched_time:
            agent_scored_times[matched_time] = item

    scores_list: list[dict[str, Any]] = []
    scores_by_time: dict[str, dict[str, Any]] = {}
    for row in hours:
        t = row["time"]
        if t in agent_scored_times:
            sc = agent_scored_times[t]
        else:
            sc = score_run_window(
                temp_c=row["temp_c"],
                feels_like_c=row["feels_like_c"],
                humidity_pct=row["humidity_pct"],
                rain_prob_pct=row["rain_prob_pct"],
                wind_kmh=row["wind_kmh"],
            )
        entry = {
            "time": t,
            "hour": row["hour"],
            "score": sc.get("score", 0),
            "label": sc.get("label", ""),
            "deductions": sc.get("deductions", {}),
            "summary": sc.get("summary", ""),
        }
        scores_list.append(entry)
        scores_by_time[t] = entry

    winner_hour, backup_hour = _pick_winner_and_backup(hours, scores_by_time)
    if winner_hour is None and cached.get("winner_hour"):
        winner_hour = cached["winner_hour"]
        backup_hour = cached.get("backup_hour")

    if splits_data is None and winner_hour is not None:
        splits_data = calculate_run_splits(
            distance_meters=req.distance_meters,
            goal_seconds=req.goal_seconds,
            feels_like_c=winner_hour["feels_like_c"],
            humidity_pct=winner_hour["humidity_pct"],
            wind_kmh=winner_hour["wind_kmh"],
        )
    elif splits_data is None and cached.get("splits"):
        splits_data = cached["splits"]

    coach_summary = "\n\n".join(final_texts).strip()
    if not coach_summary:
        coach_summary = _build_direct_coach_summary(
            weather=weather_data or {},
            winner=winner_hour,
            backup=backup_hour,
            splits=splits_data,
            question=req.question,
        )

    if weather_data is not None:
        if session_id in _session_cache:
            _session_cache.pop(session_id, None)
        elif len(_session_cache) >= MAX_CACHED_SESSIONS:
            oldest_key = next(iter(_session_cache))
            _session_cache.pop(oldest_key, None)
        _session_cache[session_id] = {
            "weather": weather_data,
            "winner_hour": winner_hour,
            "backup_hour": backup_hour,
            "splits": splits_data,
        }

    return {
        "status": "ok",
        "session_id": session_id,
        "weather": weather_data,
        "scores": scores_list,
        "winner_hour": winner_hour,
        "backup_hour": backup_hour,
        "splits": splits_data,
        "coach_summary": coach_summary,
        "attribution": ATTRIBUTION,
    }
