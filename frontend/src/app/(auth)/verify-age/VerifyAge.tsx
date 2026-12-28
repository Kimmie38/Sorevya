"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AuthHeading } from "@/components/auth/AuthShell";
import { DemoHint } from "@/components/auth/DemoHint";
import { SubmitButton } from "@/components/auth/fields";
import { ArrowLeft, ArrowRight, BadgeCheck, Camera, Check, EyeOff, IdCard, ImageLock, Lock, ShieldCheck, Sparkles } from "@/components/icons";
import { Confetti } from "@/components/ui/Confetti";
import { ageCheckInReview, DEMO_MODE, startAgeCheck, submitAgeCheck, type Pose } from "@/lib/auth/api";

const IN_REVIEW = "A member of our safety team is checking your ID, usually within a few hours. We'll email you.";

type Stage = "intro" | "id" | "live" | "processing" | "passed" | "review" | "failed";

/**
 * Our own age check (no third party):
 *  1. photo of a passport, a national ID card or a UK driving licence
 *  2. live selfie: turn your head in a random order we choose
 *  3. our verifier reads the date of birth, checks it matches your sign-up, and matches your face to the ID
 */
export function VerifyAge() {
  const [stage, setStage] = useState<Stage>("intro");
  const [doc, setDoc] = useState<Blob | null>(null);
  const [challenge, setChallenge] = useState<{ challengeId: string; poses: Pose[] } | null>(null);
  const [message, setMessage] = useState("");
  const [canRetry, setCanRetry] = useState(true);

  // Coming back while an earlier check is still with the safety team: say so instead of asking for the ID again.
  useEffect(() => {
    ageCheckInReview().then((waiting) => {
      if (!waiting) return;
      setMessage(IN_REVIEW);
      setStage("review");
    });
  }, []);

  const beginLive = async (file: Blob) => {
    setDoc(file);
    try {
      const c = await startAgeCheck();
      if (c.status !== "ready") {
        setMessage(IN_REVIEW);
        return setStage(c.status);
      }
      setChallenge(c);
      setStage("live");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Couldn't start the check");
      setCanRetry(true);
      setStage("failed");
    }
  };

  const submit = async (frames: Blob[]) => {
    if (!doc || !challenge) return;
    setStage("processing");
    try {
      const r = await submitAgeCheck(challenge.challengeId, doc, frames);
      setMessage(r.message);
      setCanRetry(r.retry);
      setStage(r.status);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      setCanRetry(true);
      setStage("failed");
    }
  };

  const restart = () => {
    setDoc(null);
    setChallenge(null);
    setStage("id");
  };

  return (
    <div key={stage} className="animate-step-in">
      {stage === "intro" && <Intro onNext={() => setStage("id")} />}
      {stage === "id" && <IdCheck onBack={() => setStage("intro")} onSubmit={beginLive} />}
      {stage === "live" && challenge && <LiveCheck poses={challenge.poses} onBack={restart} onDone={submit} />}
      {stage === "processing" && <Processing />}
      {stage === "passed" && <Passed />}
      {stage === "review" && <Review message={message} />}
      {stage === "failed" && <Failed message={message} canRetry={canRetry} onRetry={restart} />}
    </div>
  );
}

function Intro({ onNext }: { onNext: () => void }) {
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
        body="Adult communities are expected to check ages properly, and it keeps everyone here safer. It takes about a minute."
      />

      <ol className="mt-8 space-y-3">
        {(
          [
            [IdCard, "Photo of your ID", "Passport, national ID card or UK driving licence. We read your date of birth."],
            [Camera, "Live selfie", "Turn your head when asked, so we know it's really you, right now."],
            [BadgeCheck, "Done", "We match your face to your ID and you get your gold badge."],
          ] as const
        ).map(([Icon, title, body], i) => (
          <li
            key={title}
            style={{ animationDelay: `${150 + i * 100}ms` }}
            className="flex animate-fade-up items-center gap-4 rounded-3xl border border-white/10 bg-plum-950/40 p-4"
          >
            <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-plum-800 text-gold-300">
              <Icon size={24} />
              <span className="bg-gradient-gold absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-plum-950">{i + 1}</span>
            </span>
            <span className="flex-1">
              <span className="block font-semibold text-cream-50">{title}</span>
              <span className="mt-0.5 block text-sm text-cream-300">{body}</span>
            </span>
          </li>
        ))}
      </ol>

      <ul className="mt-7 space-y-3 rounded-3xl border border-white/[0.07] bg-plum-950/40 p-5">
        {[
          [Lock, "Checked by Sorevya's own system on our own servers. Nothing is shared with other companies."],
          [EyeOff, "Your photos are deleted straight after the check. We only keep pass or fail."],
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
          Start <ArrowRight size={18} />
        </SubmitButton>
      </div>
      <p className="mt-5 text-center text-xs text-cream-500">Everyone on Sorevya completes this check before they can use the app.</p>
    </div>
  );
}

const poseCopy: Record<Pose, { title: string; arrow: string }> = {
  left: { title: "Slowly turn your head to your left", arrow: "←" },
  right: { title: "Slowly turn your head to your right", arrow: "→" },
  center: { title: "Look straight at the camera", arrow: "•" },
};

/** Live check: shows each pose, waits for the turn, grabs one frame per pose (raw, not mirrored). */
function LiveCheck({ poses, onBack, onDone }: { poses: Pose[]; onBack: () => void; onDone: (frames: Blob[]) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const framesRef = useRef<Blob[]>([]);
  const [cam, setCam] = useState<"asking" | "on" | "unavailable">("asking");
  const [step, setStep] = useState(-1); // -1 = not started
  const [snap, setSnap] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera api");
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 960 } }, audio: false });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        setCam("on");
      } catch {
        if (!cancelled) setCam("unavailable");
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const grab = useCallback(async (): Promise<Blob> => {
    const v = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = v?.videoWidth || 640;
    canvas.height = v?.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (v && ctx && cam === "on") ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? new Blob()), "image/jpeg", 0.9));
  }, [cam]);

  // Each pose: show the prompt, give ~2.2 s to turn, then capture.
  useEffect(() => {
    if (step < 0) return;
    if (step >= poses.length) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      onDone(framesRef.current);
      return;
    }
    const id = setTimeout(async () => {
      framesRef.current.push(await grab());
      setSnap((n) => n + 1);
      setStep((s) => s + 1);
    }, 2200);
    return () => clearTimeout(id);
  }, [step, poses.length, grab, onDone]);

  const pose = step >= 0 && step < poses.length ? poses[step] : null;

  return (
    <div>
      <button type="button" onClick={onBack} className="group mb-6 inline-flex items-center gap-2 text-sm font-semibold text-cream-300 hover:text-gold-200">
        <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" /> Retake ID photo
      </button>
      <AuthHeading title="Live check" body="Fit your face in the oval and follow the prompts. It takes about 7 seconds." />

      <div className="relative mx-auto mt-7 aspect-[3/4] w-full max-w-[19rem] overflow-hidden rounded-[2.5rem] border border-white/10 bg-plum-950 shadow-[0_30px_80px_-30px_rgba(156,12,180,0.7)]">
        {cam === "on" ? (
          // Mirrored for the user (like a mirror); frames are captured un-mirrored.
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
          <ellipse cx="150" cy="185" rx="98" ry="128" fill="none" stroke="url(#oval-stroke)" strokeWidth="3" strokeDasharray={pose ? "0" : "10 8"} />
        </svg>

        {pose && (
          <div key={step} className="absolute inset-0 flex animate-pop flex-col items-center justify-center">
            <span
              className={`font-display text-7xl font-bold text-gold-200 drop-shadow-[0_0_30px_rgba(252,204,12,0.8)] ${
                pose === "left" ? "animate-[nudge-left_1s_ease-in-out_infinite]" : pose === "right" ? "animate-[nudge-right_1s_ease-in-out_infinite]" : ""
              }`}
            >
              {poseCopy[pose].arrow}
            </span>
          </div>
        )}
        {snap > 0 && <span key={snap} aria-hidden="true" className="pointer-events-none absolute inset-0 animate-[flash_0.35s_ease-out_both] bg-white" />}

        <div className="absolute inset-x-0 bottom-4 flex justify-center gap-1.5">
          {poses.map((_, i) => (
            <span key={i} className={`h-1.5 w-8 rounded-full transition-colors ${i < step ? "bg-emerald-400" : i === step ? "bg-gold-300" : "bg-white/20"}`} />
          ))}
        </div>
      </div>

      <p aria-live="assertive" className="mt-5 min-h-[1.5rem] text-center font-semibold text-cream-50">
        {pose ? poseCopy[pose].title : step >= poses.length ? "Got it!" : "Ready when you are"}
      </p>

      <div className="mt-5">
        <SubmitButton type="button" onClick={() => setStep(0)} disabled={step >= 0 || cam === "asking" || (cam === "unavailable" && !DEMO_MODE)}>
          <Camera size={18} /> {cam === "unavailable" ? (DEMO_MODE ? "Continue (demo without camera)" : "Camera needed") : "Start live check"}
        </SubmitButton>
      </div>
      <p className="mt-5 flex items-center justify-center gap-2 text-xs text-cream-500">
        <Lock size={13} /> Only {poses.length} still frames are taken, and they&apos;re deleted after the check.
      </p>
    </div>
  );
}

const docs = ["Passport", "National ID card", "UK driving licence"];

function IdCheck({ onBack, onSubmit }: { onBack: () => void; onSubmit: (file: Blob) => void }) {
  const [doc, setDoc] = useState(docs[0]);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  return (
    <div>
      <button type="button" onClick={onBack} className="group mb-6 inline-flex items-center gap-2 text-sm font-semibold text-cream-300 hover:text-gold-200">
        <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" /> Back
      </button>
      <AuthHeading
        eyebrow="Step 1 of 2"
        title="Photo of your ID"
        body={doc === "Passport" ? "Open your passport at the photo page. Make sure the two lines of code at the bottom are sharp." : "Photograph the front of your licence, with your photo and date of birth."}
      />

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
            <span className="mt-1 text-xs text-cream-500">{doc} · flat, in good light, all 4 corners showing</span>
          </>
        )}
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
            if (!f) return;
            setFile(f);
            setPreview(URL.createObjectURL(f));
          }}
        />
      </label>

      <ul className="mt-4 grid grid-cols-3 gap-2 text-center text-[11px] text-cream-500">
        <li className="rounded-xl bg-plum-950/40 px-2 py-2">No glare</li>
        <li className="rounded-xl bg-plum-950/40 px-2 py-2">Not cropped</li>
        <li className="rounded-xl bg-plum-950/40 px-2 py-2">In focus</li>
      </ul>

      <div className="mt-7">
        <SubmitButton
          type="button"
          state={busy ? "loading" : "idle"}
          disabled={!file}
          onClick={async () => {
            if (!file) return;
            setBusy(true);
            await onSubmit(file);
            setBusy(false);
          }}
        >
          Next: live check <ArrowRight size={18} />
        </SubmitButton>
      </div>
      <p className="mt-5 flex items-center justify-center gap-2 text-xs text-cream-500">
        <Lock size={13} /> Sent securely to Sorevya, checked, then deleted.
      </p>
      <DemoHint>the photo never leaves your device here. Pick any image to continue.</DemoHint>
    </div>
  );
}

function Processing() {
  const steps = ["Reading your date of birth", "Checking it's really you", "Matching your face to your ID", "Deleting your photos"];
  const [done, setDone] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setDone((d) => Math.min(d + 1, steps.length - 1)), 900);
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
        <SubmitButton type="button" onClick={() => router.push("/setup")}>
          Set up your profile <ArrowRight size={18} />
        </SubmitButton>
      </div>
    </div>
  );
}

function Review({ message }: { message: string }) {
  return (
    <div className="text-center">
      <span className="bg-gradient-gold mx-auto flex h-20 w-20 animate-pop items-center justify-center rounded-3xl text-plum-950">
        <ShieldCheck size={38} />
      </span>
      <AuthHeading title="Almost there" body={message} />
      <p className="mt-4 text-sm text-cream-500">Sorevya opens as soon as you&apos;re verified. We&apos;ll email you, then just log in again.</p>
      <div className="mt-8">
        <Link href="/" className="flex h-12 items-center justify-center gap-2 rounded-full border border-white/15 font-bold text-cream-100 hover:border-gold-300/50">
          Back to the site
        </Link>
      </div>
    </div>
  );
}

function Failed({ message, canRetry, onRetry }: { message: string; canRetry: boolean; onRetry: () => void }) {
  return (
    <div className="text-center">
      <span className="mx-auto flex h-20 w-20 animate-pop items-center justify-center rounded-3xl bg-heart-500/15 text-heart-400">
        <EyeOff size={36} />
      </span>
      <AuthHeading title={canRetry ? "Let's try that again" : "We couldn't verify you"} body={message} />
      {canRetry ? (
        <div className="mt-8">
          <SubmitButton type="button" onClick={onRetry}>
            Try again <ArrowRight size={18} />
          </SubmitButton>
        </div>
      ) : (
        <Link href="/safety" className="mt-8 inline-block text-sm font-semibold text-gold-300 hover:text-gold-200">
          Contact support
        </Link>
      )}
    </div>
  );
}
