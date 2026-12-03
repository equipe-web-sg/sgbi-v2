"use client";

import { DateRangePicker, type AtalhoIntervalo } from "@/components/ui/date-range-picker";
import { Field } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { atalhosDePeriodo, motivoDoDia, type DadosCalendario } from "@/lib/calendario";
import { ATALHOS_COMPARACAO, daysBetween, periodoComparacao, resolverAtalhoComparacao } from "@/lib/date";
import { formatData } from "@/lib/format";
import type { AtalhoComparacao, Filial, Filtros, Origem, Periodo } from "@/lib/filtros";
import { FiliaisSelect } from "./filiais-select";

const ORIGENS: { value: Origem; label: string }[] = [
  { value: "todos", label: "PDV + Faturamento" },
  { value: "pdv", label: "PDV" },
  { value: "faturamento", label: "Faturamento" },
];

const contarDias = (periodo: Periodo) => {
  const dias = daysBetween(periodo.inicio, periodo.fim) + 1;
  return `${dias} ${dias === 1 ? "dia" : "dias"}`;
};

export function FiltrosBar({
  filtros,
  onChange,
  filiais,
  calendario,
}: {
  filtros: Filtros;
  onChange: (filtros: Filtros) => void;
  filiais: Filial[];
  /** Datas carregadas, dias sem carga e hoje: o calendário navega livremente e marca o que não tem dados (D57). */
  calendario: DadosCalendario;
}) {
  const comparacao = periodoComparacao(filtros.periodo, filtros.comparacao);
  const atalhosDoPeriodo: AtalhoIntervalo[] = atalhosDePeriodo(calendario.hoje, calendario.dataMaxima);
  const motivo = (dia: string) => motivoDoDia(dia, calendario);
  const periodoEhAtalho = atalhosDoPeriodo.some(
    (atalho) => atalho.intervalo.inicio === filtros.periodo.inicio && atalho.intervalo.fim === filtros.periodo.fim,
  );
  const intervaloTexto = (periodo: Periodo) => `${formatData(periodo.inicio)} – ${formatData(periodo.fim)}`;
  // Atalhos de comparação recuam a partir do Período atual.
  const atalhosComparacao: AtalhoIntervalo<AtalhoComparacao>[] = ATALHOS_COMPARACAO.map((atalho) => ({
    ...atalho,
    intervalo: resolverAtalhoComparacao(filtros.periodo, atalho.id),
  }));

  return (
    <div className="flex flex-wrap items-end gap-3">
      {/* Com atalho, o botão mostra o nome e as datas ficam no rótulo (cabe numa linha em 1366px). */}
      <Field
        label={`Período · ${periodoEhAtalho ? intervaloTexto(filtros.periodo) : contarDias(filtros.periodo)}`}
      >
        <DateRangePicker
          rotulo="Período"
          value={filtros.periodo}
          atalhos={atalhosDoPeriodo}
          somenteAtalhoNoBotao
          hoje={calendario.hoje}
          motivoDoDia={motivo}
          onApply={(periodo) => onChange({ ...filtros, periodo })}
        />
      </Field>

      <Field
        label={`Comparar com · ${
          filtros.comparacao.tipo === "personalizado" ? contarDias(comparacao) : intervaloTexto(comparacao)
        }`}
      >
        <DateRangePicker
          rotulo="Comparar com"
          value={comparacao}
          atalhos={atalhosComparacao}
          atalhoAplicado={filtros.comparacao.tipo === "personalizado" ? null : filtros.comparacao.tipo}
          referencia={{ intervalo: filtros.periodo, legenda: "Período" }}
          legendaSelecao="Comparação"
          somenteAtalhoNoBotao
          hoje={calendario.hoje}
          motivoDoDia={motivo}
          onApply={(periodo, atalho) =>
            onChange({
              ...filtros,
              // Atalho fica relativo: acompanha o Período quando ele muda.
              comparacao: atalho ? { tipo: atalho } : { tipo: "personalizado", periodo },
            })
          }
        />
      </Field>

      <Field label="Filial">
        <FiliaisSelect
          filiais={filiais}
          value={filtros.filiais}
          onChange={(value) => onChange({ ...filtros, filiais: value })}
        />
      </Field>

      <Field label="Origem da venda">
        <Segmented
          label="Origem da venda"
          value={filtros.origem}
          options={ORIGENS}
          onChange={(origem) => onChange({ ...filtros, origem })}
        />
      </Field>
    </div>
  );
}
