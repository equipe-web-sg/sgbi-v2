import { formatPercentual, formatPontos } from "@/lib/format";
import { criterios, ROTULO_SITUACAO, type Limites } from "@/lib/situacao";
import type { LinhaCalculada } from "./compute";

export function explicarSituacao(
  linha: Pick<LinhaCalculada, "situacao" | "compraSobreVenda" | "compraSobreVendaAnterior" | "variacaoPp">,
  limites: Limites,
) {
  if (!linha.situacao) {
    return ["Sem situação: não há compra e venda nos dois períodos para comparar."];
  }
  return [
    `${ROTULO_SITUACAO[linha.situacao]}: ${criterios("compraSobreVenda", limites)[linha.situacao]}`,
    `Compra sobre venda: ${formatPercentual(linha.compraSobreVenda)} contra ${formatPercentual(linha.compraSobreVendaAnterior)} no período de comparação (${formatPontos(linha.variacaoPp)}).`,
  ];
}
