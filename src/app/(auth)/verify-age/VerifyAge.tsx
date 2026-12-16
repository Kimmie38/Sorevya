"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AuthHeading } from "@/components/auth/AuthShell";
import { DemoHint } from "@/components/auth/DemoHint";
import { SubmitButton } from "@/components/auth/fields";
import { ArrowLeft, ArrowRight, BadgeCheck, Camera, Check, EyeOff, IdCard, ImageLock, Lock, ShieldCheck, Sparkles } from "@/components/icons";
import { Confetti } from "@/components/ui/Confetti";
import { runAgeCheck } from "@/lib/auth/api";

type Stage = "intro" | "selfie" | "id" | "processing" | "passed";

export function VerifyAge() {
  const [stage, setStage] = useState<Stage>("intro");
  const [method, setMethod] = useState<"selfie" | "id">("selfie");

  const start = async (m: "selfie" | "id") => {
    setMethod(m);
    setStage("processing");
    const result = await runAgeCheck(m);
    if (result === "passed") setStage("passed");
  };

  return (
    <div key={stage} className="animate-step-in">
      {stage === "intro" && <Intro method={method} setMethod={setMethod} onNext={() => setStage(method)} />}
      {stage === "selfie" && <SelfieCheck onBack={() => setStage("intro")} onCaptured={() => start("selfie")} />}
      {stage === "id" && <IdCheck onBack={() => setStage("intro")} onSubmit={() => start("id")} />}
      {stage === "processing" && <Processing method={method} />}
      {stage === "passed" && <Passed />}
    </div>
  );
}

function Intro({ method, setMethod, onNext }: { method: "selfie" | "id"; setMethod: (m: "selfie" | "id") => void; onNext: () => void }) {
  return (
    <div>
      <div className="relative mb-6 flex h-20 w-20 items-center justify-center">
        <span className="absolute inset-0 animate-glow rounded-3xl bg-gold-300/30 blur-xl" />
        <span className="bg-gradient-gold relative flex h-20 w-20 animate-pop items-center justify-center rounded-3xl text-plum-950">
          <ShieldCheck size={38} />
        </span>
      </div>
      <AuthHeading
        eyebrow="Last step · Age check"
        title="Quick, private age check"
        body="UK law expects real age checks for adult communities, and it keeps everyone here safer. It takes about 30 seconds."
      />

      <div className="mt-8 space-y-3" role="radiogroup" aria-label="Verification method">
        {(
          [
            ["selfie", Camera, "Selfie age estimate", "No ID needed. A quick look at the camera.", "Recommended"],
            ["id", IdCard, "Photo ID", "Passport, UK driving licence or national ID card.", null],
          ] as const
        ).map(([id, Icon, title, body, tag], i) => {
          const on = method === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setMethod(id)}
              style={{ animationDelay: `${150 + i * 100}ms` }}
              className={`flex w-full animate-fade-up items-center gap-4 rounded-3xl border p-4 text-left transition-all duration-300 ${
                on ? "border-gold-300/70 bg-gold-300/10 shadow-[0_20px_50px_-25px_rgba(252,180,12,0.8)]" : "border-white/10 bg-plum-950/40 hover:border-white/25"
              }`}
            >
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-colors ${on ? "bg-gold-300 text-plum-950" : "bg-plum-800 text-cream-300"}`}>
                <Icon size={24} />
              </span>
              <span className="flex-1">
                <span className="flex flex-wrap items-center gap-2 font-semibold text-cream-50">
                  {title}
                  {tag && <span className="rounded-full bg-royal-400/25 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-royal-200">{tag}</span>}
                </span>
                <span className="mt-0.5 block text-sm text-cream-300">{body}</span>
              </span>
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-all ${on ? "border-gold-300 bg-gold-300 text-plum-950" : "border-white/20"}`}>
                {on && <Check size={14} />}
              </span>
            </button>
          );
        })}
      </div>

      <ul className="mt-7 space-y-3 rounded-3xl border border-white/[0.07] bg-plum-950/40 p-5">
        {[
          [Lock, "Handled by a certified UK age-assurance partner, not stored by Sorevya."],
          [EyeOff, "Your image is deleted straight after the check. We only keep pass or fail."],
          [ImageLock, "Unlocks private photo sharing and your verified badge."],
        ].map(([Icon, text], i) => {
          const I = Icon as typeof Lock;
          return (
            <li key={i} className="flex items-start gap-3 text-sm text-cream-300">
              <I size={18} className="mt-px shrink-0 text-gold-300" />
              {text as string}
            </li>
          );
        })}
      </ul>

      <div className="mt-8">
        <SubmitButton type="button" onClick={onNext}>
          Start {method === "selfie" ? "selfie check" : "ID check"} <ArrowRight size={18} />
        </SubmitButton>
      </div>
      <Link href="/app" className="mt-5 block text-center text-sm font-semibold text-cream-300 hover:text-gold-200">
        I&apos;ll do this later
      </Link>
    </div>
  );
}

const tips = ["Centre your face in the oval", "Find good, even lighting", "Remove sunglasses or hats", "Hold still…"];

function SelfieCheck({ onBack, onCaptured }: { onBack: () => void; onCaptured: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cam, setCam] = useState<"asking" | "on" | "unavailable">("asking");
  const [count, setCount] = useState<number | null>(null);
  const [tip, setTip] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera api");
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 720 } }, audio: false });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        setCam("on");
      } catch {
        if (!cancelled) setCam("unavailable");
      }
    })();
    const id = setInterval(() => setTip((t) => (t + 1) % (tips.length - 1)), 2600);
    return () => {
      cancelled = true;
      clearInterval(id);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    if (count === null) return;
    if (count === 0) {
      // In production the provider's SDK captures and uploads the frame here.
      streamRef.current?.getTracks().forEach((t) => t.stop());
      onCaptured();
      return;
    }
    const id = setTimeout(() => setCount((c) => (c ?? 1) - 1), 900);
    return () => clearTimeout(id);
  }, [count, onCaptured]);

  return (
    <div>
      <button type="button" onClick={onBack} className="group mb-6 inline-flex items-center gap-2 text-sm font-semibold text-cream-300 hover:text-gold-200">
        <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" /> Choose another way
      </button>
      <AuthHeading title="Look at the camera" body="We'll take one quick snapshot when you're ready." />

      <div className="relative mx-auto mt-7 aspect-[3/4] w-full max-w-[19rem] overflow-hidden rounded-[2.5rem] border border-white/10 bg-plum-950 shadow-[0_30px_80px_-30px_rgba(156,12,180,0.7)]">
        {cam === "on" ? (
          <video ref={videoRef} autoPlay playsInline muted className="h-full w-full scale-x-[-1] object-cover" />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-plum-800 to-plum-950 p-6 text-center">
            <svg viewBox="0 0 120 150" className="h-40 w-32 opacity-50" aria-hidden="true">
              <ellipse cx="60" cy="58" rx="32" ry="40" fill="#4e0a62" />
              <path d="M12 150c0-36 22-56 48-56s48 20 48 56Z" fill="#4e0a62" />
            </svg>
            <p className="mt-3 text-xs text-cream-500">{cam === "asking" ? "Waiting for camera permission…" : "Camera isn't available on this device."}</p>
          </div>
        )}
        {/* Oval guide */}
        <svg viewBox="0 0 300 400" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <defs>
            <mask id="oval-cut">
              <rect width="300" height="400" fill="white" />
              <ellipse cx="150" cy="185" rx="98" ry="128" fill="black" />
            </mask>
            <linearGradient id="oval-stroke" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0" stopColor="#fce454" />
              <stop offset="1" stopColor="#c026d3" />
            </linearGradient>
          </defs>
          <rect width="300" height="400" fill="rgba(11,3,16,0.62)" mask="url(#oval-cut)" />
          <ellipse
            cx="150"
            cy="185"
            rx="98"
            ry="128"
            fill="none"
            stroke="url(#oval-stroke)"
            strokeWidth="3"
            strokeDasharray={count !== null ? "0" : "10 8"}
            className={count !== null ? "" : "animate-[spin_20s_linear_infinite] [transform-box:fill-box] [transform-origin:center]"}
          />
        </svg>
        {/* Scan line */}
        <div className="pointer-events-none absolute inset-x-[17%] top-1/2 h-0.5 animate-scan bg-gradient-to-r from-transparent via-gold-300 to-transparent shadow-[0_0_20px_4px_rgba(252,204,12,0.6)]" />
        {/* Countdown */}
        {count !== null && count > 0 && (
          <span key={count} className="absolute inset-0 flex animate-pop items-center justify-center font-display text-8xl font-bold text-cream-50 drop-shadow-[0_0_30px_rgba(252,204,12,0.8)]">
            {count}
          </span>
        )}
        <p key={tip} className="absolute inset-x-0 bottom-5 animate-fade-up text-center text-sm font-semibold text-cream-50 drop-shadow">
          {count !== null ? tips[tips.length - 1] : tips[tip]}
        </p>
      </div>

      <div className="mt-8">
        <SubmitButton type="button" onClick={() => setCount(3)} disabled={count !== null || cam === "asking"}>
          <Camera size={18} /> {cam === "unavailable" ? "Continue (demo without camera)" : "I'm ready"}
        </SubmitButton>
      </div>
      {cam === "unavailable" && (
        <button type="button" onClick={onBack} className="mt-4 w-full text-center text-sm font-semibold text-gold-300 hover:text-gold-200">
          Use photo ID instead
        </button>
      )}
      <p className="mt-5 flex items-center justify-center gap-2 text-xs text-cream-500">
        <Lock size={13} /> Nothing is recorded. The snapshot is deleted after the check.
      </p>
    </div>
  );
}

const docs = ["Passport", "UK driving licence", "National ID card"];

function IdCheck({ onBack, onSubmit }: { onBack: () => void; onSubmit: () => void }) {
  const [doc, setDoc] = useState(docs[0]);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  return (
    <div>
      <button type="button" onClick={onBack} className="group mb-6 inline-flex items-center gap-2 text-sm font-semibold text-cream-300 hover:text-gold-200">
        <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" /> Choose another way
      </button>
      <AuthHeading title="Photo ID check" body="Take a clear photo of the page or card with your photo and date of birth." />

      <div className="mt-7 flex flex-wrap gap-2" role="radiogroup" aria-label="Document type">
        {docs.map((d) => (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={doc === d}
            onClick={() => setDoc(d)}
            className={`rounded-full border px-4 py-2 text-sm font-medium transition-all ${doc === d ? "border-gold-300 bg-gold-300 text-plum-950" : "border-white/15 text-cream-100 hover:border-white/30"}`}
          >
            {d}
          </button>
        ))}
      </div>

      <label className="group relative mt-6 flex aspect-[1.58] w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-3xl border-2 border-dashed border-white/15 bg-plum-950/40 text-center transition-colors hover:border-gold-300/50">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Your ID photo preview" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <>
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-plum-800 text-gold-300 transition-transform group-hover:scale-110">
              <IdCard size={28} />
            </span>
            <span className="mt-3 font-semibold text-cream-50">Take or upload a photo</span>
            <span className="mt-1 text-xs text-cream-500">{doc} · JPG or PNG</span>
          </>
        )}
        {/* Corner guides */}
        {["left-3 top-3 border-l-2 border-t-2", "right-3 top-3 border-r-2 border-t-2", "bottom-3 left-3 border-b-2 border-l-2", "bottom-3 right-3 border-b-2 border-r-2"].map((c) => (
          <span key={c} aria-hidden="true" className={`absolute h-6 w-6 rounded-sm border-gold-300 ${c}`} />
        ))}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setPreview(URL.createObjectURL(f));
          }}
        />
      </label>

      <div className="mt-8">
        <SubmitButton type="button" onClick={onSubmit} disabled={!preview}>
          Check my ID <ArrowRight size={18} />
        </SubmitButton>
      </div>
      <p className="mt-5 flex items-center justify-center gap-2 text-xs text-cream-500">
        <Lock size={13} /> Sent securely to our verification partner, then deleted.
      </p>
      <DemoHint>the photo never leaves your device here. Pick any image to continue.</DemoHint>
    </div>
  );
}

function Processing({ method }: { method: "selfie" | "id" }) {
  const steps = ["Sending securely to our partner", method === "selfie" ? "Estimating your age" : "Reading your document", "Deleting your image"];
  const [done, setDone] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setDone((d) => Math.min(d + 1, steps.length)), 850);
    return () => clearInterval(id);
  }, [steps.length]);

  return (
    <div className="text-center">
      <div className="relative mx-auto h-36 w-36">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="6" />
          <circle
            cx="50"
            cy="50"
            r="44"
            fill="none"
            stroke="url(#proc-g)"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={276}
            strokeDashoffset={276 - (276 * (done + 0.5)) / (steps.length + 0.5)}
            className="transition-[stroke-dashoffset] duration-700 ease-out"
          />
          <defs>
            <linearGradient id="proc-g" x1="0" x2="1">
              <stop offset="0" stopColor="#fccc0c" />
              <stop offset="1" stopColor="#c026d3" />
            </linearGradient>
          </defs>
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-gold-300">
          <ShieldCheck size={44} className="animate-pulse" />
        </span>
      </div>
      <AuthHeading title="Checking…" body="This usually takes a few seconds. Please keep this page open." />
      <ul className="mx-auto mt-8 max-w-xs space-y-3 text-left">
        {steps.map((s, i) => (
          <li key={s} className={`flex items-center gap-3 text-sm transition-all duration-500 ${i <= done ? "text-cream-50" : "text-cream-500"}`}>
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full transition-all duration-500 ${
                i < done ? "bg-emerald-400 text-plum-950" : i === done ? "border-2 border-gold-300 border-r-transparent animate-spin" : "border border-white/15"
              }`}
            >
              {i < done && <Check size={14} />}
            </span>
            {s}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Passed() {
  const router = useRouter();
  return (
    <div className="text-center">
      <Confetti />
      <div className="relative mx-auto h-36 w-36">
        <span className="absolute inset-0 animate-ping rounded-full bg-gold-300/25 [animation-duration:2s]" />
        <span className="absolute inset-0 animate-spin-slow rounded-full bg-[conic-gradient(from_0deg,#fce454,#c026d3,#fc9c0c,#fce454)] p-1 blur-[2px]" />
        <span className="bg-gradient-gold absolute inset-2 flex animate-pop items-center justify-center rounded-full text-plum-950 shadow-[0_20px_60px_-10px_rgba(252,156,12,0.9)]">
          <BadgeCheck size={64} />
        </span>
      </div>
      <AuthHeading
        title={
          <>
            You&apos;re <span className="text-shimmer-gold">verified</span>
          </>
        }
        body="Your gold badge is live. Here's what you've unlocked:"
      />
      <ul className="mx-auto mt-6 max-w-xs space-y-2.5 text-left">
        {["Verified badge on your profile", "Private photo sharing (by consent)", "Messaging with verified members", "Priority trust in discovery"].map((t, i) => (
          <li key={t} className="flex animate-fade-up items-center gap-3 text-sm text-cream-100" style={{ animationDelay: `${300 + i * 120}ms` }}>
            <Sparkles size={16} className="shrink-0 text-gold-300" /> {t}
          </li>
        ))}
      </ul>
      <div className="mt-9">
        <SubmitButton type="button" onClick={() => router.push("/app")}>
          Continue to Sorevya <ArrowRight size={18} />
        </SubmitButton>
      </div>
    </div>
  );
}
