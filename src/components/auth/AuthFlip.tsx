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
import { ApiError, DEMO_MODE, login, register } from "@/lib/auth/api";
import type { ProfileType } from "@/lib/auth/session";
import { ageFrom, isPasswordValid, isValidDisplayName, isValidEmail, latestAllowedDob, MIN_AGE } from "@/lib/auth/validation";
import { site } from "@/lib/site";
import { AlertTriangle, ArrowRight, Check, Mail, User, Users } from "../icons";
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
                  {isLogin ? "Good to see you again. Your people are waiting." : "Join the UK's verified community for open-minded adults."}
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
      const next = new URLSearchParams(window.location.search).get("next");
      router.push(next && next.startsWith("/") ? next : "/app");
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

const types: { id: ProfileType; label: string; icon: typeof User }[] = [
  { id: "single", label: "Single", icon: User },
  { id: "couple", label: "Couple", icon: Users },
  { id: "group", label: "Group", icon: Users },
];

function RegisterPane({ onSwitch }: { onSwitch: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [type, setType] = useState<ProfileType>("single");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [dob, setDob] = useState("");
  const [password, setPassword] = useState("");
  const [agree, setAgree] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("type");
    if (t === "single" || t === "couple" || t === "group") setType(t);
  }, []);

  const age = dob ? ageFrom(dob) : NaN;
  const errs = {
    name: !isValidDisplayName(name) ? "2–30 letters, numbers or & . ' -" : null,
    email: !isValidEmail(email) ? "Enter a valid email address." : null,
    dob: !dob ? "Enter your date of birth." : Number.isNaN(age) || age > 110 ? "Check your date of birth." : age < MIN_AGE ? `Sorevya is for adults ${MIN_AGE}+ only.` : null,
    password: !isPasswordValid(password) ? "10+ characters with upper, lower, number & symbol." : null,
    agree: !agree ? "Please confirm to continue." : null,
  };
  const show = (k: keyof typeof errs) => (submitted || (k === "dob" && !!dob && age < MIN_AGE) ? errs[k] : null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setError(null);
    if (Object.values(errs).some(Boolean)) return;
    setBusy(true);
    try {
      await register({
        profileType: type,
        displayName: name.trim(),
        email: email.trim(),
        password,
        dob,
        lookingFor: [],
        interests: [],
        partnerEmails: [],
        marketing: false,
      });
      toast({ tone: "success", title: "Account created", body: "Now let's confirm your email." });
      router.push("/verify-email");
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-[1.15rem]">
      <Item i={0}>
        <h1 className="font-display text-3xl font-semibold tracking-wide text-cream-50">Register</h1>
      </Item>
      {error && <Alert>{error}</Alert>}
      <Item i={1}>
        <div role="radiogroup" aria-label="Profile type" className="relative grid grid-cols-3 rounded-full border border-white/15 bg-plum-900/70 p-1">
          <span
            aria-hidden="true"
            className="bg-gradient-gold absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-full shadow-[0_0_16px_rgba(252,180,12,0.5)] transition-transform duration-500 ease-[cubic-bezier(0.3,1.4,0.5,1)]"
            style={{ transform: `translateX(${types.findIndex((t) => t.id === type) * 100}%)` }}
          />
          {types.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={type === t.id}
              onClick={() => setType(t.id)}
              className={`relative z-10 flex items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-bold transition-colors ${
                type === t.id ? "text-plum-950" : "text-cream-300 hover:text-cream-50"
              }`}
            >
              {type === t.id && <Check size={13} />}
              {t.label}
            </button>
          ))}
        </div>
      </Item>
      <Item i={2}>
        <LineField
          label={type === "single" ? "Display name" : type === "couple" ? "Couple name" : "Group name"}
          icon={User}
          autoComplete="nickname"
          maxLength={30}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={show("name")}
        />
      </Item>
      <Item i={3}>
        <LineField label="Email" type="email" icon={Mail} autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} error={show("email")} />
      </Item>
      <Item i={4}>
        <LineField
          label="Date of birth"
          type="date"
          autoComplete="bday"
          max={latestAllowedDob()}
          min="1915-01-01"
          value={dob}
          onChange={(e) => setDob(e.target.value)}
          error={show("dob")}
        />
      </Item>
      <Item i={5}>
        <LinePasswordField label="Password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={show("password")} showStrength />
      </Item>
      <Item i={6}>
        <Checkbox checked={agree} onChange={setAgree} error={submitted && !agree}>
          <span className="text-xs leading-relaxed">
            I&apos;m {MIN_AGE}+ and agree to the{" "}
            <Link href={site.routes.terms} className="font-semibold text-gold-300 hover:underline">Terms</Link>,{" "}
            <Link href={site.routes.privacy} className="font-semibold text-gold-300 hover:underline">Privacy Policy</Link> and{" "}
            <Link href={site.routes.guidelines} className="font-semibold text-gold-300 hover:underline">Community guidelines</Link>.
          </span>
        </Checkbox>
      </Item>
      <Item i={7}>
        <GlowButton busy={busy}>
          Register <ArrowRight size={17} />
        </GlowButton>
      </Item>
      <Item i={8}>
        <SwitchLine question="Already have an account?" action="Sign in" onClick={onSwitch} />
      </Item>
    </form>
  );
}
