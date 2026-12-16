"use client";

import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
  type ClipboardEvent,
  type ComponentType,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type SVGProps,
} from "react";
import { passwordRules, passwordStrength } from "@/lib/auth/validation";
import { AlertTriangle, Check, Eye, EyeOff, Lock } from "../icons";

type IconType = ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  icon?: IconType;
  error?: string | null;
  valid?: boolean;
  hint?: ReactNode;
  trailing?: ReactNode;
};

/** Input with a floating label, leading icon, live valid tick and animated error. */
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, icon: Icon, error, valid, hint, trailing, className = "", id, ...props },
  ref,
) {
  const auto = useId();
  const inputId = id ?? auto;
  const msgId = `${inputId}-msg`;

  return (
    <div className={className}>
      <div
        className={`group relative rounded-2xl border bg-plum-950/60 transition-all duration-300 focus-within:bg-plum-950/90 ${
          error
            ? "animate-shake border-heart-500/70 shadow-[0_0_0_4px_rgba(248,12,35,0.12)]"
            : "border-white/10 focus-within:border-gold-300/70 focus-within:shadow-[0_0_0_4px_rgba(252,204,12,0.12)] hover:border-white/20"
        }`}
      >
        {Icon && (
          <Icon
            size={19}
            className={`pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 transition-colors ${
              error ? "text-heart-400" : "text-cream-500 group-focus-within:text-gold-300"
            }`}
          />
        )}
        <input
          ref={ref}
          id={inputId}
          placeholder=" "
          aria-invalid={!!error}
          aria-describedby={error || hint ? msgId : undefined}
          className={`peer w-full bg-transparent pb-2.5 pt-6 text-[15px] text-cream-50 outline-none [color-scheme:dark] placeholder:text-transparent ${
            Icon ? "pl-12" : "pl-4"
          } ${trailing || valid ? "pr-12" : "pr-4"}`}
          {...props}
        />
        <label
          htmlFor={inputId}
          className={`pointer-events-none absolute top-1/2 origin-left -translate-y-[115%] text-[11px] font-semibold uppercase tracking-wider text-cream-500 transition-all duration-200 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:text-[15px] peer-placeholder-shown:font-normal peer-placeholder-shown:normal-case peer-placeholder-shown:tracking-normal peer-focus:-translate-y-[115%] peer-focus:text-[11px] peer-focus:font-semibold peer-focus:uppercase peer-focus:tracking-wider peer-focus:text-gold-300 ${
            Icon ? "left-12" : "left-4"
          }`}
        >
          {label}
        </label>
        <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1">
          {valid && !error && (
            <span className="flex h-6 w-6 animate-pop items-center justify-center rounded-full bg-gold-300/15 text-gold-300">
              <Check size={14} />
            </span>
          )}
          {trailing}
        </div>
      </div>
      {(error || hint) && (
        <p id={msgId} className={`mt-2 flex items-start gap-1.5 px-1 text-xs leading-relaxed ${error ? "text-heart-400" : "text-cream-500"}`}>
          {error && <AlertTriangle size={14} className="mt-px shrink-0" />}
          <span>{error ?? hint}</span>
        </p>
      )}
    </div>
  );
});

type PasswordFieldProps = Omit<TextFieldProps, "type" | "trailing" | "icon"> & { showStrength?: boolean };

/** Password input with show/hide, Caps Lock warning and optional strength meter + rules. */
export function PasswordField({ showStrength = false, value, onKeyUp, ...props }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const [caps, setCaps] = useState(false);
  const pw = String(value ?? "");
  const { score, label } = passwordStrength(pw);

  return (
    <div>
      <TextField
        {...props}
        value={value}
        icon={Lock}
        type={visible ? "text" : "password"}
        onKeyUp={(e) => {
          setCaps(e.getModifierState?.("CapsLock") ?? false);
          onKeyUp?.(e);
        }}
        trailing={
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Hide password" : "Show password"}
            aria-pressed={visible}
            className="flex h-9 w-9 items-center justify-center rounded-full text-cream-500 transition-colors hover:bg-white/5 hover:text-cream-50"
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        }
      />
      {caps && (
        <p className="mt-2 flex animate-fade-up items-center gap-1.5 px-1 text-xs font-semibold text-gold-200">
          <AlertTriangle size={14} /> Caps Lock is on
        </p>
      )}

      {showStrength && pw.length > 0 && (
        <div className="mt-3 animate-fade-up px-1">
          <div className="flex items-center gap-3">
            <div className="grid flex-1 grid-cols-4 gap-1.5" aria-hidden="true">
              {[1, 2, 3, 4].map((n) => (
                <span key={n} className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <span
                    className={`block h-full rounded-full transition-all duration-500 ${
                      n <= score
                        ? score === 1
                          ? "w-full bg-heart-500"
                          : score === 2
                            ? "w-full bg-ember-500"
                            : score === 3
                              ? "w-full bg-gold-300"
                              : "w-full bg-gradient-to-r from-gold-300 to-emerald-400"
                        : "w-0"
                    }`}
                  />
                </span>
              ))}
            </div>
            <span
              aria-live="polite"
              className={`w-14 text-right text-xs font-bold ${
                score <= 1 ? "text-heart-400" : score === 2 ? "text-ember-500" : score === 3 ? "text-gold-300" : "text-emerald-400"
              }`}
            >
              {label}
            </span>
          </div>
          <ul className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {passwordRules.map((r) => {
              const ok = r.test(pw);
              return (
                <li key={r.id} className={`flex items-center gap-2 text-xs transition-colors duration-300 ${ok ? "text-cream-100" : "text-cream-500"}`}>
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded-full transition-all duration-300 ${
                      ok ? "scale-100 bg-gold-300 text-plum-950" : "scale-90 border border-white/20"
                    }`}
                  >
                    {ok && <Check size={11} />}
                  </span>
                  {r.label}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Animated checkbox with a rich label. */
export function Checkbox({
  checked,
  onChange,
  children,
  error,
  id,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
  error?: boolean;
  id?: string;
}) {
  const auto = useId();
  const cid = id ?? auto;
  return (
    <label htmlFor={cid} className="group flex cursor-pointer items-start gap-3">
      <input id={cid} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all duration-300 peer-focus-visible:ring-2 peer-focus-visible:ring-gold-300 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-plum-900 ${
          checked
            ? "scale-100 border-gold-300 bg-gold-300 text-plum-950"
            : error
              ? "animate-shake border-heart-500"
              : "border-white/25 group-hover:border-gold-300/60"
        }`}
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={3}>
          {checked && <path d="m5 12.5 4.5 4.5L19 7.5" strokeDasharray="60" className="animate-draw" />}
        </svg>
      </span>
      <span className="text-sm leading-relaxed text-cream-300">{children}</span>
    </label>
  );
}

/** Primary button with loading spinner and success state. */
export function SubmitButton({
  children,
  state = "idle",
  disabled,
  variant = "gold",
  type = "submit",
  onClick,
  className = "",
}: {
  children: ReactNode;
  state?: "idle" | "loading" | "success";
  disabled?: boolean;
  variant?: "gold" | "royal" | "ghost";
  type?: "submit" | "button";
  onClick?: () => void;
  className?: string;
}) {
  const styles = {
    gold: "bg-gradient-gold text-plum-950 shadow-[0_14px_40px_-12px_rgba(252,156,12,0.7)]",
    royal: "bg-gradient-royal text-cream-50 shadow-[0_14px_40px_-12px_rgba(156,12,180,0.8)]",
    ghost: "border border-white/15 text-cream-100 hover:border-gold-300/50",
  }[variant];
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || state !== "idle"}
      aria-busy={state === "loading"}
      className={`btn-shine relative flex h-14 w-full items-center justify-center gap-2 rounded-full text-[15px] font-bold transition-all duration-300 enabled:hover:-translate-y-0.5 disabled:cursor-not-allowed ${
        disabled && state === "idle" ? "opacity-50" : ""
      } ${styles} ${className}`}
    >
      {state === "loading" && (
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-r-transparent" aria-label="Loading" />
      )}
      {state === "success" && (
        <span className="flex h-6 w-6 animate-pop items-center justify-center rounded-full bg-plum-950/15">
          <Check size={16} />
        </span>
      )}
      {state === "idle" && children}
    </button>
  );
}

/** Six-box one-time code input with auto-advance, paste and backspace handling. */
export function OtpInput({
  length = 6,
  value,
  onChange,
  onComplete,
  error,
  success,
  disabled,
}: {
  length?: number;
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  error?: boolean;
  success?: boolean;
  disabled?: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  // After a wrong code, put the cursor back in the first box
  useEffect(() => {
    if (error) refs.current[0]?.focus();
  }, [error]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  const set = (next: string) => {
    const clean = next.replace(/\D/g, "").slice(0, length);
    onChange(clean);
    if (clean.length === length) onComplete?.(clean);
    return clean;
  };

  const onKey = (i: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      if (digits[i]) set(value.slice(0, i) + value.slice(i + 1));
      else if (i > 0) {
        set(value.slice(0, i - 1) + value.slice(i));
        refs.current[i - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
    else if (e.key === "ArrowRight" && i < length - 1) refs.current[i + 1]?.focus();
  };

  const onInput = (i: number) => (v: string) => {
    const d = v.replace(/\D/g, "");
    if (!d) return;
    if (d.length > 1) {
      const clean = set(value.slice(0, i) + d);
      refs.current[Math.min(clean.length, length - 1)]?.focus();
      return;
    }
    const next = (value.slice(0, i) + d + value.slice(i + 1)).slice(0, length);
    set(next);
    if (i < length - 1) refs.current[i + 1]?.focus();
  };

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const clean = set(e.clipboardData.getData("text"));
    refs.current[Math.min(clean.length, length - 1)]?.focus();
  };

  return (
    <div className={`flex justify-center gap-1.5 min-[360px]:gap-2 sm:gap-3 ${error ? "animate-shake" : ""}`} role="group" aria-label="Verification code">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={d}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={length}
          aria-label={`Digit ${i + 1}`}
          onChange={(e) => onInput(i)(e.target.value)}
          onKeyDown={onKey(i)}
          onPaste={onPaste}
          onFocus={(e) => e.target.select()}
          className={`h-14 w-0 min-w-0 flex-1 max-w-[3.25rem] rounded-2xl border bg-plum-950/60 text-center font-display text-2xl font-semibold text-cream-50 outline-none transition-all duration-300 sm:h-16 sm:w-13 ${
            success
              ? "border-emerald-400/70 bg-emerald-400/10 text-emerald-300"
              : error
                ? "border-heart-500/70"
                : d
                  ? "border-gold-300/60 shadow-[0_0_20px_-6px_rgba(252,204,12,0.6)]"
                  : "border-white/10 focus:border-gold-300/70 focus:shadow-[0_0_0_4px_rgba(252,204,12,0.12)]"
          }`}
          style={success ? { transitionDelay: `${i * 60}ms` } : undefined}
        />
      ))}
    </div>
  );
}

/** Progress stepper for multi-step flows. */
export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs font-semibold">
        <span className="text-gold-300">
          Step {current + 1} of {steps.length}
        </span>
        <span className="text-cream-500">{steps[current]}</span>
      </div>
      <div className="mt-2.5 flex gap-1.5" aria-hidden="true">
        {steps.map((s, i) => (
          <span key={s} className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
            <span
              className={`block h-full rounded-full bg-gradient-to-r from-gold-300 to-gold-500 transition-all duration-700 ease-out ${
                i <= current ? "w-full" : "w-0"
              }`}
            />
          </span>
        ))}
      </div>
    </div>
  );
}

/** Small banner for form-level errors. */
export function FormAlert({ children, tone = "error" }: { children: ReactNode; tone?: "error" | "info" }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex animate-fade-up items-start gap-3 rounded-2xl border p-4 text-sm ${
        tone === "error" ? "border-heart-500/40 bg-heart-500/10 text-cream-100" : "border-royal-300/30 bg-royal-500/10 text-cream-100"
      }`}
    >
      <AlertTriangle size={18} className={`mt-px shrink-0 ${tone === "error" ? "text-heart-400" : "text-royal-200"}`} />
      <div>{children}</div>
    </div>
  );
}
