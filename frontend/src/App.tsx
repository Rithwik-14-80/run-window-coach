import { useEffect, useState } from "react";
import {
  AlertCircle,
  Sun,
  Clock,
  Timer,
  ArrowRight,
  LogOut,
  Zap,
  User,
  Lock,
  History,
} from "lucide-react";
import type { HealthResponse, PlanResponse } from "./types";
import { parseGoalTimeToSeconds, formatHour12, getScoreTheme } from "./utils";
import {
  firebaseDeleteAccount,
  firebaseEmailSignIn,
  firebaseEmailSignUp,
  firebaseForgotPassword,
  firebaseGoogleSignIn,
  firebaseSignOut,
  isFirebaseConfigured,
  subscribeAuthState,
} from "./lib/firebase";
import {
  addHistoryItem,
  clearHistory,
  consumeQuota,
  deleteHistoryItem,
  formatCountdown,
  getHistory,
  getNextResetTimestamp,
  getQuota,
  updateHistoryItem,
  wipeUserData,
  type QuotaState,
  type SearchHistoryItem,
} from "./lib/storage";
import { AuthLanding, type AuthUser } from "./components/AuthLanding";
import { ControlPill } from "./components/ControlPill";
import { HeroWinnerCard } from "./components/HeroWinnerCard";
import { ComfortRibbon } from "./components/ComfortRibbon";
import { SplitCards } from "./components/SplitCards";
import { FollowUpBar, type FollowUpMessage } from "./components/FollowUpBar";
import { ProfilePage } from "./components/ProfilePage";
import { PlansPage, type BillingStatus } from "./components/PlansPage";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [view, setView] = useState<"planner" | "profile" | "plans">("planner");
  const [billingStatus, setBillingStatus] = useState<BillingStatus>({
    plan: "free",
    subscription_status: "none",
    provider: "dodo_payments",
    price_inr: 0,
    next_billing_date: null,
  });
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);
  const isPro =
    billingStatus.plan === "pro" && billingStatus.subscription_status === "active";

  const [quota, setQuota] = useState<QuotaState>({
    date: "",
    used: 0,
    limit: 3,
    remaining: 3,
    resetsAt: getNextResetTimestamp(),
  });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [history, setHistory] = useState<SearchHistoryItem[]>([]);
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);
  const [viewingSavedLabel, setViewingSavedLabel] = useState<string | null>(null);
  const [savedSummaryItem, setSavedSummaryItem] = useState<SearchHistoryItem | null>(null);

  const [city, setCity] = useState("Guntur");
  const [day, setDay] = useState<"today" | "tomorrow">("tomorrow");
  const [distanceMeters, setDistanceMeters] = useState(1600);
  const [goalTime, setGoalTime] = useState("4:30");
  const [goalError, setGoalError] = useState<string | null>(null);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [offline, setOffline] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [limitHit, setLimitHit] = useState(false);
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [followUps, setFollowUps] = useState<FollowUpMessage[]>([]);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthReady(true);
      return;
    }
    const unsub = subscribeAuthState((fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load per-user free trial quota, search history, and Dodo subscription status
  useEffect(() => {
    if (!user) return;
    setQuota(getQuota(user.email));
    setHistory(getHistory(user.email));
    setLimitHit(false);
    setActiveHistoryId(null);
    setViewingSavedLabel(null);
    setSavedSummaryItem(null);

    let active = true;
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") === "success") {
      setView("plans");
      setCheckoutNotice(
        "Returned from Dodo Payments checkout. Your Pro status syncs automatically once payment confirmation arrives."
      );
      window.history.replaceState({}, "", window.location.pathname);
    }

    async function loadBillingStatus() {
      try {
        const res = await fetch(
          `${API_BASE}/api/billing/status?email=${encodeURIComponent(user!.email)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (active) {
          setBillingStatus({
            plan: data.plan === "pro" ? "pro" : "free",
            subscription_status: String(data.subscription_status || "none"),
            provider: String(data.provider || "dodo_payments"),
            price_inr: Number(data.price_inr || 0),
            next_billing_date: data.next_billing_date ?? null,
          });
        }
      } catch {
        // leave free default if offline
      }
    }
    loadBillingStatus();
    return () => {
      active = false;
    };
  }, [user]);

  // Live 1-second countdown timer that automatically resets the free tier limit
  useEffect(() => {
    if (!user) return;
    const interval = window.setInterval(() => {
      const currentNow = Date.now();
      setNowMs(currentNow);
      if (currentNow >= quota.resetsAt) {
        const refreshed = getQuota(user.email);
        setQuota(refreshed);
        if (refreshed.remaining > 0) {
          setLimitHit(false);
        }
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [user, quota.resetsAt]);

  const resetCountdown = formatCountdown(Math.max(0, quota.resetsAt - nowMs));

  useEffect(() => {
    let active = true;
    async function checkHealth() {
      try {
        const res = await fetch(`${API_BASE}/api/health`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: HealthResponse = await res.json();
        if (active) {
          setHealth(data);
          setOffline(false);
        }
      } catch {
        if (active) {
          setHealth(null);
          setOffline(true);
        }
      }
    }
    checkHealth();
    const timer = offline ? window.setInterval(checkHealth, 15000) : undefined;
    return () => {
      active = false;
      if (timer) window.clearInterval(timer);
    };
  }, [offline]);

  async function runPlan(followUpQuestion?: string) {
    if (loading) return;
    setErrorMsg(null);
    setLimitHit(false);

    const trimmedFollowUp = followUpQuestion?.trim();

    // Enforce 3 free run plans/day on new forecast requests (Pro & follow-ups are unlimited)
    if (!trimmedFollowUp && user && !isPro) {
      const latestQuota = getQuota(user.email);
      setQuota(latestQuota);
      if (latestQuota.remaining <= 0) {
        setLimitHit(true);
        return;
      }
    }

    const parsedSeconds = parseGoalTimeToSeconds(goalTime);
    if (!parsedSeconds) {
      setGoalError("Use MM:SS (e.g. 4:30)");
      return;
    }
    setGoalError(null);

    const trimmedCity = city.trim();
    if (!trimmedCity) {
      setErrorMsg("Enter a city name to check conditions.");
      return;
    }

    setLoading(true);
    setSavedSummaryItem(null);
    if (trimmedFollowUp) {
      setFollowUps((prev) => [...prev, { role: "user", text: trimmedFollowUp }]);
    } else {
      setFollowUps([]);
    }

    try {
      const res = await fetch(`${API_BASE}/api/plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          city: trimmedCity,
          day,
          distance_meters: distanceMeters,
          goal_seconds: parsedSeconds,
          session_id: trimmedFollowUp ? sessionId : null,
          question: trimmedFollowUp ?? null,
        }),
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (trimmedFollowUp) {
          setFollowUps((prev) => prev.slice(0, -1));
        }
        const detail =
          typeof body?.detail === "string"
            ? body.detail
            : "Unable to load workout plan right now.";
        setErrorMsg(detail);
        return;
      }

      const data = body as PlanResponse;
      setSessionId(data.session_id);
      setOffline(false);

      if (trimmedFollowUp) {
        const nextPlan: PlanResponse = {
          ...data,
          weather: data.weather ?? plan?.weather ?? null,
          scores: data.scores?.length ? data.scores : plan?.scores ?? [],
          winner_hour: data.winner_hour ?? plan?.winner_hour ?? null,
          backup_hour: data.backup_hour ?? plan?.backup_hour ?? null,
          splits: data.splits ?? plan?.splits ?? null,
          coach_summary: plan?.coach_summary || data.coach_summary,
        };
        setPlan(nextPlan);
        let nextFollowUps: FollowUpMessage[] = [...followUps, { role: "user", text: trimmedFollowUp }];
        if (data.coach_summary) {
          nextFollowUps = [...nextFollowUps, { role: "coach", text: data.coach_summary }];
          setFollowUps((prev) => [...prev, { role: "coach", text: data.coach_summary }]);
        }
        if (user && activeHistoryId) {
          setHistory(
            updateHistoryItem(user.email, activeHistoryId, {
              plan: nextPlan,
              followUps: nextFollowUps,
            })
          );
        }
      } else {
        setPlan(data);
        setViewingSavedLabel(null);
        if (user) {
          if (!isPro) {
            setQuota(consumeQuota(user.email));
          }
          const { list, addedId } = addHistoryItem(user.email, {
            city: data.weather?.location.city || trimmedCity,
            day,
            distanceMeters,
            goalSeconds: parsedSeconds,
            goalLabel: goalTime.trim(),
            winnerTime: data.winner_hour?.time ?? null,
            winnerScore: data.winner_hour?.score ?? null,
            adjustedGoal: data.splits?.adjusted_goal ?? null,
            plan: data,
            followUps: [],
          });
          setHistory(list);
          setActiveHistoryId(addedId);
        }
        if (!data.weather && !data.coach_summary) {
          setErrorMsg("No forecast data was returned for this location. Try another city.");
        }
      }
    } catch {
      if (trimmedFollowUp) {
        setFollowUps((prev) => prev.slice(0, -1));
      }
      setOffline(true);
      setErrorMsg("Unable to reach the planner service right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function handleDistanceSelect(meters: number, defaultGoal?: string) {
    setDistanceMeters(meters);
    if (defaultGoal) {
      setGoalTime(defaultGoal);
      setGoalError(null);
    }
  }

  function handleSelectHistory(item: SearchHistoryItem) {
    setCity(item.city);
    setDay(item.day);
    setDistanceMeters(item.distanceMeters);
    setGoalTime(item.goalLabel);
    setGoalError(null);
    setLimitHit(false);
    setErrorMsg(null);
    setActiveHistoryId(item.id);
    setView("planner");

    if (item.plan) {
      setSavedSummaryItem(null);
      setPlan(item.plan);
      setSessionId(item.plan.session_id || null);
      setFollowUps(item.followUps ?? []);
      setViewingSavedLabel(`${item.city} · ${item.day}`);
    } else {
      // Older history entry: show its saved summary card directly (no error banner)
      setPlan(null);
      setSessionId(null);
      setFollowUps([]);
      setViewingSavedLabel(null);
      setSavedSummaryItem(item);
    }
  }

  function handleDeleteHistoryItem(id: string) {
    if (!user) return;
    if (activeHistoryId === id) {
      setActiveHistoryId(null);
      setViewingSavedLabel(null);
      setSavedSummaryItem(null);
    }
    setHistory(deleteHistoryItem(user.email, id));
  }

  function handleClearHistory() {
    if (!user) return;
    setActiveHistoryId(null);
    setViewingSavedLabel(null);
    setSavedSummaryItem(null);
    setHistory(clearHistory(user.email));
  }

  async function handleSignOut() {
    try {
      await firebaseSignOut();
    } catch {
      // ignore sign-out error
    }
    setUser(null);
    setPlan(null);
    setFollowUps([]);
    setSessionId(null);
    setView("planner");
    setLimitHit(false);
    setSavedSummaryItem(null);
    setCheckoutNotice(null);
    setBillingStatus({
      plan: "free",
      subscription_status: "none",
      provider: "dodo_payments",
      price_inr: 0,
      next_billing_date: null,
    });
  }

  async function handleDeleteAccount(password?: string) {
    if (!user) return;
    if (isFirebaseConfigured) {
      await firebaseDeleteAccount(password);
    }
    wipeUserData(user.email);
    setUser(null);
    setPlan(null);
    setFollowUps([]);
    setSessionId(null);
    setHistory([]);
    setView("planner");
    setLimitHit(false);
    setSavedSummaryItem(null);
    setCheckoutNotice(null);
    setBillingStatus({
      plan: "free",
      subscription_status: "none",
      provider: "dodo_payments",
      price_inr: 0,
      next_billing_date: null,
    });
  }

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0E12] text-slate-300">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/15 border-t-[#A3E635]" />
      </div>
    );
  }

  if (!user) {
    return (
      <AuthLanding
        onAuthenticated={setUser}
        onGoogleSignIn={firebaseGoogleSignIn}
        onEmailSignIn={firebaseEmailSignIn}
        onEmailSignUp={firebaseEmailSignUp}
        onForgotPassword={firebaseForgotPassword}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0E12] text-white">
      {/* Unified RUNWINDOW top navbar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#1F2329]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setView("planner")}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#A3E635] text-[#0E1116]">
              <Zap className="h-4 w-4 fill-current" />
            </span>
            <span
              className="text-lg font-extrabold uppercase tracking-[-0.03em] text-white"
              style={{ fontFamily: "var(--font-poster)" }}
            >
              RUNWINDOW
            </span>
          </button>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Plans / Subscription Nav Pill */}
            <button
              type="button"
              onClick={() => setView((v) => (v === "plans" ? "planner" : "plans"))}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold cursor-pointer transition-colors ${
                view === "plans"
                  ? "border-[#A3E635] bg-[#A3E635] text-[#0E1116]"
                  : "border-white/12 bg-white/[0.04] text-slate-200 hover:border-[#A3E635]/45 hover:text-white"
              }`}
            >
              <span>{isPro ? "Pro" : "Plans · ₹1"}</span>
            </button>

            {/* Free Trial Counter Pill */}
            <button
              type="button"
              onClick={() => setView(isPro ? "plans" : "profile")}
              title={isPro ? "Active Pro plan" : "View free trial usage & search history"}
              className={`hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold cursor-pointer transition-colors sm:inline-flex tabular-nums ${
                isPro
                  ? "border-[#A3E635]/45 bg-[#A3E635]/15 text-[#A3E635]"
                  : quota.remaining === 0
                  ? "border-rose-500/40 bg-rose-500/12 text-rose-300"
                  : "border-[#A3E635]/35 bg-[#A3E635]/10 text-[#A3E635] hover:bg-[#A3E635]/20"
              }`}
            >
              <Zap className="h-3 w-3" />
              <span>
                {isPro
                  ? "Unlimited"
                  : quota.remaining === 0
                  ? `0/${quota.limit} · ${resetCountdown}`
                  : `${quota.remaining}/${quota.limit} free left`}
              </span>
            </button>

            <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-[#14171D] px-3 py-1.5 text-[11px] font-semibold text-slate-200 md:inline-flex">
              <span
                className={`h-2 w-2 rounded-full ${
                  offline
                    ? "bg-rose-500"
                    : health?.ready
                    ? "bg-[#A3E635]"
                    : health
                    ? "bg-amber-400"
                    : "bg-slate-400"
                }`}
              />
              <span>
                {offline
                  ? "Offline"
                  : health?.ready
                  ? "Ready"
                  : health
                  ? "Setup pending"
                  : "Connecting"}
              </span>
            </div>

            {/* Profile & History Button */}
            <button
              type="button"
              onClick={() => setView((v) => (v === "profile" ? "planner" : "profile"))}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                view === "profile"
                  ? "border-[#A3E635] bg-[#A3E635] text-[#0E1116]"
                  : "border-white/12 bg-white/[0.04] text-slate-200 hover:border-white/25 hover:bg-white/[0.1]"
              }`}
            >
              <User className={`h-3.5 w-3.5 ${view === "profile" ? "text-[#0E1116]" : "text-[#A3E635]"}`} />
              <span className="max-w-[120px] truncate">{user.name}</span>
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              title={`Sign out (${user.email})`}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer transition-colors hover:border-white/25 hover:bg-white/[0.1] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {view === "plans" ? (
          <PlansPage
            apiBase={API_BASE}
            user={user}
            billingStatus={billingStatus}
            onBack={() => setView("planner")}
            onCheckoutSuccessNotice={checkoutNotice}
          />
        ) : view === "profile" ? (
          <ProfilePage
            user={user}
            quota={quota}
            resetCountdown={resetCountdown}
            isPro={isPro}
            history={history}
            onBack={() => setView("planner")}
            onOpenPlans={() => setView("plans")}
            onSelectHistory={handleSelectHistory}
            onDeleteHistoryItem={handleDeleteHistoryItem}
            onClearHistory={handleClearHistory}
            onDeleteAccount={handleDeleteAccount}
          />
        ) : (
          <>
            {/* Heading */}
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#A3E635]">
                  Outdoor Workout Planner
                </p>
                <h1
                  className="mt-1.5 text-3xl font-extrabold uppercase tracking-[-0.03em] text-white sm:text-4xl"
                  style={{ fontFamily: "var(--font-poster)" }}
                >
                  Plan your fastest window.
                </h1>
                <p className="mt-1.5 text-sm text-slate-400">
                  Compare hourly comfort and get weather-adjusted 400m track splits.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setView("profile")}
                className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-[#14171D] px-3.5 py-2 text-xs font-semibold text-slate-200 cursor-pointer transition-colors hover:border-[#A3E635]/45 hover:text-white"
              >
                <History className="h-3.5 w-3.5 text-[#A3E635]" />
                <span>History ({history.length})</span>
              </button>
            </div>

            {/* Planner Control Bar */}
            <ControlPill
              city={city}
              onCityChange={setCity}
              day={day}
              onDayChange={setDay}
              distanceMeters={distanceMeters}
              onDistanceSelect={handleDistanceSelect}
              goalTime={goalTime}
              onGoalTimeChange={(v) => {
                setGoalTime(v);
                if (goalError) setGoalError(null);
              }}
              goalError={goalError}
              loading={loading}
              onSubmit={() => runPlan()}
            />

            {/* Free Trial Limit Reached Banner */}
            {!isPro && (limitHit || quota.remaining === 0) && (
              <div
                role="alert"
                className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#A3E635]/40 bg-[#14171D] p-5"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#A3E635]/15 text-[#A3E635]">
                    <Lock className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-white">
                      Free trial daily limit reached (3/3 used)
                    </h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
                      Resets automatically in{" "}
                      <span className="font-bold text-[#A3E635] tabular-nums">
                        {resetCountdown}
                      </span>
                      , or upgrade to Pro for unlimited daily plans at ₹1/month via Dodo Payments.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setView("plans")}
                    className="btn-accent rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer"
                  >
                    Upgrade · ₹1/mo
                  </button>
                  <button
                    type="button"
                    onClick={() => setView("profile")}
                    className="btn-dark rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    History
                  </button>
                </div>
              </div>
            )}

            {/* Error Alert */}
            {errorMsg && (
              <div
                role="alert"
                className="mt-5 flex items-center gap-2.5 rounded-2xl border border-rose-500/35 bg-rose-500/12 px-4 py-3 text-sm font-medium text-rose-200"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            <main className="mt-6 space-y-6">
              {/* Saved summary card for older history items without a full hourly snapshot */}
              {!plan && !loading && savedSummaryItem && (
                <section className="card rounded-3xl p-6 sm:p-7" aria-label="Saved search summary">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A3E635]/35 bg-[#A3E635]/10 px-2.5 py-1 text-[11px] font-bold text-[#A3E635]">
                        Saved search summary
                      </span>
                      <h2 className="mt-3 text-3xl font-bold tracking-tight text-white">
                        {savedSummaryItem.city}
                      </h2>
                      <p className="mt-1 text-sm capitalize text-slate-400">
                        {savedSummaryItem.day} · {savedSummaryItem.distanceMeters}m · Goal{" "}
                        {savedSummaryItem.goalLabel}
                      </p>
                    </div>

                    {typeof savedSummaryItem.winnerScore === "number" && (
                      <span
                        className={`rounded-full border px-3.5 py-1.5 text-sm font-bold tabular-nums ${
                          getScoreTheme(savedSummaryItem.winnerScore).softBg
                        }`}
                      >
                        Comfort {savedSummaryItem.winnerScore}/100
                      </span>
                    )}
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                      <div className="text-xs font-medium text-slate-400">Best run hour</div>
                      <div className="mt-1 text-xl font-bold text-white tabular-nums">
                        {savedSummaryItem.winnerTime
                          ? formatHour12(savedSummaryItem.winnerTime)
                          : "—"}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                      <div className="text-xs font-medium text-slate-400">Adjusted goal</div>
                      <div className="mt-1 text-xl font-bold text-[#A3E635] tabular-nums">
                        {savedSummaryItem.adjustedGoal ?? "—"}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                      <div className="text-xs font-medium text-slate-400">Original target</div>
                      <div className="mt-1 text-xl font-bold text-white tabular-nums">
                        {savedSummaryItem.goalLabel}
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                    <p className="text-xs text-slate-400">
                      This summary was saved before full hourly charts were stored. Refresh to load
                      live 5 AM – 8 PM conditions and 400m splits.
                    </p>
                    <button
                      type="button"
                      disabled={loading || (!isPro && quota.remaining === 0)}
                      onClick={() => runPlan()}
                      className="btn-accent inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      <span>Load full live forecast</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </section>
              )}

              {/* Cohesive Obsidian Empty State */}
              {!plan && !loading && !savedSummaryItem && (
                <section className="card overflow-hidden rounded-3xl">
                  <div className="grid grid-cols-1 lg:grid-cols-12">
                    <div className="flex flex-col justify-center p-6 sm:p-8 lg:col-span-7">
                      <h2 className="text-xl font-bold tracking-tight text-white">
                        Know before you lace up
                      </h2>
                      <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-400">
                        Pick your city, distance, and goal time above to find the cleanest hour
                        between 5 AM and 8 PM — complete with a backup slot and adjusted 400m
                        splits.
                      </p>
                      <div className="mt-5 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          disabled={!isPro && quota.remaining === 0}
                          onClick={() => runPlan()}
                          className="btn-accent inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <span>Check {city || "Guntur"} for {day}</span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                        <span className="text-xs font-medium text-slate-400 tabular-nums">
                          {isPro
                            ? "Unlimited plans active (Pro)"
                            : `${quota.remaining} of ${quota.limit} free plans left today`}
                        </span>
                      </div>
                    </div>

                    <div className="border-t border-white/10 bg-black/25 p-6 sm:p-8 lg:col-span-5 lg:border-l lg:border-t-0">
                      <div className="space-y-3">
                        <PreviewItem
                          icon={Sun}
                          title="Best hour & backup slot"
                          text="Weighs heat, humidity, rain risk, and wind automatically."
                        />
                        <PreviewItem
                          icon={Clock}
                          title="Full 5 AM – 8 PM outlook"
                          text="Tap any hour bar to compare morning and evening comfort."
                        />
                        <PreviewItem
                          icon={Timer}
                          title="Adjusted 400m lap splits"
                          text="Practical weather buffers so you pace every lap smoothly."
                        />
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* Loading Card */}
              {loading && !plan && (
                <section className="card rounded-3xl p-8 text-center">
                  <div className="mx-auto h-8 w-8 animate-spin rounded-full border-3 border-white/15 border-t-[#A3E635]" />
                  <p className="mt-3 text-sm font-semibold text-white">
                    Checking weather and building your plan for {city}…
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    This usually takes a few seconds.
                  </p>
                </section>
              )}

              {/* Live Results */}
              {plan && (
                <>
                  {viewingSavedLabel && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#A3E635]/30 bg-[#A3E635]/8 px-4 py-2.5 text-xs">
                      <span className="font-medium text-slate-200">
                        Viewing saved result for{" "}
                        <span className="font-bold text-[#A3E635] capitalize">
                          {viewingSavedLabel}
                        </span>{" "}
                        (no free plan credit used).
                      </span>
                      <button
                        type="button"
                        onClick={() => runPlan()}
                        disabled={loading || (!isPro && quota.remaining === 0)}
                        className="font-bold text-[#A3E635] cursor-pointer hover:underline disabled:opacity-50"
                      >
                        Refresh live forecast
                      </button>
                    </div>
                  )}
                  {plan.weather && plan.winner_hour ? (
                    <>
                      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
                        <div className="space-y-6 lg:col-span-7">
                          <HeroWinnerCard
                            winner={plan.winner_hour}
                            backup={plan.backup_hour}
                            weather={plan.weather}
                            coachSummary={plan.coach_summary}
                          />
                          <FollowUpBar
                            loading={loading}
                            messages={followUps}
                            onAsk={(q) => runPlan(q)}
                          />
                        </div>

                        <div className="lg:col-span-5">
                          {plan.splits && <SplitCards splits={plan.splits} />}
                        </div>
                      </div>

                      <ComfortRibbon
                        hours={plan.weather.hours}
                        scores={plan.scores}
                        winnerTime={plan.winner_hour.time}
                        backupTime={plan.backup_hour?.time ?? null}
                      />
                    </>
                  ) : (
                    <div className="space-y-5">
                      <section className="card rounded-3xl p-6">
                        <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-[#A3E635]">
                          Coach summary
                        </h3>
                        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-300">
                          {plan.coach_summary ||
                            "No hourly forecast was returned. Please try again."}
                        </p>
                      </section>
                      <FollowUpBar
                        loading={loading}
                        messages={followUps}
                        onAsk={(q) => runPlan(q)}
                      />
                    </div>
                  )}
                </>
              )}
            </main>
          </>
        )}

        {/* Unified Footer */}
        <footer className="mt-12 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-5 text-xs text-slate-500">
          <span>Weather data by Open-Meteo.com (CC BY 4.0)</span>
          <span>Pace adjustments are rough estimates, not medical advice.</span>
        </footer>
      </div>
    </div>
  );
}

function PreviewItem({
  icon: Icon,
  title,
  text,
}: {
  icon: typeof Sun;
  title: string;
  text: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-white/[0.08] bg-[#14171D] p-3.5">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#A3E635]/12 text-[#A3E635]">
        <Icon className="h-4 w-4" />
      </div>
      <div>
        <div className="text-sm font-semibold text-white">{title}</div>
        <div className="mt-0.5 text-xs leading-relaxed text-slate-400">{text}</div>
      </div>
    </div>
  );
}
