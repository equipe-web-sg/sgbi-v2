"use client";

import { FiliaisSelect } from "@/components/filtros/filiais-select";
import { Field } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { opcoesDeMes, type DadosCalendario } from "@/lib/calendario";
import { formatMesAno } from "@/lib/format";
import type { Filial } from "@/lib/filtros";
import type { FiltrosMetas, Origem } from "../types";

const ORIGENS: { value: Origem; label: string }[] = [
  { value: "todos", label: "PDV + Faturamento" },
  { value: "pdv", label: "PDV" },
  { value: "faturamento", label: "Faturamento" },
];

const TODOS = "todos";

/**
 * Mês de referência (meses com venda carregada e meses com meta), filial,
 * departamento e origem da venda.
 */
export function FiltrosMetasBar({
  filtros,
  onChange,
  filiais,
  calendario,
  mesesComMeta,
  departamentos,
}: {
  filtros: FiltrosMetas;
  onChange: (filtros: FiltrosMetas) => void;
  filiais: Filial[];
  /** Datas carregadas, dias sem carga e hoje: os meses sem dados e o mês atual também podem ser escolhidos (D57). */
  calendario: DadosCalendario;
  mesesComMeta: string[];
  departamentos: { codigo: number; descricao: string }[];
}) {
  const comMeta = new Set(mesesComMeta);
  const meses = opcoesDeMes(calendario, [...mesesComMeta, filtros.mes]);

  return (
    <div className="flex flex-wrap items-end gap-3">
      <Field label="Mês de referência">
        <Select
          aria-label="Mês de referência"
          className="w-60"
          value={filtros.mes}
          options={meses.map(({ mes, semDados, atual }) => ({
            value: mes,
            label: [formatMesAno(mes), atual && "mês atual", semDados && "sem dados", !comMeta.has(mes) && "sem meta"]
              .filter(Boolean)
              .join(" · "),
            muted: semDados,
          }))}
          onValueChange={(mes) => onChange({ ...filtros, mes })}
        />
      </Field>

      <Field label="Filial">
        <FiliaisSelect filiais={filiais} value={filtros.filiais} onChange={(value) => onChange({ ...filtros, filiais: value })} />
      </Field>

      <Field label="Departamento">
        <Select
          aria-label="Departamento"
          className="w-48"
          value={filtros.departamento == null ? TODOS : String(filtros.departamento)}
          options={[
            { value: TODOS, label: "Todos" },
            ...departamentos.map((departamento) => ({ value: String(departamento.codigo), label: departamento.descricao })),
          ]}
          onValueChange={(valor) => onChange({ ...filtros, departamento: valor === TODOS ? null : Number(valor) })}
        />
      </Field>

      <Field label="Origem da venda">
        <Segmented label="Origem da venda" value={filtros.origem} options={ORIGENS} onChange={(origem) => onChange({ ...filtros, origem })} />
      </Field>
    </div>
  );
}
