import type { ComponentProps } from "react";
import { IndicadorDoCard } from "@/components/hoje/indicador-hoje";

// Card do BI antigo (PainelCard): rounded-2xl, borda e shadow-md.
export function Card({ className = "", ...props }: ComponentProps<"section">) {
  return (
    <section
      className={`flex flex-col rounded-2xl border bg-card text-card-foreground shadow-md ${className}`}
      {...props}
    />
  );
}

export function CardHeader({ className = "", ...props }: ComponentProps<"div">) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 px-4 pt-3 ${className}`}
      {...props}
    />
  );
}

export function CardTitle({ className = "", children, ...props }: ComponentProps<"h2">) {
  return (
    <h2 className={`text-base font-semibold leading-tight ${className}`} {...props}>
      {children}
      {/* Ícone "inclui hoje" (D56): só aparece nos cards declarados em `HOJE` da tela, quando o período tem hoje. */}
      <IndicadorDoCard className="ml-1.5 [.flex>&]:ml-0" />
    </h2>
  );
}

export function CardDescription({ className = "", ...props }: ComponentProps<"p">) {
  return <p className={`text-xs text-muted-foreground ${className}`} {...props} />;
}
