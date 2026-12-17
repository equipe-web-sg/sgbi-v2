import { formatMoeda, formatPercentual, formatPontos } from "@/lib/format";
import { criterios, ROTULO_SITUACAO, type ParametrosSituacao } from "@/lib/situacao";
import type { ResumoMeta } from "./compute";

export function explicarStatusMeta(
  resumo: Pick<ResumoMeta, "status" | "realizado" | "metaEsperada">,
  parametros: ParametrosSituacao,
): string[] {
  switch (resumo.status) {
    case "aguardando":
      return ["Aguardando: o período ainda não tem dias com venda para comparar com a meta."];
    case "sem-meta":
      return ["Sem meta: não há meta de venda cadastrada para este período."];
    default: {
      const ritmo = resumo.metaEsperada ? (resumo.realizado / resumo.metaEsperada) * 100 : null;
      return [
        `${ROTULO_SITUACAO[resumo.status]}: ${criterios("atingimentoMeta", parametros.atingimentoMeta)[resumo.status]}`,
        `Realizado de ${formatMoeda(resumo.realizado)} contra ${formatMoeda(resumo.metaEsperada)} esperados até a data (${formatPercentual(ritmo)}).`,
      ];
    }
  }
}

export function explicarStatusMargem(
  resumo: Pick<ResumoMeta, "statusMargem" | "margem" | "metaMargem" | "diferencaMargem">,
  parametros: ParametrosSituacao,
): string[] {
  if (resumo.statusMargem === "sem-meta") return ["Sem meta: falta a meta de margem ou a margem do período para comparar."];
  return [
    `${ROTULO_SITUACAO[resumo.statusMargem]}: ${criterios("margem", parametros.margem)[resumo.statusMargem]}`,
    `Margem atual de ${formatPercentual(resumo.margem)} contra a meta de ${formatPercentual(resumo.metaMargem)} (${formatPontos(resumo.diferencaMargem)}).`,
  ];
}
