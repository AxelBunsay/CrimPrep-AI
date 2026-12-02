"use client";

import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export function PasswordField({ name = "password", label = "Password", autoComplete = "current-password", required = true }: { name?: string; label?: string; autoComplete?: string; required?: boolean }) {
  const id = useId();
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-primary">{label}</label>
      <div className="relative">
        <input id={id} name={name} type={visible ? "text" : "password"} autoComplete={autoComplete} required={required} className="h-12 w-full rounded-md border border-border bg-card/70 px-4 pr-12 text-primary outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20" />
        <button type="button" onClick={() => setVisible((value) => !value)} className="absolute right-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded text-secondary hover:text-primary" aria-label={visible ? "Hide password" : "Show password"}>
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );
}
