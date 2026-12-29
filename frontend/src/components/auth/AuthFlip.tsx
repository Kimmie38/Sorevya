"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import { ApiError, consumeMagicLink, DEMO_MODE, login, register } from "@/lib/auth/api";
import { afterLogin } from "@/lib/auth/session";
import { ageFrom, isPasswordValid, isValidEmail, latestAllowedDob, MIN_AGE } from "@/lib/auth/validation";
import { countries } from "@/lib/countries";
import { site } from "@/lib/site";
import { AlertTriangle, ArrowLeft, ArrowRight, Globe, Mail, User } from "../icons";
import { useToast } from "../ui/Toast";
import { Checkbox } from "./fields";
import { LineField, LinePasswordField } from "./LineField";

type Mode = "login" | "register";
type Phase = "idle" | "leaving" | "entering";

/* ------------------------------------------------------------------
   Shapes of the sweeping colour panel (CSS clip-path polygons).
   Desktop: diagonal split left/right. Mobile: angled band across the top.
   ------------------------------------------------------------------ */
const SHAPES = {
  desktop: {
    login: "polygon(50% 0%, 100% 0%, 100% 100%, 72% 100%)",
    cover: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)",
    register: "polygon(0% 0%, 54% 0%, 30% 100%, 0% 100%)",
  },
  mobile: {
    login: "polygon(0% 0%, 100% 0%, 100% 118px, 0% 168px)",
    cover: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)",
    register: "polygon(0% 0%, 100% 0%, 100% 168px, 0% 118px)",
  },
} as const;

const SWEEP_MS = 650;

const PhaseCtx = createContext<{ phase: Phase; dir: 1 | -1 }>({ phase: "idle", dir: 1 });

/** One animated line of content: blurs/slides out when leaving, staggers in when entering. */
function Item({ i, children, className = "" }: { i: number; children: ReactNode; className?: string }) {
  const { phase, dir } = useContext(PhaseCtx);
  const style: CSSProperties =
    phase === "leaving"
      ? { opacity: 0, transform: `translateX(${-dir * 44}px)`, filter: "blur(8px)", transitionDelay: `${i * 35}ms` }
      : phase === "entering"
        ? ({ animationDelay: `${SWEEP_MS * 0.45 + i * 70}ms`, "--fx": `${dir * 44}px` } as CSSProperties)
        : {};
  return (
    <div
      style={style}
      className={`transition-[opacity,transform,filter] duration-300 ease-in ${
        phase === "entering" ? "animate-[flip-in_0.6s_cubic-bezier(0.2,0.8,0.2,1)_both]" : ""
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function AuthFlip({ initial }: { initial: Mode }) {
  const [mode, setMode] = useState<Mode>(initial);
  const [phase, setPhase] = useState<Phase>("entering");
  const [covering, setCovering] = useState(false);
  const [desktop, setDesktop] = useState(true);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const set = () => setDesktop(mq.matches);
    set();
    mq.addEventListener("change", set);
    const t = setTimeout(() => setPhase("idle"), 1400);
    return () => {
      mq.removeEventListener("change", set);
      clearTimeout(t);
      timers.current.forEach(clearTimeout);
    };
  }, []);

  const switchTo = useCallback(
    (next: Mode) => {
      if (next === mode || phase === "leaving") return;
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      const swap = () => {
        setMode(next);
        // Keep the address bar in step without reloading the page
        window.history.replaceState(null, "", `/${next}${window.location.search}`);
        document.title = `${next === "login" ? "Log in" : "Join free"} · ${site.name}`;
      };
      if (reduced) return swap();

      setPhase("leaving");
      setCovering(true);
      timers.current.push(
        setTimeout(() => {
          swap();
          setCovering(false);
          setPhase("entering");
        }, SWEEP_MS),
        setTimeout(() => setPhase("idle"), SWEEP_MS * 2.6),
      );
    },
    [mode, phase],
  );

  const shapes = desktop ? SHAPES.desktop : SHAPES.mobile;
  const clip = covering ? shapes.cover : shapes[mode];
  const dir: 1 | -1 = mode === "login" ? 1 : -1;
  const isLogin = mode === "login";

  return (
    <PhaseCtx.Provider value={{ phase, dir }}>
      <div className="relative mx-auto w-full max-w-[900px]">
        {/* Pulsing neon halo */}
        <div aria-hidden="true" className="absolute -inset-3 animate-glow rounded-[2.4rem] bg-gradient-to-br from-gold-400/35 via-royal-400/30 to-royal-600/30 blur-2xl" />

        <div
          className="relative overflow-hidden rounded-[2rem] border border-gold-300/60 bg-plum-950 shadow-[0_0_0_1px_rgba(252,204,12,0.25),0_0_28px_rgba(252,180,12,0.35),0_0_90px_-10px_rgba(156,12,180,0.7),inset_0_0_40px_rgba(252,180,12,0.06)] md:h-[620px]"
        >
          {/* The sweeping colour panel */}
          <div
            aria-hidden="true"
            className="absolute inset-0 transition-[clip-path] duration-[650ms] ease-[cubic-bezier(0.7,0,0.25,1)] motion-reduce:transition-none"
            style={{ clipPath: clip, WebkitClipPath: clip }}
          >
            <div className="absolute inset-0 bg-[radial-gradient(110%_80%_at_100%_0%,rgba(252,204,12,0.55),transparent_55%),radial-gradient(90%_70%_at_0%_100%,rgba(252,156,12,0.35),transparent_60%),linear-gradient(140deg,#c026d3_0%,#7a0c96_45%,#2a0838_100%)]" />
            <div className="absolute inset-0 animate-shimmer bg-[linear-gradient(115deg,transparent_35%,rgba(255,255,255,0.12)_50%,transparent_65%)] bg-[length:200%_100%]" />
            <Image src="/brand/sorevya-mark.png" alt="" width={360} height={290} className="absolute -bottom-10 -right-10 w-64 opacity-[0.12] md:w-80" />
          </div>

          <div className="relative grid md:h-full md:grid-cols-2">
            {/* Welcome side */}
            <div
              className={`order-1 flex h-[150px] flex-col justify-center px-7 md:h-full md:px-12 ${
                isLogin ? "md:order-2 md:items-end md:text-right" : "md:order-1"
              }`}
            >
              <Item i={0}>
                <h2 className="font-display text-[2rem] font-bold uppercase leading-[1.05] tracking-wide text-cream-50 drop-shadow-[0_4px_20px_rgba(0,0,0,0.35)] md:text-[2.75rem]">
                  {isLogin ? (
                    <>
                      Welcome
                      <br className="hidden md:block" /> back!
                    </>
                  ) : (
                    "Welcome!"
                  )}
                </h2>
              </Item>
              <Item i={1}>
                <p className={`mt-2 max-w-[13rem] text-sm text-cream-100/85 md:mt-4 md:text-[15px] ${isLogin ? "md:ml-auto" : ""}`}>
                  {isLogin ? "Good to see you again. Your people are waiting." : "Join the verified community for open-minded adults, wherever you are."}
                </p>
              </Item>
            </div>

            {/* Form side */}
            <div
              className={`order-2 flex flex-col justify-center px-7 pb-9 pt-10 md:px-12 md:py-10 ${
                isLogin ? "md:order-1 md:pr-16" : "md:order-2 md:pl-20 md:pr-12"
              }`}
            >
              {isLogin ? <LoginPane onSwitch={() => switchTo("register")} /> : <RegisterPane onSwitch={() => switchTo("login")} />}
            </div>
          </div>
        </div>
      </div>
    </PhaseCtx.Provider>
  );
}

/* ------------------------------------------------------------------ */

function GlowButton({ children, busy, disabled }: { children: ReactNode; busy?: boolean; disabled?: boolean }) {
  return (
    <button
      type="submit"
      disabled={busy || disabled}
      aria-busy={busy}
      className="bg-gradient-gold btn-shine relative flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-bold text-plum-950 shadow-[0_0_24px_rgba(252,180,12,0.45),0_12px_30px_-10px_rgba(252,156,12,0.8)] transition-all enabled:hover:-translate-y-0.5 enabled:hover:shadow-[0_0_34px_rgba(252,180,12,0.7)] disabled:opacity-60"
    >
      {busy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-plum-950 border-r-transparent" aria-label="Loading" /> : children}
    </button>
  );
}

function Alert({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="flex animate-fade-up items-start gap-2 rounded-xl border border-heart-500/40 bg-heart-500/10 px-3 py-2.5 text-xs leading-relaxed text-cream-100">
      <AlertTriangle size={15} className="mt-px shrink-0 text-heart-400" /> {children}
    </p>
  );
}

function SwitchLine({ question, action, onClick }: { question: string; action: string; onClick: () => void }) {
  return (
    <p className="text-center text-sm text-cream-300">
      {question}{" "}
      <button type="button" onClick={onClick} className="font-bold text-gold-300 underline-offset-4 hover:text-gold-200 hover:underline">
        {action}
      </button>
    </p>
  );
}

function LoginPane({ onSwitch }: { onSwitch: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockedFor, setLockedFor] = useState(0);
  const [timedOut, setTimedOut] = useState(false);

  // Sent here by the admin area after a few minutes without activity
  useEffect(() => setTimedOut(new URLSearchParams(window.location.search).has("timeout")), []);

  // Magic sign-in link from the email: /login?magic=TOKEN
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("magic");
    if (!token || DEMO_MODE) return;
    setBusy(true);
    consumeMagicLink(token)
      .then((s) => router.replace(afterLogin(s)))
      .catch((e) => {
        setError(e instanceof Error ? e.message : "That link didn't work. Request a new one.");
        setBusy(false);
      });
  }, [router]);

  useEffect(() => {
    if (lockedFor <= 0) return;
    const id = setTimeout(() => setLockedFor((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [lockedFor]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setError(null);
    if (!isValidEmail(email) || !password) return;
    setBusy(true);
    try {
      const s = await login({ email, password, remember });
      toast({ tone: "success", title: `Welcome back, ${s.displayName}` });
      router.push(afterLogin(s, new URLSearchParams(window.location.search).get("next")));
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.code === "rate_limited") setLockedFor(err.retryAfter ?? 30);
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <Item i={0}>
        <h1 className="font-display text-3xl font-semibold tracking-wide text-cream-50">Login</h1>
      </Item>
      {timedOut && !error && <Alert>You were signed out because you weren&apos;t active. Log in to carry on.</Alert>}
      {error && (
        <Alert>
          {error}
          {lockedFor > 0 && <strong> ({lockedFor}s)</strong>}
        </Alert>
      )}
      <Item i={1}>
        <LineField
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          icon={Mail}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={submitted && !isValidEmail(email) ? "Enter a valid email address." : null}
        />
      </Item>
      <Item i={2}>
        <LinePasswordField
          label="Password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={submitted && !password ? "Enter your password." : null}
        />
      </Item>
      <Item i={3} className="flex items-center justify-between gap-3">
        <Checkbox checked={remember} onChange={setRemember}>
          <span className="text-xs">Keep me signed in</span>
        </Checkbox>
        <Link href="/forgot-password" className="shrink-0 text-xs font-semibold text-gold-300 hover:text-gold-200">
          Forgot password?
        </Link>
      </Item>
      <Item i={4}>
        <GlowButton busy={busy} disabled={lockedFor > 0}>
          {lockedFor > 0 ? `Try again in ${lockedFor}s` : "Login"}
        </GlowButton>
      </Item>
      <Item i={5}>
        <SwitchLine question="Don't have an account?" action="Sign up" onClick={onSwitch} />
        {DEMO_MODE && <p className="mt-3 text-center text-[11px] text-cream-500">Demo: any email works · password &quot;wrong&quot; shows errors</p>}
      </Item>
    </form>
  );
}

/**
 * Registration stage 1, in two short steps so it fits the card:
 *   1. first name, email, password, confirm password
 *   2. country of residence, date of birth, and the three policies (each required)
 */
function RegisterPane({ onSwitch }: { onSwitch: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [part, setPart] = useState<1 | 2>(1);
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [country, setCountry] = useState("");
  // Best guess from the browser's region; the member picks their real country of residence.
  useEffect(() => {
    try {
      const r = new Intl.Locale(navigator.language).maximize().region;
      if (r && /^[A-Z]{2}$/.test(r) && countries().some((c) => c.code === r)) setCountry((c) => c || r);
    } catch {
      /* leave it for them to choose */
    }
  }, []);
  const [dob, setDob] = useState("");
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [guidelines, setGuidelines] = useState(false);
  const [submitted, setSubmitted] = useState<{ 1: boolean; 2: boolean }>({ 1: false, 2: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const age = dob ? ageFrom(dob) : NaN;
  const errs1 = {
    firstName: !/^[\p{L}][\p{L}' -]{0,39}$/u.test(firstName.trim()) ? "Enter your first name." : null,
    email: !isValidEmail(email) ? "Enter a valid email address." : null,
    password: !isPasswordValid(password) ? "10+ characters with upper, lower, number & symbol." : null,
    confirm: !confirm ? "Type your password again." : confirm !== password ? "Passwords don't match." : null,
  };
  const errs2 = {
    country: !country ? "Choose your country." : null,
    dob: !dob ? "Enter your date of birth." : Number.isNaN(age) || age > 110 ? "Check your date of birth." : age < MIN_AGE ? `Sorevya is for adults ${MIN_AGE}+ only.` : null,
    terms: !terms ? "Required" : null,
    privacy: !privacy ? "Required" : null,
    guidelines: !guidelines ? "Required" : null,
  };
  const show1 = (k: keyof typeof errs1) => (submitted[1] ? errs1[k] : null);
  const show2 = (k: keyof typeof errs2) => (submitted[2] || (k === "dob" && !!dob && age < MIN_AGE) ? errs2[k] : null);

  const toPart2 = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted((x) => ({ ...x, 1: true }));
    if (Object.values(errs1).some(Boolean)) return;
    setError(null);
    setPart(2);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted({ 1: true, 2: true });
    setError(null);
    if (Object.values(errs1).some(Boolean)) return setPart(1);
    if (Object.values(errs2).some(Boolean)) return;
    setBusy(true);
    try {
      await register({
        firstName: firstName.trim(),
        email: email.trim(),
        password,
        confirmPassword: confirm,
        country,
        dob,
        acceptTerms: terms,
        acceptPrivacy: privacy,
        acceptGuidelines: guidelines,
        marketing: false,
      });
      toast({ tone: "success", title: "Account created", body: "Now let's confirm your email." });
      router.push("/verify-email");
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
  };

  const policy = (label: string, href: string, on: boolean, set: (v: boolean) => void, err: string | null) => (
    <Checkbox checked={on} onChange={set} error={!!err}>
      <span className="text-xs leading-relaxed">
        I agree to the{" "}
        <Link href={href} target="_blank" className="font-semibold text-gold-300 hover:underline">
          {label}
        </Link>
      </span>
    </Checkbox>
  );

  if (part === 1)
    return (
      <form onSubmit={toPart2} noValidate className="space-y-[1.05rem]">
        <Item i={0} className="flex items-end justify-between">
          <h1 className="font-display text-3xl font-semibold tracking-wide text-cream-50">Register</h1>
          <span className="pb-1 text-[11px] font-semibold text-cream-500">Step 1 of 2</span>
        </Item>
        {error && <Alert>{error}</Alert>}
        <Item i={1}>
          <LineField label="First name" icon={User} autoComplete="given-name" maxLength={40} value={firstName} onChange={(e) => setFirstName(e.target.value)} error={show1("firstName")} />
        </Item>
        <Item i={2}>
          <LineField label="Email" type="email" icon={Mail} autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} error={show1("email")} />
        </Item>
        <Item i={3}>
          <LinePasswordField label="Password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={show1("password")} showStrength />
        </Item>
        <Item i={4}>
          <LinePasswordField label="Confirm password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={show1("confirm")} />
        </Item>
        <Item i={5}>
          <GlowButton>
            Continue <ArrowRight size={17} />
          </GlowButton>
        </Item>
        <Item i={6}>
          <SwitchLine question="Already have an account?" action="Sign in" onClick={onSwitch} />
        </Item>
      </form>
    );

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-[1.05rem]">
      <Item i={0} className="flex items-end justify-between">
        <h1 className="font-display text-3xl font-semibold tracking-wide text-cream-50">Almost there</h1>
        <span className="pb-1 text-[11px] font-semibold text-cream-500">Step 2 of 2</span>
      </Item>
      {error && <Alert>{error}</Alert>}
      <Item i={1}>
        <LineSelect label="Country of residence" value={country} onChange={setCountry} error={show2("country")} options={[{ value: "", label: "Choose your country" }, ...countries().map((c) => ({ value: c.code, label: c.name }))]} />
      </Item>
      <Item i={2}>
        <LineField
          label="Date of birth"
          type="date"
          autoComplete="bday"
          max={latestAllowedDob()}
          min="1915-01-01"
          value={dob}
          onChange={(e) => setDob(e.target.value)}
          error={show2("dob")}
        />
        <p className="mt-1.5 text-[11px] leading-snug text-cream-500">You&apos;ll also confirm your age with a quick ID and selfie check.</p>
      </Item>
      <Item i={3} className="space-y-2.5">
        {policy("Terms of Service", site.routes.terms, terms, setTerms, show2("terms"))}
        {policy("Privacy Policy", site.routes.privacy, privacy, setPrivacy, show2("privacy"))}
        {policy("Community Guidelines", site.routes.guidelines, guidelines, setGuidelines, show2("guidelines"))}
        {submitted[2] && (errs2.terms || errs2.privacy || errs2.guidelines) && <p className="text-[11px] font-medium text-heart-400">Please accept all three to join.</p>}
      </Item>
      <Item i={4} className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setPart(1)}
          aria-label="Back"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/20 text-cream-100 transition-colors hover:border-gold-300/60"
        >
          <ArrowLeft size={18} />
        </button>
        <div className="flex-1">
          <GlowButton busy={busy}>
            Create account <ArrowRight size={17} />
          </GlowButton>
        </div>
      </Item>
    </form>
  );
}

/** Underlined dropdown that matches LineField. */
function LineSelect({
  label,
  value,
  onChange,
  options,
  error,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  error?: string | null;
}) {
  return (
    <label className="block">
      <span className="block text-[12px] font-semibold text-gold-300">{label}</span>
      <span className="relative mt-1 block">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!error}
          className="w-full appearance-none border-0 border-b border-white/25 bg-transparent pb-2 pr-8 pt-1 text-[15px] font-medium text-cream-50 outline-none transition-colors [color-scheme:dark] hover:border-white/40 focus:border-gold-300"
        >
          {options.map((o) => (
            <option key={o.value} value={o.value} className="bg-plum-900">
              {o.label}
            </option>
          ))}
        </select>
        <Globe size={17} className="pointer-events-none absolute bottom-2.5 right-0 text-cream-300" />
      </span>
      {error && <span className="mt-1.5 block text-[11px] font-medium text-heart-400">{error}</span>}
    </label>
  );
}
