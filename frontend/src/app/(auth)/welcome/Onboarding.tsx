"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AuthHeading } from "@/components/auth/AuthShell";
import { Stepper, SubmitButton } from "@/components/auth/fields";
import { ArrowLeft, ArrowRight, Camera, Check, MapPin, Sparkles, X } from "@/components/icons";
import { useToast } from "@/components/ui/Toast";
import { bio as writeBio } from "@/lib/ai";
import { DEMO } from "@/lib/api/client";
import { useSession } from "@/lib/auth/useSession";
import { allInterests, lookingForOptions, promptOptions } from "@/lib/mock/data";
import { readOnboarding, saveOnboarding, shrinkPhoto, type OnboardingData } from "@/lib/onboarding";

const STEPS = ["Your photo", "About you", "Interests", "A prompt"];
const CITIES = [
  "London", "Manchester", "Birmingham", "Leeds", "Liverpool", "Bristol", "Glasgow", "Edinburgh", "Cardiff", "Belfast",
  "Newcastle", "Sheffield", "Nottingham", "Leicester", "Brighton", "Southampton", "Oxford", "Cambridge", "York", "Bath",
];
const NEXT = "/app";

/** Inputs here never offer the browser's saved entries (old names, emails, addresses). */
const NO_AUTOFILL = { autoComplete: "off", autoCorrect: "off", "data-lpignore": "true", "data-1p-ignore": "true", "data-form-type": "other" } as const;
const FIELD =
  "w-full rounded-2xl border border-white/10 bg-plum-950/60 text-base text-cream-50 placeholder:text-cream-500/70 transition-colors focus:border-gold-300/60 focus:bg-plum-950/80 focus:outline-none";

/** Optional profile set-up: the last onboarding step, after email and age verification. Every step can be skipped and finished later in Profile. */
export function Onboarding() {
  const router = useRouter();
  const toast = useToast();
  const session = useSession();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<"in" | "back">("in");
  const [busy, setBusy] = useState(false);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [d, setD] = useState<OnboardingData>({ displayName: "", photo: null, bio: "", city: "", interests: [], lookingFor: [], prompt: null });

  // Prefill: name from sign-up, plus anything saved earlier (demo)
  useEffect(() => {
    if (session === undefined) return;
    if (session === null) {
      router.replace("/register");
      return;
    }
    // Profile set-up comes last: email, then age verification first.
    if (!session.emailVerified) {
      router.replace("/verify-email");
      return;
    }
    if (!session.ageVerified) {
      router.replace("/verify-age");
      return;
    }
    const saved = DEMO ? readOnboarding() : null;
    setD((x) => ({ ...x, ...(saved ?? {}), displayName: saved?.displayName || x.displayName || session.displayName }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session === undefined]);

  const set = <K extends keyof OnboardingData>(k: K, v: OnboardingData[K]) => setD((x) => ({ ...x, [k]: v }));

  const go = (n: number) => {
    setDir(n > step ? "in" : "back");
    setStep(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const finish = async () => {
    setBusy(true);
    try {
      await saveOnboarding(d, blob);
      const filled = [d.photo, d.bio.trim(), d.interests.length].filter(Boolean).length;
      toast({ tone: "success", title: filled ? "Profile saved" : "No problem", body: filled ? "Looking good! You can change it any time." : "You can finish your profile any time." });
      router.push(NEXT);
    } catch (e) {
      toast({ tone: "error", title: e instanceof Error ? e.message : "Couldn't save. Try again." });
      setBusy(false);
    }
  };

  const next = () => (step < STEPS.length - 1 ? go(step + 1) : finish());
  const isEmpty = [!d.photo, !d.bio.trim() && !d.city.trim(), !d.interests.length && !d.lookingFor.length, !d.prompt?.a.trim()][step];

  return (
    <div>
      <div className="mb-7 flex items-start gap-4">
        <div className="flex-1">
          <Stepper steps={STEPS} current={step} />
        </div>
        <button type="button" onClick={finish} disabled={busy} className="-mt-0.5 shrink-0 text-xs font-semibold text-cream-300 hover:text-gold-200">
          Skip for now
        </button>
      </div>

      <div key={step} className={`min-h-[25rem] ${dir === "in" ? "animate-step-in" : "animate-step-back"}`}>
        {step === 0 && <PhotoStep d={d} set={set} setBlob={setBlob} />}
        {step === 1 && <AboutStep d={d} set={set} />}
        {step === 2 && <InterestsStep d={d} set={set} />}
        {step === 3 && <PromptStep d={d} set={set} />}
      </div>

      <div className="mt-8 flex items-center gap-3">
        {step > 0 && (
          <button
            type="button"
            onClick={() => go(step - 1)}
            aria-label="Back"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-white/15 text-cream-100 transition-colors hover:border-gold-300/50"
          >
            <ArrowLeft size={20} />
          </button>
        )}
        <div className="flex-1">
          <SubmitButton type="button" onClick={next} state={busy ? "loading" : "idle"}>
            {step === STEPS.length - 1 ? (
              <>
                Finish <Check size={18} />
              </>
            ) : isEmpty ? (
              <>
                Skip this step <ArrowRight size={18} />
              </>
            ) : (
              <>
                Continue <ArrowRight size={18} />
              </>
            )}
          </SubmitButton>
        </div>
      </div>
      <p className="mt-4 text-center text-xs leading-relaxed text-cream-500">Everything here is optional. You can add or change it later in your profile.</p>
    </div>
  );
}

type StepProps = { d: OnboardingData; set: <K extends keyof OnboardingData>(k: K, v: OnboardingData[K]) => void };

function PhotoStep({ d, set, setBlob }: StepProps & { setBlob: (b: Blob | null) => void }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);

  const pick = async (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast({ tone: "error", title: "Please choose a photo" });
    if (f.size > 15 * 1024 * 1024) return toast({ tone: "error", title: "That photo is over 15 MB" });
    setLoading(true);
    try {
      const { dataUrl, blob } = await shrinkPhoto(f);
      set("photo", dataUrl);
      setBlob(blob);
    } catch {
      toast({ tone: "error", title: "Couldn't read that photo. Try another." });
    } finally {
      setLoading(false);
    }
  };

  const busy = loading;
  return (
    <div>
      <AuthHeading eyebrow="Last step · Your profile" title="Add your best photo" body="Profiles with a clear face photo get far more matches. No nudity on your main photo." />
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      <div className="mt-8 flex flex-col items-center">
        {/* One circle, one camera: centred when empty, a small badge once a photo is in */}
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={busy}
          aria-label={d.photo ? "Change photo" : "Add a photo"}
          className="group relative block h-52 w-52 shrink-0 rounded-full p-[3px] shadow-[0_24px_70px_-24px_rgba(252,156,12,0.6)] transition-transform duration-300 hover:scale-[1.02] focus-visible:rounded-full sm:h-56 sm:w-56"
          style={{ background: "conic-gradient(from 0deg, #fce454, #c026d3, #fc9c0c, #fce454)" }}
        >
          <span className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-plum-900">
            {d.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={d.photo} alt="Your profile photo" className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <span className="flex flex-col items-center justify-center gap-3 text-center">
                <Camera size={48} strokeWidth={1.8} className={`text-gold-300 transition-transform group-hover:scale-110 ${busy ? "animate-pulse" : ""}`} />
                <span className="text-base font-semibold text-cream-50">{busy ? "Loading…" : "Add photo"}</span>
              </span>
            )}
          </span>
          {d.photo && (
            <span className="bg-gradient-gold absolute bottom-2 right-2 flex h-12 w-12 items-center justify-center rounded-full border-4 border-plum-950 text-plum-950 shadow-xl">
              <Camera size={20} strokeWidth={2.2} />
            </span>
          )}
        </button>

        <div className="mt-5 flex min-h-6 items-center justify-center gap-4 text-sm font-semibold">
          {d.photo ? (
            <>
              <button type="button" onClick={() => input.current?.click()} className="text-gold-300 hover:text-gold-200">
                Change photo
              </button>
              <span className="h-4 w-px bg-white/15" aria-hidden="true" />
              <button
                type="button"
                onClick={() => {
                  set("photo", null);
                  setBlob(null);
                }}
                className="flex items-center gap-1.5 text-cream-500 hover:text-heart-400"
              >
                <X size={14} /> Remove
              </button>
            </>
          ) : (
            <span className="font-normal text-cream-500">JPG or PNG, up to 15 MB</span>
          )}
        </div>
      </div>
      <ul className="mt-8 grid grid-cols-3 gap-2.5 text-center text-xs text-cream-300">
        {["Just you", "Face clearly visible", "Recent photo"].map((t) => (
          <li key={t} className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/[0.07] bg-plum-950/40 px-2 py-3">
            <Check size={15} className="text-gold-300" />
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Label({ children, aside }: { children: string; aside?: ReactNode }) {
  return (
    <span className="mb-2 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-cream-500">
      {children}
      {aside && <span className="font-normal normal-case tracking-normal">{aside}</span>}
    </span>
  );
}

function CityField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const q = value.trim().toLowerCase();
  const matches = q ? CITIES.filter((c) => c.toLowerCase().startsWith(q) && c.toLowerCase() !== q).slice(0, 5) : [];
  return (
    <div className="relative">
      <MapPin size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gold-300" />
      <input
        {...NO_AUTOFILL}
        name="sorevya-area"
        value={value}
        onChange={(e) => {
          onChange(e.target.value.slice(0, 60));
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        role="combobox"
        aria-expanded={open && matches.length > 0}
        aria-controls="city-list"
        placeholder="e.g. Manchester"
        className={`${FIELD} h-12 pl-11 pr-4`}
      />
      {open && matches.length > 0 && (
        <ul id="city-list" role="listbox" className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-2xl border border-white/10 bg-plum-850 py-1.5 shadow-2xl">
          {matches.map((c) => (
            <li key={c} role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(c);
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm text-cream-100 hover:bg-white/[0.06]"
              >
                <MapPin size={14} className="text-cream-500" /> {c}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AboutStep({ d, set }: StepProps) {
  const toast = useToast();
  const [writing, setWriting] = useState(false);
  return (
    <div>
      <AuthHeading eyebrow="Last step · Your profile" title="A little about you" body="A short bio gives people something to message you about." />
      <div className="mt-7 space-y-6">
        <label className="block">
          <Label aside={`${d.displayName.length}/30`}>Display name</Label>
          <input
            {...NO_AUTOFILL}
            name="sorevya-display-name"
            value={d.displayName}
            onChange={(e) => set("displayName", e.target.value.slice(0, 30))}
            placeholder="What should people call you?"
            className={`${FIELD} h-12 px-4`}
          />
        </label>
        <div>
          <label className="block">
            <Label aside={`${d.bio.length}/500`}>Bio</Label>
            <textarea
              {...NO_AUTOFILL}
              name="sorevya-bio"
              value={d.bio}
              onChange={(e) => set("bio", e.target.value.slice(0, 500))}
              rows={4}
              placeholder="E.g. Gig-goer, Sunday-roast enthusiast, always planning the next weekend away."
              className={`${FIELD} block resize-none p-4 leading-relaxed sm:text-sm`}
            />
          </label>
          {DEMO && (
            <button
              type="button"
              disabled={writing}
              onClick={async () => {
                setWriting(true);
                try {
                  set("bio", await writeBio(d.interests.length ? d.interests : ["good food", "live music", "weekends away"], "Playful"));
                } catch {
                  toast({ tone: "error", title: "Sorevya AI is busy. Try again." });
                } finally {
                  setWriting(false);
                }
              }}
              className="mt-2.5 flex items-center gap-1.5 text-sm font-semibold text-royal-200 hover:text-royal-100 disabled:opacity-60"
            >
              <Sparkles size={15} className={writing ? "animate-spin" : ""} /> {writing ? "Writing…" : "Help me write it with Sorevya AI"}
            </button>
          )}
        </div>
        <div>
          <Label>Town or city</Label>
          <CityField value={d.city} onChange={(v) => set("city", v)} />
          <span className="mt-2 block text-xs text-cream-500">Only your area is shown, never your exact location.</span>
        </div>
      </div>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm transition-all active:scale-95 ${
        on ? "border-gold-300 bg-gold-300 font-semibold text-plum-950" : "border-white/15 text-cream-100 hover:border-white/30"
      }`}
    >
      {on && <Check size={14} />}
      {children}
    </button>
  );
}

function InterestsStep({ d, set }: StepProps) {
  const toggle = (k: "interests" | "lookingFor", v: string, max: number) => {
    const cur = d[k];
    set(k, cur.includes(v) ? cur.filter((x) => x !== v) : cur.length >= max ? cur : [...cur, v]);
  };
  return (
    <div>
      <AuthHeading eyebrow="Last step · Your profile" title="What are you into?" body="We use this to find people you'll click with. Pick at least 3." />
      <p className="mt-7 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-cream-500">
        Interests <span className={`font-normal normal-case tracking-normal ${d.interests.length >= 3 ? "text-emerald-300" : ""}`}>{d.interests.length}/15</span>
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {allInterests.map((i) => (
          <Chip key={i} on={d.interests.includes(i)} onClick={() => toggle("interests", i, 15)}>
            {i}
          </Chip>
        ))}
      </div>
      <p className="mt-7 text-xs font-bold uppercase tracking-wider text-cream-500">I&apos;m looking for</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {lookingForOptions.map((l) => (
          <Chip key={l} on={d.lookingFor.includes(l)} onClick={() => toggle("lookingFor", l, 5)}>
            {l}
          </Chip>
        ))}
      </div>
    </div>
  );
}

function PromptStep({ d, set }: StepProps) {
  const q = d.prompt?.q ?? promptOptions[0];
  const a = d.prompt?.a ?? "";
  return (
    <div>
      <AuthHeading eyebrow="Last step · Your profile" title="Break the ice" body="Answer one prompt. It's the easiest thing for someone to reply to." />
      <div className="mt-7 flex flex-wrap gap-2">
        {promptOptions.map((p) => (
          <Chip key={p} on={q === p} onClick={() => set("prompt", { q: p, a })}>
            {p}
          </Chip>
        ))}
      </div>
      <div className="mt-6 rounded-3xl border border-gold-300/25 bg-gold-300/[0.05] p-5">
        <p className="font-display text-lg font-semibold text-gold-200">{q}</p>
        <textarea
          {...NO_AUTOFILL}
          name="sorevya-prompt-answer"
          value={a}
          onChange={(e) => set("prompt", { q, a: e.target.value.slice(0, 200) })}
          rows={3}
          placeholder="Your answer…"
          className={`${FIELD} mt-3 block resize-none p-4 leading-relaxed sm:text-sm`}
        />
        <p className="mt-1 text-right text-xs text-cream-500">{a.length}/200</p>
      </div>
    </div>
  );
}
