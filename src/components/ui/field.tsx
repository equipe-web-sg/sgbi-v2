import type { ReactNode } from "react";

/** Rótulo pequeno acima de um controle de filtro. */
export function Field({
  label,
  children,
  htmlFor,
  className = "",
}: {
  label: string;
  children: ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  const classeRotulo = "text-xs font-medium text-muted-foreground";
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      {htmlFor ? (
        <label htmlFor={htmlFor} className={classeRotulo}>
          {label}
        </label>
      ) : (
        <span className={classeRotulo}>{label}</span>
      )}
      {children}
    </div>
  );
}
