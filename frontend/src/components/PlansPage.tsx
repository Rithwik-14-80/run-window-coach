import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  CreditCard,
  Loader2,
  ShieldCheck,
  Zap,
  AlertCircle,
  ExternalLink,
} from "lucide-react";
import type { AuthUser } from "./AuthLanding";

export interface BillingPlan {
  id: string;
  name: string;
  price_inr: number;
  currency: string;
  interval: string;
  daily_limit: number | null;
  provider: string | null;
  features: string[];
}

export interface BillingStatus {
  plan: "free" | "pro";
  subscription_status: string;
  provider: string;
  price_inr: number;
  next_billing_date: string | null;
}

interface PlansPageProps {
  apiBase: string;
  user: AuthUser;
  billingStatus: BillingStatus;
  onBack: () => void;
  onCheckoutSuccessNotice?: string | null;
}

const FALLBACK_PLANS: BillingPlan[] = [
  {
    id: "free",
    name: "Free Trial",
    price_inr: 0,
    currency: "INR",
    interval: "month",
    daily_limit: 3,
    provider: null,
    features: [
      "3 run plans per day (auto-reset timer)",
      "5 AM – 8 PM hourly comfort scan",
      "Winning hour & backup slot scoring",
      "400m weather-adjusted split table",
      "Saved search history on this device",
    ],
  },
  {
    id: "pro_monthly",
    name: "Pro",
    price_inr: 1,
    currency: "INR",
    interval: "month",
    daily_limit: null,
    provider: "dodo_payments",
    features: [
      "Unlimited daily run plans & refreshes",
      "Multi-city weather comparison anytime",
      "Full saved forecast snapshots & history",
      "Priority coaching follow-ups",
      "Cancel anytime via Dodo Payments",
    ],
  },
];

export function PlansPage({
  apiBase,
  user,
  billingStatus,
  onBack,
  onCheckoutSuccessNotice,
}: PlansPageProps) {
  const [plans, setPlans] = useState<BillingPlan[]>(FALLBACK_PLANS);
  const [billingConfigured, setBillingConfigured] = useState<boolean | null>(null);
  const [environment, setEnvironment] = useState<"test_mode" | "live_mode">("test_mode");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadPlans() {
      try {
        const res = await fetch(`${apiBase}/api/billing/plans`);
        if (!res.ok) return;
        const data = await res.json();
        if (active) {
          if (Array.isArray(data.plans) && data.plans.length) setPlans(data.plans);
          setBillingConfigured(Boolean(data.billing_configured));
          if (data.environment === "live_mode" || data.environment === "test_mode") {
            setEnvironment(data.environment);
          }
        }
      } catch {
        if (active) setBillingConfigured(false);
      }
    }
    loadPlans();
    return () => {
      active = false;
    };
  }, [apiBase]);

  async function handleSubscribe() {
    setError(null);
    setSubmitting(true);
    try {
      const returnUrl = `${window.location.origin}/?checkout=success&plan=pro`;
      const res = await fetch(`${apiBase}/api/billing/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: user.email,
          name: user.name,
          plan_id: "pro_monthly",
          return_url: returnUrl,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          typeof body?.detail === "string"
            ? body.detail
            : "Unable to start Dodo Payments checkout right now."
        );
        return;
      }
      if (body.checkout_url) {
        window.location.assign(body.checkout_url);
      } else {
        setError("Checkout link was not returned. Please try again.");
      }
    } catch {
      setError("Unable to reach the billing service right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const isPro = billingStatus.plan === "pro" && billingStatus.subscription_status === "active";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 cursor-pointer transition-colors hover:text-[#A3E635]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to planner</span>
          </button>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#A3E635]">
            Subscriptions · Dodo Payments
          </p>
          <h1
            className="mt-1 text-3xl font-extrabold uppercase tracking-[-0.03em] text-white sm:text-4xl"
            style={{ fontFamily: "var(--font-poster)" }}
          >
            Choose your plan.
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Start free with 3 plans a day or unlock unlimited outdoor coaching for ₹1/month.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#14171D] px-3.5 py-1.5 text-xs font-semibold text-slate-300">
          <CreditCard className="h-3.5 w-3.5 text-[#A3E635]" />
          <span>Dodo Payments</span>
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wider text-slate-300">
            {environment === "live_mode" ? "Live" : "Test Mode"}
          </span>
        </div>
      </div>

      {/* Checkout Success Notice */}
      {onCheckoutSuccessNotice && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-[#A3E635]/40 bg-[#A3E635]/12 px-4 py-3 text-sm font-medium text-[#D9F99D]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#A3E635]" />
          <span>{onCheckoutSuccessNotice}</span>
        </div>
      )}

      {/* Error Notice */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/12 px-4 py-3 text-xs leading-relaxed text-amber-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Plan Cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {plans.map((plan) => {
          const isProCard = plan.id === "pro_monthly";
          const isCurrent =
            (isProCard && isPro) || (!isProCard && !isPro);

          return (
            <section
              key={plan.id}
              className={`relative flex flex-col justify-between rounded-3xl border p-7 ${
                isProCard
                  ? "border-[#A3E635]/55 bg-[#14171D] shadow-[0_0_50px_-24px_rgba(163,230,53,0.4)]"
                  : "border-white/10 bg-[#14171D]"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] ${
                          isProCard
                            ? "bg-[#A3E635] text-[#0E1116]"
                            : "bg-white/10 text-slate-300"
                        }`}
                      >
                        {isProCard && <Zap className="h-3 w-3" />}
                        {isProCard ? "Recommended" : "Starter"}
                      </span>
                      {isCurrent && (
                        <span className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-200">
                          Current plan
                        </span>
                      )}
                    </div>
                    <h2 className="mt-3 text-2xl font-extrabold text-white">
                      {plan.name}
                    </h2>
                  </div>

                  <div className="text-right">
                    <div
                      className={`text-4xl font-extrabold tracking-tight tabular-nums ${
                        isProCard ? "text-[#A3E635]" : "text-white"
                      }`}
                    >
                      ₹{plan.price_inr}
                    </div>
                    <div className="text-xs font-medium text-slate-400">
                      per {plan.interval} · INR
                    </div>
                  </div>
                </div>

                <ul className="mt-6 space-y-3 text-sm text-slate-200">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          isProCard ? "text-[#A3E635]" : "text-slate-400"
                        }`}
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-7 border-t border-white/10 pt-5">
                {isProCard ? (
                  isPro ? (
                    <div className="rounded-xl border border-[#A3E635]/35 bg-[#A3E635]/10 px-4 py-3 text-center text-xs font-bold text-[#A3E635]">
                      Active Pro Subscription
                      {billingStatus.next_billing_date
                        ? ` · Renews ${billingStatus.next_billing_date}`
                        : ""}
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleSubscribe}
                        className="btn-accent flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold cursor-pointer disabled:cursor-not-allowed disabled:opacity-65"
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Opening Dodo Checkout…</span>
                          </>
                        ) : (
                          <>
                            <span>Subscribe for ₹1/mo</span>
                            <ExternalLink className="h-4 w-4" />
                          </>
                        )}
                      </button>
                      <p className="mt-2.5 text-center text-[11px] text-slate-400">
                        Billed ₹1/month in INR via Dodo Payments · Cancel anytime
                      </p>
                    </>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={onBack}
                    className="btn-dark flex h-12 w-full items-center justify-center rounded-xl text-sm font-semibold cursor-pointer"
                  >
                    {isPro ? "Included in Pro" : "Continue on Free Trial"}
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Dodo Payments Integration Status Footer */}
      <section className="card rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#A3E635]" />
            <div>
              <h3 className="text-sm font-bold text-white">
                Secure recurring billing by Dodo Payments
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                Checkout sessions run via <span className="text-slate-200">POST /checkouts</span>{" "}
                with automatic webhook sync (<span className="text-slate-200">subscription.active</span>,{" "}
                <span className="text-slate-200">renewed</span>,{" "}
                <span className="text-slate-200">cancelled</span>).
              </p>
            </div>
          </div>

          <span
            className={`rounded-full border px-3 py-1 text-[11px] font-bold ${
              billingConfigured
                ? "border-[#A3E635]/40 bg-[#A3E635]/12 text-[#A3E635]"
                : "border-amber-500/35 bg-amber-500/12 text-amber-300"
            }`}
          >
            {billingConfigured === null
              ? "Checking billing…"
              : billingConfigured
              ? "Checkout ready"
              : "Setup keys in backend .env"}
          </span>
        </div>

        {billingConfigured === false && (
          <div className="mt-4 rounded-2xl border border-white/10 bg-black/35 p-4 text-xs text-slate-300">
            <div className="font-semibold text-white">Dodo Payments setup (one-time)</div>
            <p className="mt-1 text-slate-400">
              Create a recurring <strong className="text-slate-200">₹1 INR / month</strong> product
              in your Dodo Payments dashboard, add these values to{" "}
              <code className="text-[#A3E635]">run_coach/.env</code> (see{" "}
              <code className="text-slate-200">backend/.env.example</code>), and restart the
              backend:
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2 font-mono text-[11px] text-slate-200">
              <span className="rounded-md bg-white/[0.06] px-2 py-1">DODO_PAYMENTS_API_KEY</span>
              <span className="rounded-md bg-white/[0.06] px-2 py-1">DODO_PRO_PRODUCT_ID</span>
              <span className="rounded-md bg-white/[0.06] px-2 py-1">DODO_PAYMENTS_ENV=test_mode</span>
              <span className="rounded-md bg-white/[0.06] px-2 py-1">DODO_WEBHOOK_SECRET</span>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
