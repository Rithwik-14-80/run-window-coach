import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Activity,
  ArrowRight,
  Check,
  CloudSun,
  Eye,
  EyeOff,
  Gauge,
  Loader2,
  Play,
  ShieldCheck,
  Timer,
  X,
  Zap,
} from "lucide-react";

export interface AuthUser {
  name: string;
  email: string;
  provider: "google" | "email";
}

export interface AuthLandingProps {
  onAuthenticated: (user: AuthUser) => void;
  /** Optional external Firebase Auth handlers (fall back to clean local session when omitted). */
  onGoogleSignIn?: () => Promise<AuthUser>;
  onEmailSignIn?: (email: string, password: string) => Promise<AuthUser>;
  onEmailSignUp?: (name: string, email: string, password: string) => Promise<AuthUser>;
  onForgotPassword?: (email: string) => Promise<void>;
  /** Initial intro overlay toggle. Defaults to false for fast repeat visits. */
  autoPlayIntro?: boolean;
}

const AUTH_ERROR_MAP: Record<string, string> = {
  "auth/invalid-email": "Please enter a valid email address.",
  "auth/user-disabled": "This account has been disabled.",
  "auth/user-not-found": "No account found with that email.",
  "auth/wrong-password": "Incorrect password. Please try again.",
  "auth/invalid-credential": "Invalid email or password.",
  "auth/email-already-in-use": "An account already exists with that email.",
  "auth/weak-password": "Password must be at least 6 characters.",
  "auth/popup-closed-by-user": "Google sign-in popup was closed before finishing.",
  "auth/network-request-failed": "Network error. Check your connection and retry.",
  "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
  "auth/operation-not-allowed": "Email/Password sign-in is not enabled in Firebase Authentication yet.",
  "auth/not-configured": "Firebase is not configured yet. Add your VITE_FIREBASE_* values in frontend/.env and restart.",
};

function mapAuthError(err: unknown): string {
  if (err && typeof err === "object" && "code" in err) {
    const code = String((err as { code: unknown }).code);
    if (AUTH_ERROR_MAP[code]) return AUTH_ERROR_MAP[code];
  }
  if (err instanceof Error && err.message) return err.message;
  return "Unable to sign in right now. Please try again.";
}

export function AuthLanding({
  onAuthenticated,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onForgotPassword,
  autoPlayIntro = false,
}: AuthLandingProps) {
  const reduceMotion = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resetSent, setResetSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [activeSlide, setActiveSlide] = useState(0);
  const [parallax, setParallax] = useState({ rx: 0, ry: 0, tx: 0, ty: 0 });
  const [showIntro, setShowIntro] = useState(autoPlayIntro);

  const slides = [
    { eyebrow: "AGENTIC WEATHER & PACING", sub: "Live Open-Meteo telemetry, comfort scoring, and adaptive 400m splits." },
    { eyebrow: "05:00–20:00 HOUR SCAN", sub: "Pinpoint the coolest, driest morning or evening slot before you lace up." },
    { eyebrow: "ADAPTIVE TRACK SPLITS", sub: "Real-time thermal, humidity, and wind buffers keep your pacing even." },
  ];

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (reduceMotion || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setParallax({
      rx: -py * 8,
      ry: px * 10,
      tx: px * 14,
      ty: py * 10,
    });
  }

  function handleMouseLeave() {
    setParallax({ rx: 0, ry: 0, tx: 0, ty: 0 });
  }

  async function handleGoogle() {
    setError(null);
    setResetSent(null);
    setGoogleLoading(true);
    try {
      if (onGoogleSignIn) {
        const user = await onGoogleSignIn();
        onAuthenticated(user);
      } else {
        await new Promise((r) => setTimeout(r, 420));
        onAuthenticated({
          name: "Runner",
          email: "runner@runwindow.app",
          provider: "google",
        });
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResetSent(null);

    const trimmedEmail = email.trim();
    const trimmedName = name.trim();

    if (mode === "signup" && !trimmedName) {
      setError("Please enter your name to create an account.");
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError(AUTH_ERROR_MAP["auth/invalid-email"]);
      return;
    }
    if (password.length < 6) {
      setError(AUTH_ERROR_MAP["auth/weak-password"]);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "signin") {
        const user = onEmailSignIn
          ? await onEmailSignIn(trimmedEmail, password)
          : {
              name: trimmedEmail.split("@")[0] || "Runner",
              email: trimmedEmail,
              provider: "email" as const,
            };
        onAuthenticated(user);
      } else {
        const user = onEmailSignUp
          ? await onEmailSignUp(trimmedName, trimmedEmail, password)
          : {
              name: trimmedName,
              email: trimmedEmail,
              provider: "email" as const,
            };
        onAuthenticated(user);
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgot() {
    setError(null);
    setResetSent(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Enter your email address first to receive a reset link.");
      return;
    }
    try {
      if (onForgotPassword) {
        await onForgotPassword(trimmedEmail);
      }
      setResetSent(`Password reset link sent to ${trimmedEmail}.`);
    } catch (err) {
      setError(mapAuthError(err));
    }
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-[#0B0E12] text-white">
      {/* Optional /runner-rain.mp4 + Canvas Rain-Runner Intro Overlay */}
      <AnimatePresence>
        {showIntro && (
          <RainRunnerIntro onClose={() => setShowIntro(false)} />
        )}
      </AnimatePresence>

      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#1F2329]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <a href="#top" className="flex items-center gap-2.5 group">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#A3E635] text-[#0E1116] shadow-sm transition-transform group-hover:scale-105">
              <Zap className="h-4 w-4 fill-current" />
            </span>
            <span
              className="text-lg font-extrabold uppercase tracking-[-0.03em] text-white"
              style={{ fontFamily: "var(--font-poster)" }}
            >
              RUNWINDOW
            </span>
          </a>

          <nav className="hidden items-center gap-7 text-xs font-semibold uppercase tracking-[0.08em] text-slate-300 md:flex">
            <a href="#technology" className="transition-colors hover:text-[#A3E635]">
              Technology
            </a>
            <a href="#plans" className="transition-colors hover:text-[#A3E635]">
              Plans
            </a>
            <a href="#top" className="transition-colors hover:text-[#A3E635]">
              Forecast
            </a>
          </nav>

          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#14171D] px-3 py-1.5 text-[11px] font-semibold text-slate-200">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#A3E635] opacity-70" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#A3E635]" />
            </span>
            <span>Live Engine</span>
          </div>
        </div>
      </header>

      {/* Hero Stage Canvas */}
      <section
        id="top"
        ref={stageRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="hero-canvas-surface relative overflow-x-clip overflow-y-clip text-[#0E1116]"
      >
        {/* Diagonal vibrant neon-lime sweep */}
        <div
          aria-hidden="true"
          className="hero-lime-sweep pointer-events-none absolute inset-0 z-0"
        />

        <div className="relative z-10 mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 sm:pt-12 lg:min-h-[calc(100vh-4rem)] lg:px-8 lg:pb-20 lg:pt-14 flex flex-col justify-between">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-6">
            {/* LEFT / CENTER: Hero Copy + Floating Shoe Focal Point */}
            <div className="relative lg:col-span-7">
              {/* Eyebrow Pill */}
              <motion.div
                initial={reduceMotion ? undefined : { opacity: 0, y: 12 }}
                animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: "easeOut" }}
                className="inline-flex items-center gap-2 rounded-full border border-[#0E1116]/12 bg-white/80 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#0E1116] shadow-sm backdrop-blur-sm"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#76B80C]" />
                {slides[activeSlide].eyebrow}
              </motion.div>

              {/* Punchy stacked headline */}
              <motion.h1
                initial={reduceMotion ? undefined : { opacity: 0, y: 18 }}
                animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
                className="mt-4 text-6xl font-extrabold uppercase leading-[0.88] tracking-[-0.045em] text-[#0E1116] sm:text-7xl xl:text-[90px]"
                style={{ fontFamily: "var(--font-poster)" }}
              >
                <span className="block">RUN</span>
                <span className="block">
                  SMARTER
                  <span className="text-[#76B80C]">.</span>
                </span>
              </motion.h1>

              <motion.p
                key={activeSlide}
                initial={reduceMotion ? undefined : { opacity: 0, y: 8 }}
                animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                transition={{ duration: 0.32 }}
                className="mt-4 max-w-md text-sm font-medium leading-relaxed text-[#374151] sm:text-[15px]"
              >
                {slides[activeSlide].sub}
              </motion.p>

              {/* Minimal rounded accent feature pills */}
              <motion.div
                initial={reduceMotion ? undefined : { opacity: 0, y: 10 }}
                animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.14 }}
                className="mt-4 flex flex-wrap gap-2"
              >
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0E1116] px-3 py-1 text-[11px] font-semibold text-white">
                  <Activity className="h-3 w-3 text-[#A3E635]" />
                  05:00–20:00 Scan
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0E1116]/15 bg-white/85 px-3 py-1 text-[11px] font-semibold text-[#0E1116]">
                  <Gauge className="h-3 w-3 text-[#76B80C]" />
                  ADK Live Trace
                </span>
              </motion.div>

              {/* Enlarged Hero Shoe Stage with Kinetic Speed Lines + Animated Orbit Arcs */}
              <div
                className="relative mx-auto mt-4 flex w-full max-w-[660px] items-center justify-center py-6 sm:py-8 lg:-ml-12 lg:-mt-2 lg:w-[116%] lg:max-w-[780px]"
                style={{ perspective: "1200px" }}
              >
                {/* Breathing neon-lime aura behind the shoe midsole */}
                <div
                  aria-hidden="true"
                  className="aura-breath pointer-events-none absolute left-1/2 top-1/2 h-56 w-[74%] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
                  style={{
                    background:
                      "radial-gradient(ellipse at center, rgba(163,230,53,0.48) 0%, rgba(118,184,12,0.16) 52%, transparent 78%)",
                  }}
                />

                {/* Kinetic speed streaks */}
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                  <span
                    className="speed-streak absolute left-[8%] top-[28%] h-[2px] w-24 rounded-full bg-gradient-to-r from-transparent via-[#76B80C]/70 to-transparent"
                    style={{ animationDelay: "0s" }}
                  />
                  <span
                    className="speed-streak absolute left-[18%] top-[56%] h-[2px] w-32 rounded-full bg-gradient-to-r from-transparent via-[#0E1116]/25 to-transparent"
                    style={{ animationDelay: "0.9s" }}
                  />
                  <span
                    className="speed-streak absolute right-[12%] top-[36%] h-[2px] w-28 rounded-full bg-gradient-to-r from-transparent via-[#A3E635]/80 to-transparent"
                    style={{ animationDelay: "1.4s" }}
                  />
                </div>

                {/* Curved dashed SVG arc paths with flowing dash animation & pulsing nodes */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 720 380"
                  fill="none"
                  className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
                >
                  <motion.path
                    d="M 46 286 C 165 62, 505 26, 676 176"
                    stroke="#0E1116"
                    strokeOpacity="0.28"
                    strokeWidth="2.2"
                    strokeDasharray="8 8"
                    strokeLinecap="round"
                    className="orbit-dash"
                    initial={reduceMotion ? undefined : { pathLength: 0, opacity: 0 }}
                    animate={reduceMotion ? undefined : { pathLength: 1, opacity: 1 }}
                    transition={{ duration: 1.0, ease: "easeOut" }}
                  />
                  <motion.path
                    d="M 88 326 C 245 362, 515 332, 650 222"
                    stroke="#76B80C"
                    strokeOpacity="0.7"
                    strokeWidth="2.4"
                    strokeDasharray="6 8"
                    strokeLinecap="round"
                    className="orbit-dash"
                    style={{ animationDirection: "reverse", animationDuration: "3.2s" }}
                    initial={reduceMotion ? undefined : { pathLength: 0, opacity: 0 }}
                    animate={reduceMotion ? undefined : { pathLength: 1, opacity: 1 }}
                    transition={{ duration: 1.15, delay: 0.15, ease: "easeOut" }}
                  />

                  {/* Animated glowing orbit nodes */}
                  <motion.circle
                    cx="108"
                    cy="204"
                    r="6"
                    fill="#A3E635"
                    stroke="#0E1116"
                    strokeWidth="2.2"
                    animate={reduceMotion ? undefined : { r: [5, 7.5, 5], opacity: [0.85, 1, 0.85] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                  />
                  <motion.circle
                    cx="350"
                    cy="88"
                    r="5.5"
                    fill="#0E1116"
                    animate={reduceMotion ? undefined : { r: [4.5, 6.5, 4.5] }}
                    transition={{ duration: 2.6, delay: 0.4, repeat: Infinity, ease: "easeInOut" }}
                  />
                  <motion.circle
                    cx="596"
                    cy="128"
                    r="6.5"
                    fill="#A3E635"
                    stroke="#0E1116"
                    strokeWidth="2.2"
                    animate={reduceMotion ? undefined : { r: [5.5, 8.5, 5.5] }}
                    transition={{ duration: 2.4, delay: 0.7, repeat: Infinity, ease: "easeInOut" }}
                  />
                  <motion.circle
                    cx="504"
                    cy="308"
                    r="4.5"
                    fill="#0E1116"
                    fillOpacity="0.75"
                    animate={reduceMotion ? undefined : { r: [3.5, 5.5, 3.5] }}
                    transition={{ duration: 2.8, delay: 1.0, repeat: Infinity, ease: "easeInOut" }}
                  />
                </svg>

                {/* Synced breathing + parallax radial ground shadow ellipse */}
                <div
                  aria-hidden="true"
                  className="shoe-shadow-pulse pointer-events-none absolute bottom-3 left-1/2 h-11 w-[78%] rounded-full blur-xl transition-transform duration-150"
                  style={{
                    marginLeft: reduceMotion ? 0 : `${parallax.tx * 0.65}px`,
                    background:
                      "radial-gradient(ellipse at center, rgba(14,17,22,0.42) 0%, rgba(14,17,22,0.16) 46%, transparent 76%)",
                  }}
                />

                {/* Swoop-in entrance + 3D parallax + hover lift + float shoe */}
                <motion.div
                  initial={
                    reduceMotion
                      ? undefined
                      : { opacity: 0, x: -70, y: 28, scale: 0.88, rotate: -10 }
                  }
                  animate={
                    reduceMotion
                      ? undefined
                      : { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 }
                  }
                  transition={{ type: "spring", stiffness: 120, damping: 16, delay: 0.12 }}
                  whileHover={reduceMotion ? undefined : { scale: 1.05, rotate: -2 }}
                  className="relative z-10 w-[100%] max-w-[680px] will-change-transform"
                >
                  <div
                    className="shoe-float w-full"
                    style={{
                      transform: reduceMotion
                        ? undefined
                        : `translate3d(${parallax.tx * 1.25}px, ${parallax.ty * 1.1}px, 24px) rotateX(${parallax.rx * 1.25}deg) rotateY(${parallax.ry * 1.25}deg)`,
                      transition:
                        parallax.rx === 0 && parallax.ry === 0
                          ? "transform 460ms cubic-bezier(0.22, 1, 0.36, 1)"
                          : "transform 85ms linear",
                    }}
                  >
                    <img
                      src="/shoe-hero.png"
                      alt="RunWindow performance running sneaker"
                      className="block h-auto w-full select-none object-contain transition-[filter] duration-300 hover:brightness-105"
                      draggable={false}
                      style={{
                        filter:
                          "drop-shadow(0 30px 34px rgba(14, 17, 22, 0.34)) drop-shadow(0 8px 18px rgba(163, 230, 53, 0.22))",
                      }}
                    />
                  </div>
                </motion.div>
              </div>
            </div>

            {/* RIGHT: Floating Obsidian-Dark Glass Auth Card over Neon-Lime Sweep */}
            <div className="relative z-20 mx-auto w-full max-w-[430px] lg:col-span-5 lg:ml-auto lg:mr-0">
              <motion.div
                initial={reduceMotion ? undefined : { opacity: 0, y: 20 }}
                animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: "easeOut" }}
                className="rounded-3xl border border-white/10 bg-[#14171D]/92 p-6 text-white shadow-2xl backdrop-blur-xl sm:p-7"
              >
                {/* Sliding segmented Sign In / Create Account toggle */}
                <div className="relative grid grid-cols-2 rounded-2xl border border-white/10 bg-black/40 p-1">
                  {(
                    [
                      { id: "signin", label: "Sign In" },
                      { id: "signup", label: "Create Account" },
                    ] as const
                  ).map((tab) => {
                    const active = mode === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setMode(tab.id);
                          setError(null);
                          setResetSent(null);
                        }}
                        className={`relative z-10 rounded-xl py-2.5 text-xs font-bold tracking-wide cursor-pointer transition-colors ${
                          active ? "text-[#0E1116]" : "text-slate-300 hover:text-white"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="authModePill"
                            transition={{ type: "spring", stiffness: 420, damping: 32 }}
                            className="absolute inset-0 -z-10 rounded-xl bg-[#A3E635]"
                          />
                        )}
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Continue with Google */}
                <button
                  type="button"
                  disabled={googleLoading || submitting}
                  onClick={handleGoogle}
                  className="mt-5 flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-white/15 bg-white/[0.06] text-sm font-semibold text-white cursor-pointer transition-colors hover:bg-white/[0.12] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {googleLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#A3E635]" />
                  ) : (
                    <GoogleMark />
                  )}
                  <span>Continue with Google</span>
                </button>

                {/* Divider */}
                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-white/10" />
                  <span className="text-[11px] font-medium text-slate-400">
                    or continue with email
                  </span>
                  <div className="h-px flex-1 bg-white/10" />
                </div>

                {/* Auth Form */}
                <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
                  <AnimatePresence initial={false}>
                    {mode === "signup" && (
                      <motion.div
                        key="name-field"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <label
                          htmlFor="auth-name"
                          className="mb-1.5 block text-xs font-medium text-slate-300"
                        >
                          Full name
                        </label>
                        <input
                          id="auth-name"
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Alex Runner"
                          autoComplete="name"
                          className="h-11 w-full rounded-xl border border-white/12 bg-white/[0.06] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/25"
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div>
                    <label
                      htmlFor="auth-email"
                      className="mb-1.5 block text-xs font-medium text-slate-300"
                    >
                      Email
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      className="h-11 w-full rounded-xl border border-white/12 bg-white/[0.06] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/25"
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label
                        htmlFor="auth-password"
                        className="text-xs font-medium text-slate-300"
                      >
                        Password
                      </label>
                      {mode === "signin" && (
                        <button
                          type="button"
                          onClick={handleForgot}
                          className="text-[11px] font-semibold text-[#A3E635] cursor-pointer hover:underline"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        id="auth-password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        autoComplete={mode === "signin" ? "current-password" : "new-password"}
                        className="h-11 w-full rounded-xl border border-white/12 bg-white/[0.06] pl-3.5 pr-11 text-sm text-white placeholder:text-slate-500 focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/25"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 cursor-pointer hover:text-white"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl border border-rose-500/35 bg-rose-500/12 px-3.5 py-2.5 text-xs font-medium text-rose-200"
                    >
                      {error}
                    </div>
                  )}

                  {resetSent && (
                    <div className="rounded-xl border border-[#A3E635]/35 bg-[#A3E635]/12 px-3.5 py-2.5 text-xs font-medium text-[#D9F99D]">
                      {resetSent}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || googleLoading}
                    className="mt-1 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#A3E635] text-sm font-extrabold text-[#0E1116] shadow-lg shadow-[#A3E635]/20 cursor-pointer transition-all hover:bg-[#b5f04a] disabled:cursor-not-allowed disabled:opacity-65"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <span>
                          {mode === "signin" ? "Sign In & Launch Coach" : "Create Free Account"}
                        </span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>

                <p className="mt-4 text-center text-[11px] font-medium text-slate-400">
                  Free tier: 3 plans/day · Pro ₹1/mo via Dodo Payments
                </p>
              </motion.div>
            </div>
          </div>

          {/* Bottom Accent Strip */}
          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#0E1116]/10 pt-5">
            {/* Subtle bottom-left Replay Intro trigger */}
            <button
              type="button"
              onClick={() => setShowIntro(true)}
              className="inline-flex items-center gap-2 rounded-full border border-[#0E1116]/15 bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-[#0E1116] cursor-pointer transition-colors hover:bg-white"
            >
              <Play className="h-3 w-3 fill-current" />
              <span>Replay Intro</span>
            </button>

            {/* Slide / step indicator dots */}
            <div className="flex items-center gap-2" role="tablist" aria-label="Feature highlights">
              {slides.map((_, idx) => {
                const active = idx === activeSlide;
                return (
                  <button
                    key={idx}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Highlight ${idx + 1}`}
                    onClick={() => setActiveSlide(idx)}
                    className={`h-2 rounded-full cursor-pointer transition-all ${
                      active
                        ? "w-7 bg-[#0E1116]"
                        : "w-2 bg-[#0E1116]/25 hover:bg-[#0E1116]/45"
                    }`}
                  />
                );
              })}
            </div>

            {/* Subtle corner badge */}
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0E1116]/75">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Open-Meteo Live Telemetry</span>
            </div>
          </div>
        </div>
      </section>

      {/* BELOW THE FOLD: Dark 3-Card Feature Bento */}
      <section id="technology" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#9AE61B]">
              Core Architecture
            </p>
            <h2
              className="mt-2 text-3xl font-extrabold uppercase tracking-[-0.03em] text-white sm:text-4xl"
              style={{ fontFamily: "var(--font-poster)" }}
            >
              Built for outdoor speed.
            </h2>
          </div>
          <p className="max-w-md text-sm text-slate-400">
            Every run window blends hourly atmospheric forecasting with transparent comfort
            deductions and practical track-split pacing.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {[
            {
              icon: CloudSun,
              title: "Weather Perception",
              tag: "01",
              desc: "Reads local temperature, apparent feels-like heat, humidity, precipitation probability, and 10m wind across 05:00–20:00.",
            },
            {
              icon: Gauge,
              title: "Score Engine",
              tag: "02",
              desc: "Evaluates morning vs. evening windows out of 100 with transparent penalties so you instantly see the safest slot and backup hour.",
            },
            {
              icon: Timer,
              title: "Split Adaptation",
              tag: "03",
              desc: "Applies thermal, humidity, and wind buffers to calculate even 400m track checkpoints from 800m reps up to 5K time trials.",
            },
          ].map(({ icon: Icon, title, tag, desc }) => (
            <article
              key={title}
              className="group rounded-3xl border border-white/10 bg-[#14171D] p-6 transition-colors hover:border-[#9AE61B]/45"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#9AE61B]/12 text-[#9AE61B]">
                  <Icon className="h-5 w-5" />
                </div>
                <span className="text-xs font-bold tracking-widest text-slate-500">
                  {tag}
                </span>
              </div>
              <h3 className="mt-5 text-lg font-bold text-white">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{desc}</p>
            </article>
          ))}
        </div>
      </section>

      {/* BELOW THE FOLD: Free vs Pro Preview Strip */}
      <section id="plans" className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Free */}
          <div className="rounded-3xl border border-white/10 bg-[#14171D] p-7">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                  Starter
                </span>
                <h3 className="mt-1 text-2xl font-extrabold text-white">Free</h3>
              </div>
              <span className="text-2xl font-extrabold text-white tabular-nums">
                ₹0<span className="text-xs font-medium text-slate-400">/mo</span>
              </span>
            </div>
            <ul className="mt-5 space-y-2.5 text-sm text-slate-300">
              {[
                "3 AI run plans per day",
                "05:00–20:00 Open-Meteo hourly scan",
                "Winning hour + backup slot scoring",
                "400m weather-adjusted split table",
              ].map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 shrink-0 text-[#9AE61B]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Pro */}
          <div className="rounded-3xl border border-[#9AE61B]/45 bg-[#14171D] p-7 shadow-[0_0_40px_-20px_rgba(154,230,27,0.35)]">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <span className="inline-flex rounded-full bg-[#9AE61B] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#0E1116]">
                  Pro Preview
                </span>
                <h3 className="mt-2 text-2xl font-extrabold text-white">Pro</h3>
              </div>
              <span className="text-2xl font-extrabold text-[#9AE61B] tabular-nums">
                ₹1<span className="text-xs font-medium text-slate-400">/mo</span>
              </span>
            </div>
            <ul className="mt-5 space-y-2.5 text-sm text-slate-200">
              {[
                "Unlimited daily plans & multi-city compare",
                "7-day training block weather scheduling",
                "Saved personal race goals & pacing history",
                "Custom rain-risk & heat-stress alerts",
              ].map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 shrink-0 text-[#9AE61B]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-500">
          <span>Weather data by Open-Meteo.com (CC BY 4.0)</span>
          <span>Pace adjustments are rough estimates, not medical advice.</span>
        </footer>
      </section>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
      />
      <path
        fill="#34A853"
        d="M3.6 7.4l3.2 2.4C7.7 7.6 9.7 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 8.2 2.5 5 4.6 3.6 7.4z"
      />
      <path
        fill="#FBBC05"
        d="M12 21.5c2.5 0 4.7-.8 6.3-2.3l-2.9-2.4c-.8.6-1.9 1.1-3.4 1.1-2.6 0-4.9-1.8-5.7-4.2l-3.2 2.5c1.5 3.1 4.8 5.3 8.9 5.3z"
      />
      <path
        fill="#4285F4"
        d="M21.1 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.2-1 2.2-2 2.9l2.9 2.4c1.7-1.6 2.8-4 2.8-7.6z"
      />
    </svg>
  );
}

/** Optional /runner-rain.mp4 overlay with automatic procedural Canvas rain fallback. */
function RainRunnerIntro({ onClose }: { onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const timer = window.setTimeout(onClose, reduceMotion ? 1600 : 4600);
    return () => window.clearTimeout(timer);
  }, [onClose, reduceMotion]);

  useEffect(() => {
    if (!videoFailed || !canvasRef.current || reduceMotion) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const drops = Array.from({ length: 120 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      len: 14 + Math.random() * 24,
      speed: 9 + Math.random() * 11,
      alpha: 0.14 + Math.random() * 0.28,
    }));

    const loop = () => {
      ctx.fillStyle = "rgba(11, 14, 18, 0.34)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = "#A3E635";
      ctx.lineWidth = 1.2;
      for (const d of drops) {
        ctx.globalAlpha = d.alpha;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - 4, d.y + d.len);
        ctx.stroke();
        d.x -= 2;
        d.y += d.speed;
        if (d.y > canvas.height + d.len) {
          d.y = -d.len;
          d.x = Math.random() * (canvas.width + 120);
        }
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [videoFailed]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0E12]"
    >
      {!videoFailed ? (
        <video
          src="/runner-rain.mp4"
          autoPlay
          muted
          playsInline
          onEnded={onClose}
          onError={() => setVideoFailed(true)}
          className="h-full w-full object-cover opacity-70"
        />
      ) : (
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      )}

      <div className="relative z-10 text-center px-6">
        <div
          className="text-4xl font-extrabold uppercase tracking-[-0.04em] text-white sm:text-6xl"
          style={{ fontFamily: "var(--font-poster)" }}
        >
          RUN<span className="text-[#A3E635]">WINDOW</span>
        </div>
        <p className="mt-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-300">
          Scanning weather &amp; track pace
        </p>
      </div>

      <button
        type="button"
        onClick={onClose}
        aria-label="Skip intro"
        className="absolute right-5 top-5 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/50 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer backdrop-blur-md hover:bg-black/75"
      >
        <span>Skip</span>
        <X className="h-3.5 w-3.5" />
      </button>
    </motion.div>
  );
}
