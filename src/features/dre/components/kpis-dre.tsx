"use client";

import type { ItemDoBloco } from "@/components/layout/bloco-kpis";
import { mdiCashMultiple, mdiChartLine, mdiReceiptTextOutline, mdiStorefrontOutline } from "@mdi/js";
import { corDoTom, Delta, KpiCard, SemDados } from "@/components/kpi/kpi-card";
import { Sparkline } from "@/components/kpi/sparkline";
import { formatMesAno, formatMoeda, formatPercentual } from "@/lib/format";
import { comparar, margens, type ResumoDre } from "../compute";

type Serie = { data: string; valor: number | null }[];

/** Mês da série (YYYY-MM-01) → jul/2026. */
const rotuloDoMes = (data: string) => formatMesAno(data.slice(0, 7));

function Vs({ valor, rotulo }: { valor: number; rotulo: string }) {
  return (
    <span className="whitespace-nowrap tabular-nums">
      vs {formatMoeda(valor)} ({rotulo})
    </span>
  );
}

/** Linha da margem: "Margem 21,73% · +0,40 p.p.". */
function Margem({ nome, atual, anterior, maiorMelhor }: { nome: string; atual: number | null; anterior: number | null; maiorMelhor: boolean }) {
  const diferenca = comparar.pontos(atual, anterior);
  return (
    <span className="whitespace-nowrap">
      {nome} {formatPercentual(atual)}
      {diferenca != null && (
        <>
          {" · "}
          <Delta value={diferenca} unidade="pp" maiorMelhor={maiorMelhor} />
        </>
      )}
    </span>
  );
}

/** KPIs da DRE (o `BlocoKpis` da grade personalizável monta a grade deles). */
export function kpisDaDre({
  resumo,
  anterior,
  series,
  rotuloComparacao,
  carregando,
}: {
  resumo: ResumoDre | null;
  anterior: ResumoDre | null;
  series: { receitaLiquida: Serie; lucroBruto: Serie; despesas: Serie; lucroLiquido: Serie };
  /** "mês ant.", "ano ant."... */
  rotuloComparacao: string;
  carregando: boolean;
}): ItemDoBloco[] {
  const semDre = <SemDados>Sem DRE no período</SemDados>;
  const margemAtual = resumo ? margens(resumo) : null;
  const margemAnterior = anterior ? margens(anterior) : null;
  const variacaoDe = (campo: keyof ResumoDre, maiorMelhor: boolean) =>
    resumo &&
    anterior && (
      <>
        <Delta value={comparar.valor(resumo[campo], anterior[campo])} unidade="%" maiorMelhor={maiorMelhor} />
        <Vs valor={anterior[campo]} rotulo={rotuloComparacao} />
      </>
    );
  const serie = (nome: string, dados: Serie, tom: "blue" | "green" | "coral" | "teal") => (
    <Sparkline label={nome} kind="bar" color={corDoTom(tom)} format={formatMoeda} data={dados} formatData={rotuloDoMes} />
  );

  return [
    {
      id: "receita-liquida",
      titulo: "Receita Líquida",
      node: (
        <KpiCard
          titulo="Receita Líquida"
          ajuda="Receita Bruta (vendas do PDV e do faturamento) menos as deduções, como devoluções. Soma dos meses do período."
          icone={mdiReceiptTextOutline}
          tom="blue"
          carregando={carregando}
          valor={resumo ? formatMoeda(resumo.receitaLiquida) : semDre}
          linhas={variacaoDe("receitaLiquida", true)}
          grafico={serie("Receita Líquida", series.receitaLiquida, "blue")}
        />
      ),
    },
    {
      id: "lucro-bruto",
      titulo: "Lucro Bruto",
      node: (
        <KpiCard
          titulo="Lucro Bruto"
          ajuda="Receita Líquida menos o CMV (custo das mercadorias vendidas). A margem é sobre a Receita Bruta."
          icone={mdiChartLine}
          tom="green"
          carregando={carregando}
          linhasLongas
          valor={resumo ? formatMoeda(resumo.lucroBruto) : semDre}
          linhas={
            resumo && (
              <>
                {variacaoDe("lucroBruto", true)}
                <Margem nome="Margem bruta" atual={margemAtual?.bruta ?? null} anterior={margemAnterior?.bruta ?? null} maiorMelhor />
              </>
            )
          }
          grafico={serie("Lucro Bruto", series.lucroBruto, "green")}
        />
      ),
    },
    {
      id: "despesas",
      titulo: "Despesas",
      node: (
        <KpiCard
          titulo="Despesas"
          ajuda="Despesas operacionais e não operacionais, impostos sobre a receita e IRPJ/CSLL. O percentual é sobre a Receita Bruta."
          icone={mdiStorefrontOutline}
          tom="coral"
          carregando={carregando}
          linhasLongas
          valor={resumo ? formatMoeda(resumo.despesas) : semDre}
          linhas={
            resumo && (
              <>
                {variacaoDe("despesas", false)}
                <Margem nome="Da receita" atual={margemAtual?.despesas ?? null} anterior={margemAnterior?.despesas ?? null} maiorMelhor={false} />
              </>
            )
          }
          grafico={serie("Despesas", series.despesas, "coral")}
        />
      ),
    },
    {
      id: "lucro-liquido",
      titulo: "Lucro Líquido",
      node: (
        <KpiCard
          titulo="Lucro Líquido"
          ajuda="Lucro Bruto, mais outros recebimentos, menos outras deduções e despesas. A margem é sobre a Receita Bruta."
          icone={mdiCashMultiple}
          tom="teal"
          carregando={carregando}
          linhasLongas
          valor={resumo ? formatMoeda(resumo.lucroLiquido) : semDre}
          linhas={
            resumo && (
              <>
                {variacaoDe("lucroLiquido", true)}
                <Margem nome="Margem líquida" atual={margemAtual?.liquida ?? null} anterior={margemAnterior?.liquida ?? null} maiorMelhor />
              </>
            )
          }
          grafico={serie("Lucro Líquido", series.lucroLiquido, "teal")}
        />
      ),
    },
  ];
}

