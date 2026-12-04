"use client";

import Icon from "@mdi/react";
import { mdiAlertCircleOutline, mdiCalendarMonthOutline, mdiChevronDown, mdiChevronLeft, mdiChevronRight } from "@mdi/js";
import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatMesAno } from "@/lib/format";

/** Mês no formato YYYY-MM. */
type Mes = string;

const NOMES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const mesDe = (ano: number, indice: number): Mes => `${ano}-${String(indice + 1).padStart(2, "0")}`;

/**
 * Seletor de mês e ano (no lugar de uma lista com todos os meses, que cresce com a base): setas para trocar o ano e os
 * 12 meses do ano. Escolher um mês só marca; o valor vale (`onChange`) quando o seletor fecha (clique fora, Esc, Tab
 * ou segundo clique no mês marcado), para as consultas não dispararem a cada clique.
 * `disponiveis` (ou `minimo`/`maximo`) limita os meses que existem; `aviso` devolve um comentário sobre o mês
 * (ex.: "sem meta"), mostrado ao lado do valor e, ao marcar o mês, dentro do seletor.
 */
export function MonthPicker({
  value,
  onChange,
  minimo,
  maximo,
  disponiveis,
  aviso,
  className = "w-40",
  "aria-label": ariaLabel,
}: {
  value: Mes;
  onChange: (mes: Mes) => void;
  minimo?: Mes;
  maximo?: Mes;
  disponiveis?: ReadonlySet<Mes>;
  aviso?: (mes: Mes) => string | null;
  className?: string;
  "aria-label"?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [pendente, setPendente] = useState(value);
  const [ano, setAno] = useState(Number(value.slice(0, 4)));

  const existe = (mes: Mes) =>
    (!minimo || mes >= minimo) && (!maximo || mes <= maximo) && (!disponiveis || disponiveis.has(mes) || mes === value);
  const anoMinimo = minimo ? Number(minimo.slice(0, 4)) : disponiveis?.size ? Math.min(...[...disponiveis].map((mes) => Number(mes.slice(0, 4)))) : -Infinity;
  const anoMaximo = maximo ? Number(maximo.slice(0, 4)) : disponiveis?.size ? Math.max(...[...disponiveis].map((mes) => Number(mes.slice(0, 4)))) : Infinity;

  const mudarAberto = (proximo: boolean) => {
    if (proximo) {
      setPendente(value);
      setAno(Number(value.slice(0, 4)));
    } else if (pendente !== value) {
      onChange(pendente);
    }
    setAberto(proximo);
  };

  const comentarioDoValor = aviso?.(value);
  const comentarioPendente = aviso?.(pendente);

  return (
    <Popover open={aberto} onOpenChange={mudarAberto}>
      <PopoverTrigger
        aria-label={ariaLabel}
        className={`group flex h-9 items-center gap-2 rounded-lg border bg-card pl-3 pr-2 text-sm shadow-xs outline-none transition-colors hover:border-primary/60 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 data-[state=open]:border-primary ${className}`}
      >
        <Icon path={mdiCalendarMonthOutline} size={0.75} className="shrink-0 text-muted-foreground" aria-hidden />
        <span className="truncate">
          {formatMesAno(value)}
          {comentarioDoValor ? ` · ${comentarioDoValor}` : ""}
        </span>
        <Icon
          path={mdiChevronDown}
          size={0.8}
          className="ml-auto shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
          aria-hidden
        />
      </PopoverTrigger>
      <PopoverContent className="w-64 p-2">
        <div className="mb-2 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setAno((atual) => atual - 1)}
            disabled={ano <= anoMinimo}
            aria-label="Ano anterior"
            className="flex size-8 items-center justify-center rounded-md hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40"
          >
            <Icon path={mdiChevronLeft} size={0.85} aria-hidden />
          </button>
          <span className="text-sm font-semibold tabular-nums" aria-live="polite">
            {ano}
          </span>
          <button
            type="button"
            onClick={() => setAno((atual) => atual + 1)}
            disabled={ano >= anoMaximo}
            aria-label="Próximo ano"
            className="flex size-8 items-center justify-center rounded-md hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40"
          >
            <Icon path={mdiChevronRight} size={0.85} aria-hidden />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1" role="group" aria-label={`Meses de ${ano}`}>
          {NOMES.map((nome, indice) => {
            const mes = mesDe(ano, indice);
            const marcado = mes === pendente;
            return (
              <button
                key={mes}
                type="button"
                disabled={!existe(mes)}
                aria-pressed={marcado}
                onClick={() => (marcado ? mudarAberto(false) : setPendente(mes))}
                className={`h-8 rounded-md text-sm capitalize transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-35 ${
                  marcado ? "bg-primary font-medium text-primary-foreground" : "hover:bg-secondary"
                } ${mes === value && !marcado ? "ring-1 ring-primary/50" : ""}`}
              >
                {nome}
              </button>
            );
          })}
        </div>
        <p
          className={`mt-2 flex items-start gap-1.5 text-xs ${comentarioPendente ? "text-warning" : "text-muted-foreground"}`}
          role={comentarioPendente ? "status" : undefined}
        >
          {comentarioPendente ? (
            <>
              <Icon path={mdiAlertCircleOutline} size={0.65} className="mt-px shrink-0" aria-hidden />
              {formatMesAno(pendente)}: {comentarioPendente}
            </>
          ) : (
            "Vale ao fechar."
          )}
        </p>
      </PopoverContent>
    </Popover>
  );
}
