"use client";

import { forwardRef, useId, useState, type ComponentType, type InputHTMLAttributes, type ReactNode, type SVGProps } from "react";
import { passwordStrength } from "@/lib/auth/validation";
import { AlertTriangle, Eye, EyeOff } from "../icons";

type IconType = ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;

type LineFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  icon?: IconType;
  error?: string | null;
  trailing?: ReactNode;
};

/**
 * Underlined input from the glowing auth card: label floats above the line,
 * icon on the right, and a gold line draws out from the centre on focus.
 */
export const LineField = forwardRef<HTMLInputElement, LineFieldProps>(function LineField(
  { label, icon: Icon, error, trailing, className = "", id, ...props },
  ref,
) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <div className={className}>
      <div className={`group relative ${error ? "animate-shake" : ""}`}>
        <input
          ref={ref}
          id={inputId}
          placeholder=" "
          aria-invalid={!!error}
          aria-describedby={error ? `${inputId}-err` : undefined}
          className="peer w-full border-0 border-b border-white/25 bg-transparent pb-2 pr-9 pt-5 text-[15px] font-medium text-cream-50 outline-none transition-colors [color-scheme:dark] placeholder:text-transparent hover:border-white/40"
          {...props}
        />
        <label
          htmlFor={inputId}
          className="pointer-events-none absolute left-0 top-5 origin-left text-[15px] text-cream-300 transition-all duration-300 peer-focus:-translate-y-5 peer-focus:scale-[0.8] peer-focus:font-semibold peer-focus:text-gold-300 peer-[:not(:placeholder-shown)]:-translate-y-5 peer-[:not(:placeholder-shown)]:scale-[0.8] peer-[:not(:placeholder-shown)]:font-semibold"
        >
          {label}
        </label>
        {/* Focus line draws from the centre */}
        <span
          aria-hidden="true"
          className={`absolute inset-x-0 -bottom-px h-0.5 origin-center rounded-full transition-transform duration-500 ${
            error ? "scale-x-100 bg-heart-500" : "scale-x-0 peer-focus:scale-x-100 bg-gradient-to-r from-gold-300 via-gold-400 to-royal-300 shadow-[0_0_12px_rgba(252,204,12,0.7)]"
          }`}
        />
        <span className="absolute bottom-2 right-0 flex items-center text-cream-300 transition-colors peer-focus:text-gold-300">
          {trailing ?? (Icon && <Icon size={18} />)}
        </span>
      </div>
      {error && (
        <p id={`${inputId}-err`} className="mt-1.5 flex animate-fade-up items-center gap-1 text-[11px] font-medium text-heart-400">
          <AlertTriangle size={12} className="shrink-0" /> {error}
        </p>
      )}
    </div>
  );
});

/** Underlined password field with show/hide, Caps Lock hint and an optional 4-bar strength meter. */
export function LinePasswordField({
  showStrength = false,
  value,
  ...props
}: Omit<LineFieldProps, "type" | "trailing" | "icon"> & { showStrength?: boolean }) {
  const [visible, setVisible] = useState(false);
  const [caps, setCaps] = useState(false);
  const pw = String(value ?? "");
  const { score, label } = passwordStrength(pw);
  const colour = ["", "bg-heart-500", "bg-ember-500", "bg-gold-300", "bg-emerald-400"][score];

  return (
    <div>
      <LineField
        {...props}
        value={value}
        type={visible ? "text" : "password"}
        onKeyUp={(e) => setCaps(e.getModifierState?.("CapsLock") ?? false)}
        trailing={
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Hide password" : "Show password"}
            className="text-cream-300 hover:text-gold-300"
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        }
      />
      {caps && <p className="mt-1.5 text-[11px] font-semibold text-gold-200">Caps Lock is on</p>}
      {showStrength && pw && (
        <div className="mt-2 flex animate-fade-up items-center gap-2">
          <div className="grid flex-1 grid-cols-4 gap-1">
            {[1, 2, 3, 4].map((n) => (
              <span key={n} className="h-1 overflow-hidden rounded-full bg-white/10">
                <span className={`block h-full transition-all duration-500 ${n <= score ? `w-full ${colour}` : "w-0"}`} />
              </span>
            ))}
          </div>
          <span className="w-12 text-right text-[11px] font-bold text-cream-300">{label}</span>
        </div>
      )}
    </div>
  );
}
