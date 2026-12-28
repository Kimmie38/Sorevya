"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useCheckout } from "@/components/app/Checkout";
import { AuthHeading } from "@/components/auth/AuthShell";
import { Checkbox, Stepper, SubmitButton } from "@/components/auth/fields";
import { ArrowLeft, ArrowRight, Camera, Check, Crown, Lock, Mail, MapPin, ShieldCheck, Sparkles, Trash, User, Users, X } from "@/components/icons";
import { useToast } from "@/components/ui/Toast";
import { bio as writeBio } from "@/lib/ai";
import { DEMO, HttpError } from "@/lib/api/client";
import { refreshSession } from "@/lib/auth/api";
import { isPremium, type ProfileType } from "@/lib/auth/session";
import { useSession } from "@/lib/auth/useSession";
import { allInterests, lookingForOptions } from "@/lib/mock/data";
import { shrinkPhoto } from "@/lib/onboarding";
import { gbp, PRODUCTS } from "@/lib/platform/payments";
import {
  CONNECTION_TYPES,
  DEFAULT_DETAILS,
  DEFAULT_PRIVACY,
  finishSetup,
  GENDERS,
  LANGUAGES,
  loadDetails,
  ORIENTATIONS,
  RELATIONSHIP_PREFS,
  RELATIONSHIP_STATUSES,
  saveDetails,
  savePrivacy,
  setAccountType,
  uploadProfilePhoto,
  type Details,
  type PrivacyPrefs,
} from "@/lib/platform/setup";
import { createShared, getShared, inviteToShared, MAX_MEMBERS, removeSharedMember, type SharedProfile } from "@/lib/platform/shared";

const CITIES = [
  "Lagos", "Abuja", "Port Harcourt", "Ibadan", "Kano", "Jos", "Enugu", "Benin City", "Kaduna", "Calabar",
  "Accra", "Kumasi", "Nairobi", "Johannesburg", "Cape Town", "Kigali", "Cairo", "Dubai",
  "London", "Manchester", "Birmingham", "Leeds", "Glasgow", "Dublin", "Paris", "Berlin", "Amsterdam",
  "New York", "Houston", "Atlanta", "Toronto", "Los Angeles", "Sydney",
];

/** Inputs here never offer the browser's saved entries (old names, emails, addresses). */
const NO_AUTOFILL = { autoComplete: "off", autoCorrect: "off", "data-lpignore": "true", "data-1p-ignore": "true", "data-form-type": "other" } as const;
const FIELD =
  "w-full rounded-2xl border border-white/10 bg-plum-950/60 text-base text-cream-50 placeholder:text-cream-500/70 transition-colors focus:border-gold-300/60 focus:bg-plum-950/80 focus:outline-none";

type StepId = "account" | "about" | "photo" | "interests" | "meet" | "privacy" | "shared" | "membership";
const TITLES: Record<StepId, string> = {
  account: "Account type",
  about: "About you",
  photo: "Your photo",
  interests: "Interests",
  meet: "Who to meet",
  privacy: "Privacy",
  shared: "Link accounts",
  membership: "Membership",
};

/**
 * Set-up after the email and age checks (registration document, stages 3–9).
 * Account type, display name and city are required; every other step can be skipped and finished later.
 * `?edit=1` reopens it from the profile to change details and preferences.
 */
export function Setup() {
  const router = useRouter();
  const params = useSearchParams();
  const edit = params?.get("edit"); // "1" = details & preferences, "account" = account type & linking
  const editing = !!edit;
  const toast = useToast();
  const session = useSession();
  const [type, setType] = useState<ProfileType>("single");
  const [d, setD] = useState<Details>(DEFAULT_DETAILS);
  const [privacy, setPrivacy] = useState<PrivacyPrefs>(DEFAULT_PRIVACY);
  const [photo, setPhoto] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [i, setI] = useState(0);
  const [dir, setDir] = useState<"in" | "back">("in");
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [ready, setReady] = useState(false);
  const pay = useCheckout(() => done());
  // Live: ask the API for the current state first (the age check may have just finished on another device)
  const [checked, setChecked] = useState(DEMO);
  useEffect(() => {
    if (!DEMO) refreshSession().finally(() => setChecked(true));
  }, []);

  const steps = useMemo<StepId[]>(() => {
    const all: StepId[] =
      edit === "account" ? ["account", "shared"] : editing ? ["about", "interests", "meet", "privacy"] : ["account", "about", "photo", "interests", "meet", "privacy", "shared", "membership"];
    return all.filter((s) => s !== "shared" || type !== "single");
  }, [type, editing, edit]);
  const step = steps[Math.min(i, steps.length - 1)];

  // Set-up comes after the email and age checks.
  useEffect(() => {
    if (session === undefined || !checked) return;
    if (session === null) return router.replace("/register");
    if (!session.emailVerified) return router.replace("/verify-email");
    if (!session.ageVerified) return router.replace("/verify-age");
    if (session.onboarded && !editing) return router.replace("/app");
    if (ready) return;
    setType(session.profileType ?? "single");
    loadDetails()
      .then((r) => {
        setD({ ...r.details, displayName: r.details.displayName || session.firstName || session.displayName });
        setPrivacy(r.privacy);
      })
      .catch(() => setD((x) => ({ ...x, displayName: session.firstName || session.displayName })))
      .finally(() => setReady(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session === undefined, session?.emailVerified, session?.ageVerified, checked]);

  const set = <K extends keyof Details>(k: K, v: Details[K]) => setD((x) => ({ ...x, [k]: v }));

  const go = (n: number) => {
    setDir(n > i ? "in" : "back");
    setI(n);
    setTried(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const done = async () => {
    setBusy(true);
    try {
      if (editing) {
        toast({ tone: "success", title: "Saved", body: "Your details and preferences are up to date." });
        return router.push("/app/profile");
      }
      await finishSetup();
      router.push("/welcome");
    } catch (e) {
      toast({ tone: "error", title: e instanceof HttpError ? e.message : "Couldn't finish. Try again." });
      setBusy(false);
    }
  };

  /** Save what this step changed, then move on. */
  const next = async () => {
    setTried(true);
    if (step === "about" && (d.displayName.trim().length < 2 || !d.city.trim())) return;
    setBusy(true);
    try {
      if (step === "account") await setAccountType(type);
      if (step === "about" || step === "interests" || step === "meet") await saveDetails(d);
      if (step === "photo" && blob && photo) await uploadProfilePhoto(blob, photo);
      if (step === "privacy") await savePrivacy(privacy);
      if (i >= steps.length - 1) return done();
      go(i + 1);
    } catch (e) {
      toast({ tone: "error", title: e instanceof HttpError ? e.message : "Couldn't save. Try again." });
    } finally {
      setBusy(false);
    }
  };

  const required = step === "account" || step === "about";
  const empty =
    (step === "photo" && !photo) ||
    (step === "interests" && !d.interests.length && !d.lookingFor.length) ||
    (step === "meet" && !d.connectionTypes.length && !d.orientation && !d.relationshipPrefs.length);

  if (!ready || !step)
    return (
      <div className="flex min-h-[30rem] items-center justify-center">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-gold-300 border-r-transparent" />
      </div>
    );

  return (
    <div>
      <div className="mb-7 flex items-start gap-4">
        <div className="flex-1">
          <Stepper steps={steps.map((s) => TITLES[s])} current={i} />
        </div>
        {!required && step !== "membership" && (
          <button type="button" onClick={() => (i >= steps.length - 1 ? done() : go(i + 1))} disabled={busy} className="-mt-0.5 shrink-0 text-xs font-semibold text-cream-300 hover:text-gold-200">
            Skip
          </button>
        )}
      </div>

      <div key={step} className={`min-h-[25rem] ${dir === "in" ? "animate-step-in" : "animate-step-back"}`}>
        {step === "account" && <AccountStep type={type} setType={setType} />}
        {step === "about" && <AboutStep d={d} set={set} tried={tried} />}
        {step === "photo" && <PhotoStep photo={photo} setPhoto={setPhoto} setBlob={setBlob} />}
        {step === "interests" && <InterestsStep d={d} set={set} />}
        {step === "meet" && <MeetStep d={d} set={set} />}
        {step === "privacy" && <PrivacyStep p={privacy} setP={setPrivacy} />}
        {step === "shared" && <SharedStep kind={type === "group" ? "group" : "couple"} />}
        {step === "membership" && (
          <MembershipStep
            type={type}
            linked={!!session?.shared}
            premium={isPremium(session)}
            busy={pay.busy}
            onFree={done}
            onBuy={(p) => pay.buy(p, undefined, () => finishSetup())}
          />
        )}
      </div>

      {step !== "membership" && (
        <div className="mt-8 flex items-center gap-3">
          {i > 0 && (
            <button
              type="button"
              onClick={() => go(i - 1)}
              aria-label="Back"
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-white/15 text-cream-100 transition-colors hover:border-gold-300/50"
            >
              <ArrowLeft size={20} />
            </button>
          )}
          <div className="flex-1">
            <SubmitButton type="button" onClick={next} state={busy ? "loading" : "idle"}>
              {i === steps.length - 1 ? (
                <>
                  {editing ? "Save" : "Finish"} <Check size={18} />
                </>
              ) : empty ? (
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
      )}
      {step === "membership" && i > 0 && (
        <button type="button" onClick={() => go(i - 1)} className="mt-6 flex items-center gap-1.5 text-sm font-semibold text-cream-300 hover:text-cream-50">
          <ArrowLeft size={15} /> Back
        </button>
      )}
      <p className="mt-4 text-center text-xs leading-relaxed text-cream-500">
        {required ? "This step is required." : "Optional. You can add or change it later in your profile."}
      </p>
      {pay.modal}
    </div>
  );
}

// ---------------------------------------------------------------- steps

function AccountStep({ type, setType }: { type: ProfileType; setType: (t: ProfileType) => void }) {
  const options: { id: ProfileType; title: string; body: string; icon: ReactNode }[] = [
    { id: "single", title: "Single", body: "Just me.", icon: <User size={22} /> },
    { id: "couple", title: "Couple", body: "Two people, each with their own verified account, sharing one profile.", icon: <Users size={22} /> },
    { id: "group", title: "Group", body: "Up to six people, each verified, sharing one group profile.", icon: <Users size={22} /> },
  ];
  return (
    <div>
      <AuthHeading eyebrow="Welcome to Sorevya" title="How are you joining?" body="Couples and groups link individual accounts: everyone signs up and verifies their own age." />
      <div className="mt-7 space-y-3">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={type === o.id}
            onClick={() => setType(o.id)}
            className={`flex w-full items-center gap-4 rounded-3xl border p-4 text-left transition-all ${
              type === o.id ? "border-gold-300 bg-gold-300/[0.08] shadow-[0_0_24px_-6px_rgba(252,180,12,0.5)]" : "border-white/10 bg-plum-950/40 hover:border-white/25"
            }`}
          >
            <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${type === o.id ? "bg-gradient-gold text-plum-950" : "bg-plum-800 text-gold-300"}`}>{o.icon}</span>
            <span className="flex-1">
              <span className="block font-semibold text-cream-50">{o.title}</span>
              <span className="mt-0.5 block text-sm leading-snug text-cream-300">{o.body}</span>
            </span>
            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${type === o.id ? "border-gold-300 bg-gold-300 text-plum-950" : "border-white/25"}`}>
              {type === o.id && <Check size={14} />}
            </span>
          </button>
        ))}
      </div>
      <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-cream-500">
        <ShieldCheck size={15} className="mt-px shrink-0 text-gold-300" />
        Nobody can create a profile with another adult&apos;s identity or photos. Partners join by invite and say yes themselves.
      </p>
    </div>
  );
}

function Select({ value, onChange, options, placeholder }: { value: string | null; onChange: (v: string | null) => void; options: readonly (readonly [string, string])[]; placeholder: string }) {
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} className={`${FIELD} h-12 appearance-none px-4 [color-scheme:dark]`}>
      <option value="">{placeholder}</option>
      {options.map(([k, v]) => (
        <option key={k} value={k} className="bg-plum-900">
          {v}
        </option>
      ))}
    </select>
  );
}

type StepProps = { d: Details; set: <K extends keyof Details>(k: K, v: Details[K]) => void };

function AboutStep({ d, set, tried }: StepProps & { tried: boolean }) {
  const toast = useToast();
  const [writing, setWriting] = useState(false);
  const nameErr = tried && d.displayName.trim().length < 2;
  const cityErr = tried && !d.city.trim();
  return (
    <div>
      <AuthHeading eyebrow="Your profile" title="A little about you" body="Display name and city are required. The rest is up to you." />
      <div className="mt-7 space-y-5">
        <label className="block">
          <Label aside={`${d.displayName.length}/30`}>Display name *</Label>
          <input
            {...NO_AUTOFILL}
            name="sorevya-display-name"
            value={d.displayName}
            onChange={(e) => set("displayName", e.target.value.slice(0, 30))}
            placeholder="What should people call you?"
            aria-invalid={nameErr}
            className={`${FIELD} h-12 px-4 ${nameErr ? "border-heart-500" : ""}`}
          />
          {nameErr && <span className="mt-1.5 block text-xs text-heart-400">Add a display name (2+ characters).</span>}
        </label>
        <div>
          <Label>City or town *</Label>
          <CityField value={d.city} onChange={(v) => set("city", v)} />
          <span className={`mt-2 block text-xs ${cityErr ? "text-heart-400" : "text-cream-500"}`}>
            {cityErr ? "Add your city or town." : "Only your area is shown, never your exact location."}
          </span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <Label>Gender</Label>
            <Select value={d.gender} onChange={(v) => set("gender", v)} options={GENDERS} placeholder="Choose (optional)" />
          </label>
          <label className="block">
            <Label>Relationship status</Label>
            <Select value={d.relationshipStatus} onChange={(v) => set("relationshipStatus", v)} options={RELATIONSHIP_STATUSES} placeholder="Choose (optional)" />
          </label>
        </div>
        <div>
          <Label aside={`${d.languages.length}/10`}>Languages</Label>
          <div className="flex flex-wrap gap-2">
            {LANGUAGES.slice(0, 14).map((l) => (
              <Chip key={l} on={d.languages.includes(l)} onClick={() => set("languages", d.languages.includes(l) ? d.languages.filter((x) => x !== l) : d.languages.length >= 10 ? d.languages : [...d.languages, l])}>
                {l}
              </Chip>
            ))}
          </div>
        </div>
        <div>
          <label className="block">
            <Label aside={`${d.bio.length}/500`}>Short bio</Label>
            <textarea
              {...NO_AUTOFILL}
              name="sorevya-bio"
              value={d.bio}
              onChange={(e) => set("bio", e.target.value.slice(0, 500))}
              rows={3}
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
      </div>
    </div>
  );
}

function InterestsStep({ d, set }: StepProps) {
  const toggle = (k: "interests" | "lookingFor", v: string, max: number) => {
    const cur = d[k];
    set(k, cur.includes(v) ? cur.filter((x) => x !== v) : cur.length >= max ? cur : [...cur, v]);
  };
  return (
    <div>
      <AuthHeading eyebrow="Your profile · optional" title="What are you into?" body="Sorevya AI uses this to suggest people you'll click with." />
      <p className="mt-7 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-cream-500">
        Interests <span className={`font-normal normal-case tracking-normal ${d.interests.length >= 3 ? "text-emerald-300" : ""}`}>{d.interests.length}/15</span>
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {allInterests.map((x) => (
          <Chip key={x} on={d.interests.includes(x)} onClick={() => toggle("interests", x, 15)}>
            {x}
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

function MeetStep({ d, set }: StepProps) {
  const toggle = <K extends "connectionTypes" | "relationshipPrefs">(k: K, v: string) => set(k, (d[k].includes(v) ? d[k].filter((x) => x !== v) : [...d[k], v]) as Details[K]);
  const meet = (["singles", "couples", "groups"] as const).map((m) => [m, m[0].toUpperCase() + m.slice(1)] as const);
  return (
    <div>
      <AuthHeading eyebrow="Connection preferences" title="Who would you like to meet?" body="Sorevya AI suggests people within your distance (up to 100 km) who'd like to meet you too." />
      <div className="mt-7 space-y-6">
        <div>
          <Label>Interested in meeting *</Label>
          <div className="flex flex-wrap gap-2">
            {meet.map(([k, v]) => (
              <Chip
                key={k}
                on={d.interestedIn.includes(k)}
                onClick={() => {
                  const next = d.interestedIn.includes(k) ? d.interestedIn.filter((x) => x !== k) : [...d.interestedIn, k];
                  if (next.length) set("interestedIn", next);
                }}
              >
                {v}
              </Chip>
            ))}
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <Label aside={`${d.ageMin}–${d.ageMax === 60 ? "60+" : d.ageMax}`}>Age range</Label>
            <div className="flex items-center gap-2">
              <AgePick value={d.ageMin} onChange={(v) => set("ageMin", Math.min(v, d.ageMax))} />
              <span className="text-cream-500">to</span>
              <AgePick value={d.ageMax} onChange={(v) => set("ageMax", Math.max(v, d.ageMin))} />
            </div>
          </div>
          <div>
            <Label aside={`${d.maxKm} km`}>Distance</Label>
            <input type="range" min={5} max={100} step={5} value={d.maxKm} onChange={(e) => set("maxKm", Number(e.target.value))} className="mt-3 w-full accent-gold-300" aria-label="Maximum distance in kilometres" />
          </div>
        </div>
        <div>
          <Label>Type of connection</Label>
          <div className="flex flex-wrap gap-2">
            {CONNECTION_TYPES.map((c) => (
              <Chip key={c} on={d.connectionTypes.includes(c)} onClick={() => toggle("connectionTypes", c)}>
                {c}
              </Chip>
            ))}
          </div>
        </div>
        <div>
          <Label>Relationship preferences</Label>
          <div className="flex flex-wrap gap-2">
            {RELATIONSHIP_PREFS.map((c) => (
              <Chip key={c} on={d.relationshipPrefs.includes(c)} onClick={() => toggle("relationshipPrefs", c)}>
                {c}
              </Chip>
            ))}
          </div>
        </div>

        {/* Special-category data under data protection law (e.g. UK/EU GDPR, Nigeria's NDPA): optional, explicit consent, can be withdrawn any time */}
        <div className="rounded-3xl border border-royal-300/25 bg-royal-500/[0.07] p-4 sm:p-5">
          <p className="flex items-center gap-2 text-sm font-semibold text-cream-50">
            <Lock size={15} className="text-royal-200" /> Sexual orientation <span className="text-xs font-normal text-cream-500">(optional)</span>
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-cream-300">
            Sharing it helps Sorevya AI suggest people you&apos;re more likely to match with. It&apos;s sensitive information: it&apos;s only saved with your consent, hidden from your
            profile unless you choose to show it, and deleted if you withdraw consent.
          </p>
          <div className="mt-3">
            <Checkbox checked={d.orientationConsent} onChange={(v) => setOrientationConsent(v)}>
              <span className="text-xs leading-relaxed">I consent to Sorevya using my sexual orientation to suggest matches.</span>
            </Checkbox>
          </div>
          {d.orientationConsent && (
            <div className="mt-3 animate-fade-up space-y-3">
              <Select value={d.orientation} onChange={(v) => set("orientation", v)} options={ORIENTATIONS} placeholder="Choose your orientation" />
              <Checkbox checked={d.showOrientation} onChange={(v) => set("showOrientation", v)}>
                <span className="text-xs">Show it on my profile</span>
              </Checkbox>
            </div>
          )}
        </div>
      </div>
    </div>
  );
  function setOrientationConsent(v: boolean) {
    set("orientationConsent", v);
    if (!v) {
      set("orientation", null);
      set("showOrientation", false);
    }
  }
}

function AgePick({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(Number(e.target.value))} className={`${FIELD} h-11 flex-1 appearance-none px-4 text-center [color-scheme:dark]`} aria-label="Age">
      {Array.from({ length: 43 }, (_, k) => 18 + k).map((a) => (
        <option key={a} value={a} className="bg-plum-900">
          {a === 60 ? "60+" : a}
        </option>
      ))}
    </select>
  );
}

function Toggle({ on, onChange, title, body }: { on: boolean; onChange: (v: boolean) => void; title: string; body?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center gap-4 py-3 text-left">
      <span className="flex-1">
        <span className="block text-sm font-semibold text-cream-50">{title}</span>
        {body && <span className="mt-0.5 block text-xs leading-snug text-cream-500">{body}</span>}
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-gold-300" : "bg-white/15"}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-plum-950 transition-all ${on ? "left-6" : "left-1"}`} />
      </span>
    </button>
  );
}

function Segment<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="flex rounded-full border border-white/10 bg-plum-950/50 p-1">
      {options.map(([k, v]) => (
        <button
          key={k}
          type="button"
          aria-pressed={value === k}
          onClick={() => onChange(k)}
          className={`flex-1 rounded-full px-2 py-2 text-xs font-semibold transition-all sm:text-sm ${value === k ? "bg-gradient-gold text-plum-950" : "text-cream-300 hover:text-cream-50"}`}
        >
          {v}
        </button>
      ))}
    </div>
  );
}

function PrivacyStep({ p, setP }: { p: PrivacyPrefs; setP: (p: PrivacyPrefs) => void }) {
  const set = <K extends keyof PrivacyPrefs>(k: K, v: PrivacyPrefs[K]) => setP({ ...p, [k]: v });
  return (
    <div>
      <AuthHeading eyebrow="Privacy & safety" title="Your privacy, your rules" body="We've picked privacy-friendly defaults. Blocking and reporting are always available." />
      <div className="mt-7 space-y-5">
        <div>
          <Label>Who can see my profile</Label>
          <Segment value={p.visibility} onChange={(v) => set("visibility", v)} options={[["everyone", "Everyone"], ["members", "Members"], ["restricted", "Restricted"]]} />
          <p className="mt-2 text-xs text-cream-500">
            {p.visibility === "restricted" ? "Only people you've matched or chatted with." : p.visibility === "members" ? "Verified, signed-in members only." : "Any verified member, plus profile previews."}
          </p>
        </div>
        <div>
          <Label>Who can message me</Label>
          <Segment value={p.whoCanMessage} onChange={(v) => set("whoCanMessage", v)} options={[["verified", "Everyone verified"], ["connections", "Mutual connections"]]} />
          <p className="mt-2 text-xs text-cream-500">Only members who live in your country can chat with you.</p>
        </div>
        <div className="divide-y divide-white/[0.06] rounded-3xl border border-white/10 bg-plum-950/40 px-4">
          <Toggle on={p.location === "approximate"} onChange={(v) => set("location", v ? "approximate" : "area")} title="Show approximate location only" body="Distances are rounded to the nearest 5 miles." />
          <Toggle on={p.showOnline} onChange={(v) => set("showOnline", v)} title="Show when I'm online" />
          <Toggle on={p.showInSearch} onChange={(v) => set("showInSearch", v)} title="Show my profile in search" body="Off: people only find you through matches." />
        </div>
        <div>
          <Label>Notifications</Label>
          <div className="divide-y divide-white/[0.06] rounded-3xl border border-white/10 bg-plum-950/40 px-4">
            <Toggle on={p.notifyEmail} onChange={(v) => set("notifyEmail", v)} title="Email" />
            <Toggle on={p.notifyInApp} onChange={(v) => set("notifyInApp", v)} title="In-app" />
            <Toggle on={p.notifyPush} onChange={(v) => set("notifyPush", v)} title="Push" body="Discreet by default: no names or message text on your lock screen." />
          </div>
        </div>
      </div>
    </div>
  );
}

function SharedStep({ kind }: { kind: "couple" | "group" }) {
  const toast = useToast();
  const [profile, setProfile] = useState<SharedProfile | null | undefined>(undefined);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getShared().then(setProfile, () => setProfile(null));
    const onChange = () => getShared().then(setProfile, () => {});
    window.addEventListener("sorevya:platform", onChange);
    return () => window.removeEventListener("sorevya:platform", onChange);
  }, []);

  const run = async (fn: () => Promise<SharedProfile | null>, ok?: string) => {
    setBusy(true);
    try {
      setProfile(await fn());
      if (ok) toast({ tone: "success", title: ok });
    } catch (e) {
      toast({ tone: "error", title: e instanceof HttpError ? e.message : "Something went wrong. Try again." });
    } finally {
      setBusy(false);
    }
  };

  const max = MAX_MEMBERS[kind];
  return (
    <div>
      <AuthHeading
        eyebrow={kind === "couple" ? "Couple profile" : "Group profile"}
        title={kind === "couple" ? "Link your partner" : "Link your group"}
        body="Each person signs up and passes the age check with their own account, then accepts your invite. You can do this later too."
      />
      {profile === undefined ? (
        <div className="mt-10 flex justify-center">
          <span className="h-7 w-7 animate-spin rounded-full border-2 border-gold-300 border-r-transparent" />
        </div>
      ) : !profile ? (
        <div className="mt-7 space-y-4">
          <label className="block">
            <Label aside={`${name.length}/40`}>Shared profile name *</Label>
            <input {...NO_AUTOFILL} value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} placeholder={kind === "couple" ? "e.g. Sam & Alex" : "e.g. The Saturday Crew"} className={`${FIELD} h-12 px-4`} />
          </label>
          <label className="block">
            <Label aside={`${description.length}/500`}>Description</Label>
            <textarea {...NO_AUTOFILL} value={description} onChange={(e) => setDescription(e.target.value.slice(0, 500))} rows={3} placeholder="A line or two about you" className={`${FIELD} block resize-none p-4 sm:text-sm`} />
          </label>
          <button
            type="button"
            disabled={busy || name.trim().length < 2}
            onClick={() => run(() => createShared(kind, name.trim(), description.trim()), "Shared profile created")}
            className="bg-gradient-gold h-12 w-full rounded-full font-bold text-plum-950 disabled:opacity-50"
          >
            Create shared profile
          </button>
        </div>
      ) : (
        <div className="mt-7">
          <div className="rounded-3xl border border-gold-300/30 bg-gold-300/[0.05] p-4">
            <p className="font-display text-lg font-semibold text-gold-200">{profile.name}</p>
            {profile.description && <p className="mt-1 text-sm text-cream-300">{profile.description}</p>}
            <ul className="mt-4 space-y-2">
              {profile.members.map((m) => (
                <li key={m.id} className="flex items-center gap-3 rounded-2xl bg-plum-950/50 px-3 py-2.5">
                  <span className="bg-gradient-gold flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-plum-950">{(m.name ?? m.email ?? "?").charAt(0).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-cream-50">{m.name ?? m.email}</span>
                    <span className={`block text-xs ${m.status === "active" ? "text-emerald-300" : "text-cream-500"}`}>
                      {m.role === "owner" ? "You · verified" : m.status === "active" ? "Joined · verified" : "Invite sent · waiting for them to join and verify"}
                    </span>
                  </span>
                  {m.role !== "owner" && (
                    <button type="button" onClick={() => run(() => removeSharedMember(m.id))} aria-label="Remove" className="rounded-full p-2 text-cream-500 hover:bg-white/5 hover:text-heart-400">
                      <Trash size={15} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
          {profile.members.length < max && (
            <form
              className="mt-4 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) return toast({ tone: "error", title: "Enter a valid email address" });
                run(() => inviteToShared(email.trim().toLowerCase()), "Invite sent").then(() => setEmail(""));
              }}
            >
              <span className="relative flex-1">
                <Mail size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gold-300" />
                <input {...NO_AUTOFILL} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={kind === "couple" ? "Your partner's email" : "A member's email"} className={`${FIELD} h-12 pl-11 pr-4`} />
              </span>
              <button type="submit" disabled={busy} className="bg-gradient-gold h-12 shrink-0 rounded-full px-5 text-sm font-bold text-plum-950 disabled:opacity-50">
                Invite
              </button>
            </form>
          )}
          <p className="mt-3 text-xs text-cream-500">
            {profile.members.length}/{max} people · they&apos;ll get an email with a link to join.
          </p>
        </div>
      )}
    </div>
  );
}

function MembershipStep({
  type,
  linked,
  premium,
  busy,
  onFree,
  onBuy,
}: {
  type: ProfileType;
  linked: boolean;
  premium: boolean;
  busy: string | null;
  onFree: () => void;
  onBuy: (p: "premium" | "premium_shared") => void;
}) {
  const shared = type !== "single";
  const plans = [
    { id: "free" as const, name: "Free", price: "£0", perks: ["Profile, matching & messages", "3 searches a day", "Communities and the Board", "3 Sorevya AI uses a day"] },
    { id: "premium" as const, name: "Individual Premium", price: gbp(PRODUCTS.premium.pence), perks: ["Unlimited searches", "See who likes you", "Incognito mode", "Unlimited Sorevya AI", "Up to 10 ads and 5 communities"] },
    { id: "premium_shared" as const, name: "Couple / Group Premium", price: gbp(PRODUCTS.premium_shared.pence), perks: ["Everything in Premium", "For every linked member", "One subscription for all"] },
  ].filter((p) => p.id !== "premium_shared" || shared);
  return (
    <div>
      <AuthHeading eyebrow="Membership · optional" title="Choose your plan" body="Start free and upgrade any time. Payments are handled securely by our payment provider; we never store card details." />
      {premium && <p className="mt-6 rounded-2xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200">You already have Premium. 🎉</p>}
      <div className="mt-6 space-y-3">
        {plans.map((p) => (
          <div key={p.id} className={`rounded-3xl border p-5 ${p.id === "free" ? "border-white/10 bg-plum-950/40" : "border-gold-300/40 bg-gradient-to-br from-gold-300/[0.09] to-royal-500/[0.08]"}`}>
            <div className="flex items-start justify-between gap-3">
              <p className="flex items-center gap-2 font-semibold text-cream-50">
                {p.id !== "free" && <Crown size={17} className="text-gold-300" />} {p.name}
              </p>
              <p className="font-display text-xl font-bold text-gold-200">
                {p.price}
                {p.id !== "free" && <span className="text-xs font-normal text-cream-500">/month</span>}
              </p>
            </div>
            <ul className="mt-3 grid gap-1.5 text-sm text-cream-300 sm:grid-cols-2">
              {p.perks.map((x) => (
                <li key={x} className="flex items-center gap-2">
                  <Check size={14} className="shrink-0 text-gold-300" /> {x}
                </li>
              ))}
            </ul>
            {p.id === "free" ? (
              <button type="button" onClick={onFree} className="mt-4 h-11 w-full rounded-full border border-white/20 text-sm font-bold text-cream-50 hover:border-gold-300/60">
                Continue free
              </button>
            ) : (
              <button
                type="button"
                disabled={premium || !!busy || (p.id === "premium_shared" && !linked)}
                onClick={() => onBuy(p.id)}
                className="bg-gradient-gold mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-bold text-plum-950 disabled:opacity-50"
              >
                {busy === p.id ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-plum-950 border-r-transparent" /> : <Lock size={14} />}
                {p.id === "premium_shared" && !linked ? "Link your accounts first" : `Get ${p.name}`}
              </button>
            )}
          </div>
        ))}
      </div>
      <p className="mt-4 text-center text-xs text-cream-500">
        Cancel any time. See <Link href="/membership" className="text-gold-300 hover:underline">what&apos;s included</Link>.
      </p>
    </div>
  );
}

function PhotoStep({ photo, setPhoto, setBlob }: { photo: string | null; setPhoto: (p: string | null) => void; setBlob: (b: Blob | null) => void }) {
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
      setPhoto(dataUrl);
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
      <AuthHeading eyebrow="Your profile · optional" title="Add your best photo" body="Profiles with a clear face photo get far more matches. No nudity anywhere on Sorevya." />
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      <div className="mt-8 flex flex-col items-center">
        {/* One circle, one camera: centred when empty, a small badge once a photo is in */}
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={busy}
          aria-label={photo ? "Change photo" : "Add a photo"}
          className="group relative block h-52 w-52 shrink-0 rounded-full p-[3px] shadow-[0_24px_70px_-24px_rgba(252,156,12,0.6)] transition-transform duration-300 hover:scale-[1.02] focus-visible:rounded-full sm:h-56 sm:w-56"
          style={{ background: "conic-gradient(from 0deg, #fce454, #c026d3, #fc9c0c, #fce454)" }}
        >
          <span className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-plum-900">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="Your profile photo" className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <span className="flex flex-col items-center justify-center gap-3 text-center">
                <Camera size={48} strokeWidth={1.8} className={`text-gold-300 transition-transform group-hover:scale-110 ${busy ? "animate-pulse" : ""}`} />
                <span className="text-base font-semibold text-cream-50">{busy ? "Loading…" : "Add photo"}</span>
              </span>
            )}
          </span>
          {photo && (
            <span className="bg-gradient-gold absolute bottom-2 right-2 flex h-12 w-12 items-center justify-center rounded-full border-4 border-plum-950 text-plum-950 shadow-xl">
              <Camera size={20} strokeWidth={2.2} />
            </span>
          )}
        </button>

        <div className="mt-5 flex min-h-6 items-center justify-center gap-4 text-sm font-semibold">
          {photo ? (
            <>
              <button type="button" onClick={() => input.current?.click()} className="text-gold-300 hover:text-gold-200">
                Change photo
              </button>
              <span className="h-4 w-px bg-white/15" aria-hidden="true" />
              <button
                type="button"
                onClick={() => {
                  setPhoto(null);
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

