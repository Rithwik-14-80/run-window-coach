import { useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Clock,
  Loader2,
  Mail,
  Shield,
  Trash2,
  AlertTriangle,
  Zap,
  History,
} from "lucide-react";
import type { AuthUser } from "./AuthLanding";
import type { QuotaState, SearchHistoryItem } from "../lib/storage";
import { formatHour12, getScoreTheme } from "../utils";

interface ProfilePageProps {
  user: AuthUser;
  quota: QuotaState;
  resetCountdown: string;
  isPro: boolean;
  history: SearchHistoryItem[];
  onBack: () => void;
  onOpenPlans: () => void;
  onSelectHistory: (item: SearchHistoryItem) => void;
  onDeleteHistoryItem: (id: string) => void;
  onClearHistory: () => void;
  onDeleteAccount: (password?: string) => Promise<void>;
}

function formatSavedTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleString("en-IN", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "R";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function ProfilePage({
  user,
  quota,
  resetCountdown,
  isPro,
  history,
  onBack,
  onOpenPlans,
  onSelectHistory,
  onDeleteHistoryItem,
  onClearHistory,
  onDeleteAccount,
}: ProfilePageProps) {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const usedPct = Math.min(100, Math.round((quota.used / quota.limit) * 100));

  async function handleConfirmDeleteAccount() {
    setDeleteError(null);
    setDeleting(true);
    try {
      await onDeleteAccount(password || undefined);
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code: unknown }).code)
          : "";
      if (code === "auth/requires-recent-login") {
        setDeleteError(
          user.provider === "google"
            ? "Please confirm again to re-verify your Google account."
            : "Enter your current password to confirm account deletion."
        );
      } else if (code === "auth/invalid-credential" || code === "auth/wrong-password") {
        setDeleteError("Incorrect password. Please try again.");
      } else if (err instanceof Error && err.message) {
        setDeleteError(err.message);
      } else {
        setDeleteError("Unable to delete account right now.");
      }
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Back Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 cursor-pointer transition-colors hover:text-[#A3E635]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to planner</span>
          </button>
          <h1
            className="text-3xl font-extrabold uppercase tracking-[-0.03em] text-white sm:text-4xl"
            style={{ fontFamily: "var(--font-poster)" }}
          >
            Your profile.
          </h1>
        </div>
      </div>

      {/* Account + Free Trial Meter */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Account Overview */}
        <section className="card rounded-3xl p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#A3E635] text-xl font-extrabold text-[#0E1116]">
              {getInitials(user.name)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-xl font-bold text-white">{user.name}</h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#A3E635]/40 bg-[#A3E635]/12 px-2.5 py-0.5 text-[11px] font-bold text-[#A3E635]">
                  <Zap className="h-3 w-3" />
                  {isPro ? "Pro · ₹1/mo" : "Free Trial"}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-sm text-slate-400">
                <Mail className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{user.email}</span>
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                <Shield className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Signed in with {user.provider === "google" ? "Google" : "Email & Password"}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Free Tier 3-Plan Quota / Pro Card */}
        <section className="card flex flex-col justify-between rounded-3xl p-6 lg:col-span-5">
          {isPro ? (
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-[0.12em] text-slate-400">
                  Subscription
                </span>
                <span className="text-sm font-bold text-[#A3E635]">Unlimited</span>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                Your Pro plan (₹1/month via Dodo Payments) is active with unlimited daily run
                plans and full history storage.
              </p>
              <button
                type="button"
                onClick={onOpenPlans}
                className="btn-dark mt-3 rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Manage plan
              </button>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-[0.12em] text-slate-400">
                  Daily Free Trial
                </span>
                <span className="text-sm font-bold text-[#A3E635] tabular-nums">
                  {quota.remaining} / {quota.limit} left
                </span>
              </div>

              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    quota.remaining === 0 ? "bg-rose-500" : "bg-[#A3E635]"
                  }`}
                  style={{ width: `${usedPct}%` }}
                />
              </div>

              <p className="mt-2.5 text-xs leading-relaxed text-slate-400">
                {quota.remaining === 0
                  ? "All 3 free run plans used for today. Follow-ups on existing plans still work."
                  : `Used ${quota.used} of ${quota.limit} free plans today. Follow-up questions don’t count against your limit.`}
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/35 px-3 py-1 text-[11px] font-semibold text-slate-200 tabular-nums">
                  <Clock className="h-3 w-3 text-[#A3E635]" />
                  <span>Resets in {resetCountdown}</span>
                </div>
                <button
                  type="button"
                  onClick={onOpenPlans}
                  className="btn-accent rounded-full px-3.5 py-1 text-[11px] font-extrabold cursor-pointer"
                >
                  Upgrade · ₹1/mo
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Search History Section */}
      <section className="card rounded-3xl p-6" aria-label="Search History">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#A3E635]/12 text-[#A3E635]">
              <History className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Search history ({history.length})
              </h2>
              <p className="text-xs text-slate-400">
                Click any saved search to load it back into the planner.
              </p>
            </div>
          </div>

          {history.length > 0 && !confirmClearOpen && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 cursor-pointer transition-colors hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete history</span>
            </button>
          )}

          {confirmClearOpen && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-300">Clear all?</span>
              <button
                type="button"
                onClick={() => {
                  onClearHistory();
                  setConfirmClearOpen(false);
                }}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white cursor-pointer hover:bg-rose-500"
              >
                Yes, delete all
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-300 cursor-pointer hover:bg-white/10"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        {history.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/12 bg-black/25 px-5 py-10 text-center">
            <Clock className="mx-auto h-6 w-6 text-slate-500" />
            <p className="mt-2 text-sm font-medium text-slate-300">No saved searches yet</p>
            <p className="mt-0.5 text-xs text-slate-500">
              Run your first forecast in the planner and it will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.07] overflow-hidden rounded-2xl border border-white/10 bg-black/20">
            {history.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-white/[0.04]"
              >
                <button
                  type="button"
                  onClick={() => onSelectHistory(item)}
                  className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-left cursor-pointer group"
                >
                  <div className="min-w-[140px]">
                    <div className="flex items-center gap-1.5 text-sm font-bold text-white group-hover:text-[#A3E635] transition-colors">
                      <span>{item.city}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100" />
                    </div>
                    <div className="text-[11px] capitalize text-slate-400">
                      {item.day} · {formatSavedTime(item.createdAt)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-md bg-white/[0.06] px-2 py-0.5 font-medium text-slate-200 tabular-nums">
                      {item.distanceMeters}m · {item.goalLabel}
                    </span>
                    {item.winnerTime && (
                      <span className="rounded-md bg-white/[0.06] px-2 py-0.5 font-semibold text-white tabular-nums">
                        Best {formatHour12(item.winnerTime)}
                      </span>
                    )}
                    {item.adjustedGoal && (
                      <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-slate-300 tabular-nums">
                        Adj {item.adjustedGoal}
                      </span>
                    )}
                    {typeof item.winnerScore === "number" && (
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                          getScoreTheme(item.winnerScore).softBg
                        }`}
                      >
                        {item.winnerScore}/100
                      </span>
                    )}
                    {item.plan && (
                      <span className="rounded-full border border-[#A3E635]/30 bg-[#A3E635]/10 px-2 py-0.5 text-[10px] font-bold text-[#A3E635]">
                        Saved result
                      </span>
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteHistoryItem(item.id)}
                  aria-label={`Delete search for ${item.city}`}
                  title="Remove item"
                  className="rounded-lg p-2 text-slate-500 cursor-pointer transition-colors hover:bg-rose-500/15 hover:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Danger Zone: Delete Account */}
      <section className="rounded-3xl border border-rose-500/25 bg-rose-950/15 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <h2 className="text-base font-bold text-white">Delete account</h2>
              <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-300">
                Permanently remove your account along with all saved search history and trial
                usage records. This action cannot be undone.
              </p>
            </div>
          </div>

          {!confirmDeleteOpen && (
            <button
              type="button"
              onClick={() => {
                setConfirmDeleteOpen(true);
                setDeleteError(null);
              }}
              className="rounded-xl border border-rose-500/40 bg-rose-500/12 px-4 py-2 text-xs font-bold text-rose-200 cursor-pointer transition-colors hover:bg-rose-500/25"
            >
              Delete account
            </button>
          )}
        </div>

        {confirmDeleteOpen && (
          <div className="mt-4 rounded-2xl border border-rose-500/30 bg-[#14171D] p-4 space-y-3">
            <p className="text-xs font-semibold text-rose-200">
              Confirm permanent deletion for <span className="text-white">{user.email}</span>
            </p>

            {user.provider === "email" && (
              <div>
                <label
                  htmlFor="delete-confirm-password"
                  className="mb-1 block text-[11px] font-medium text-slate-400"
                >
                  Current password (required if your login needs re-verification)
                </label>
                <input
                  id="delete-confirm-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input-box h-10 w-full max-w-xs rounded-xl px-3 text-sm placeholder:text-slate-500"
                />
              </div>
            )}

            {deleteError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200"
              >
                {deleteError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDeleteAccount}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white cursor-pointer hover:bg-rose-500 disabled:opacity-60"
              >
                {deleting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Deleting…</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Permanently delete</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  setPassword("");
                  setDeleteError(null);
                }}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-300 cursor-pointer hover:bg-white/10"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
