import { Monitor, Moon, Sun } from "lucide-react";
import React from "react";
import { ThemePreference } from "../types";

interface ThemeToggleProps {
  preference: ThemePreference;
  onChange: (pref: ThemePreference) => void;
  systemLabel: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  preference,
  onChange,
  systemLabel,
}) => {
  const options: Array<{ id: ThemePreference; label: string; title: string; icon: React.ReactNode }> = [
    {
      id: "system",
      label: "Auto",
      title: `Match device/browser theme (currently ${systemLabel})`,
      icon: <Monitor className="w-3.5 h-3.5" />,
    },
    {
      id: "light",
      label: "Light",
      title: "Light mode",
      icon: <Sun className="w-3.5 h-3.5" />,
    },
    {
      id: "dark",
      label: "Dark",
      title: "Dark mode",
      icon: <Moon className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div
      role="group"
      aria-label="Theme mode"
      className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] shrink-0"
    >
      {options.map((opt) => {
        const active = preference === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            title={opt.title}
            onClick={() => onChange(opt.id)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              active
                ? "bg-white dark:bg-white/[0.1] text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
};
