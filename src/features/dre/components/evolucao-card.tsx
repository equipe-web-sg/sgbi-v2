"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { DEBOUNCE_GRAFICO, propsEixoX, propsEixoY, propsGrade } from "@/components/charts/estilo";
import { ExpandirGrafico } from "@/components/charts/expandir-grafico";
import { LegendaGrafico, type ItemLegenda } from "@/components/charts/legenda-grafico";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingOverlay } from "@/components/ui/loading-overlay";
import { Segmented } from "@/components/ui/segmented";
import { formatMesAno, formatMoeda, formatMoedaCompacta, formatPercentual } from "@/lib/format";
import { margens, type ResumoDre } from "../compute";
import type { Mes } from "../types";

type Medida = "valores" | "margens";
const MEDIDAS: { value: Medida; label: string }[] = [
  { value: "valores", label: "Valores (R$)" },
  { value: "margens", label: "Margens (%)" },
];

type Ponto = {
  mes: Mes;
  receitaLiquida: number | null;
  lucroBruto: number | null;
  lucroLiquido: number | null;
  margemBruta: number | null;
  despesas: number | null;
  margemLiquida: number | null;
};

/** Mesma leitura dos outros cards: azul = receita, âmbar = lucro bruto, verde = lucro líquido, vermelho = despesas. */
const SERIES: Record<Medida, { chave: keyof Ponto; nome: string; cor: string }[]> = {
  valores: [
    { chave: "receitaLiquida", nome: "Receita Líquida", cor: "var(--chart-1)" },
    { chave: "lucroBruto", nome: "Lucro Bruto", cor: "var(--chart-5)" },
    { chave: "lucroLiquido", nome: "Lucro Líquido", cor: "var(--success)" },
  ],
  margens: [
    { chave: "margemBruta", nome: "Margem bruta", cor: "var(--chart-5)" },
    { chave: "despesas", nome: "Despesas", cor: "var(--error)" },
    { chave: "margemLiquida", nome: "Margem líquida", cor: "var(--success)" },
  ],
};

const legendaDe = (medida: Medida): ItemLegenda[] =>
  SERIES[medida].map((serie) => ({ nome: serie.nome, cor: serie.cor, forma: medida === "margens" ? "linha" : "quadrado" }));

function EvolucaoPlot({ dados, medida, detalhado }: { dados: Ponto[]; medida: Medida; detalhado: boolean }) {
  const emValor = medida === "valores";
  const formatar = emValor ? formatMoeda : formatPercentual;
  const eixos = (
    <>
      <CartesianGrid {...propsGrade(detalhado)} />
      <XAxis dataKey="mes" tickFormatter={(mes: string) => formatMesAno(mes)} {...propsEixoX(detalhado)} />
      <YAxis
        tickFormatter={emValor ? formatMoedaCompacta : (valor: number) => `${valor.toFixed(0)}%`}
        width={detalhado ? 92 : 76}
        {...propsEixoY(detalhado)}
      />
      <ReferenceLine y={0} stroke="var(--border)" />
      <Tooltip
        cursor={{ fill: "var(--muted)", opacity: 0.35 }}
        content={({ active, payload }) => {
          const ponto = payload?.[0]?.payload as Ponto | undefined;
          if (!active || !ponto) return null;
          return (
            <div className="min-w-52 rounded-lg border bg-popover p-2.5 text-xs text-popover-foreground shadow-lg">
              <div className="mb-1 font-semibold">{formatMesAno(ponto.mes)}</div>
              {SERIES[medida].map((serie) => (
                <div key={serie.chave} className="flex items-center justify-between gap-4">
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <span className="size-2 rounded-sm" style={{ background: serie.cor }} />
                    {serie.nome}
                  </span>
                  <span className="font-semibold tabular-nums">{formatar(ponto[serie.chave] as number | null)}</span>
                </div>
              ))}
            </div>
          );
        }}
      />
    </>
  );
  return (
    <ResponsiveContainer width="100%" height="100%" debounce={DEBOUNCE_GRAFICO}>
      {emValor ? (
        <BarChart data={dados} margin={{ top: 8, right: 8, bottom: 0, left: 4 }} barGap={1}>
          {eixos}
          {SERIES.valores.map((serie) => (
            <Bar key={serie.chave} dataKey={serie.chave} fill={serie.cor} maxBarSize={detalhado ? 22 : 12} radius={[2, 2, 0, 0]} isAnimationActive={false} />
          ))}
        </BarChart>
      ) : (
        <LineChart data={dados} margin={{ top: 8, right: 12, bottom: 0, left: 4 }}>
          {eixos}
          {SERIES.margens.map((serie) => (
            <Line
              key={serie.chave}
              dataKey={serie.chave}
              stroke={serie.cor}
              strokeWidth={detalhado ? 2.5 : 2}
              dot={detalhado}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      )}
    </ResponsiveContainer>
  );
}

/** Evolução mensal do resultado: valores (receita e lucros) ou margens, nos últimos meses até o fim do período. */
export function EvolucaoCard({ meses, carregando }: { meses: { mes: Mes; resumo: ResumoDre | null }[]; carregando: boolean }) {
  const [medida, setMedida] = useState<Medida>("valores");
  const dados: Ponto[] = meses.map(({ mes, resumo }) => {
    // Mês sem DRE ou sem receita não tem margem: fica sem ponto, não vira zero.
    const margem = resumo ? margens(resumo) : null;
    return {
      mes,
      receitaLiquida: resumo?.receitaLiquida ?? null,
      lucroBruto: resumo?.lucroBruto ?? null,
      lucroLiquido: resumo?.lucroLiquido ?? null,
      margemBruta: margem?.bruta ?? null,
      despesas: margem?.despesas ?? null,
      margemLiquida: margem?.liquida ?? null,
    };
  });
  const titulo = "Evolução do Resultado";
  const temDados = meses.some(({ resumo }) => resumo && resumo.receitaBruta > 0);
  const filtros = <Segmented label="Medida" value={medida} options={MEDIDAS} onChange={setMedida} />;

  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="min-w-0">
          <CardTitle>{titulo}</CardTitle>
          <LegendaGrafico itens={legendaDe(medida)} />
        </div>
        <div className="[[data-baixo]_&]:hidden">{filtros}</div>
      </CardHeader>
      <ExpandirGrafico
        className="relative min-h-0 flex-1 px-1 pb-2 pt-1"
        ocupado={carregando}
        titulo={titulo}
        descricao={`Últimos ${meses.length} meses até o fim do período. Margens e despesas são percentuais da Receita Bruta.`}
        legenda={<LegendaGrafico itens={legendaDe(medida)} grande />}
        filtros={filtros}
        desabilitado={!temDados || carregando}
        detalhe={<EvolucaoPlot dados={dados} medida={medida} detalhado />}
      >
        {!temDados ? (
          !carregando && <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Sem DRE nos meses</div>
        ) : (
          <EvolucaoPlot dados={dados} medida={medida} detalhado={false} />
        )}
        <LoadingOverlay ativo={carregando} className="rounded-b-2xl" />
      </ExpandirGrafico>
    </Card>
  );
}
