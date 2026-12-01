"use client";

type Option<T extends string> = { value: T; label: string };

/** Grupo de botões exclusivos (como o SwitchButton do BI antigo). */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  className = "",
}: {
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
  label: string;
  /** Classes do grupo (ex.: `w-full sm:w-auto` para ocupar a linha no celular). */
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={`inline-flex h-9 max-w-full overflow-x-auto rounded-lg bg-secondary p-1 ${className}`}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={`flex-1 rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
              active
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
