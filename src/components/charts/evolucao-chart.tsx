"use client";

import { DEBOUNCE_GRAFICO } from "@/components/charts/estilo";
import { useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ExpandirGrafico } from "@/components/charts/expandir-grafico";
import { escala, propsEixoX, propsEixoY, propsGrade } from "@/components/charts/estilo";
import { LegendaGrafico, type ItemLegenda } from "@/components/charts/legenda-grafico";
import { useHojeParcial } from "@/components/hoje/contexto";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { LoadingOverlay } from "@/components/ui/loading-overlay";
import type { Granularidade } from "@/lib/filtros";
import { formatDiaMes, formatMesAno } from "@/lib/format";
import { grupoTemHoje, type PontoComparativo } from "@/lib/serie";

const GRANULARIDADES: { value: Granularidade; label: string }[] = [
  { value: "dia", label: "Diária" },
  { value: "semana", label: "Semanal" },
  { value: "mes", label: "Mensal" },
];

function rotulo(data: string | null, granularidade: Granularidade) {
  if (!data) return "—";
  if (granularidade === "mes") return formatMesAno(data.slice(0, 7));
  if (granularidade === "semana") return `sem. ${formatDiaMes(data)}`;
  return formatDiaMes(data);
}

type PlotProps = {
  dados: PontoComparativo[];
  granularidade: Granularidade;
  nomeAtual: string;
  cor: string;
  formatValor: (value: number) => string;
  formatEixo: (value: number) => string;
  larguraEixo: number;
  eixoDesdeZero: boolean;
  /** Gráfico da janela ampliada: eixos e marcações mais detalhados. */
  detalhado: boolean;
  /** Dia de hoje quando está somado (dado parcial): o ponto que o contém é marcado. */
  hoje: string | null;
};

type PropriedadesDoPonto = { cx?: number; cy?: number; payload?: PontoComparativo };

function EvolucaoPlot({
  dados,
  granularidade,
  nomeAtual,
  cor,
  formatValor,
  formatEixo,
  larguraEixo,
  eixoDesdeZero,
  detalhado,
  hoje,
}: PlotProps) {
  const parcial = (ponto: PontoComparativo | undefined) => grupoTemHoje(ponto?.dataAtual ?? null, granularidade, hoje);
  return (
    <ResponsiveContainer width="100%" height="100%" debounce={DEBOUNCE_GRAFICO}>
      <ComposedChart data={dados} margin={{ top: 8, right: 12, bottom: 0, left: 4 }}>
        <CartesianGrid {...propsGrade(detalhado)} />
        <XAxis
          dataKey="chave"
          tickFormatter={(chave: string) => rotulo(chave, granularidade)}
          {...propsEixoX(detalhado)}
        />
        <YAxis
          tickFormatter={formatEixo}
          {...propsEixoY(detalhado)}
          width={detalhado ? larguraEixo + 12 : larguraEixo}
          domain={eixoDesdeZero ? [0, "auto"] : undefined}
        />
        <Tooltip
          cursor={{ fill: "var(--muted)", opacity: 0.35 }}
          content={({ active, payload }) => {
            const ponto = payload?.[0]?.payload as PontoComparativo | undefined;
            if (!active || !ponto) return null;
            const { atual, anterior } = ponto;
            return (
              <div className="min-w-44 rounded-lg border bg-popover p-2.5 text-xs text-popover-foreground shadow-lg">
                <div className="flex items-center justify-between gap-4">
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ background: cor }} />
                    {rotulo(ponto.dataAtual, granularidade)}
                  </span>
                  <span className="font-semibold tabular-nums">{atual != null ? formatValor(atual) : "sem dados"}</span>
                </div>
                {parcial(ponto) && <div className="mt-0.5 text-hoje">Inclui hoje (dado parcial)</div>}
                <div className="mt-1 flex items-center justify-between gap-4 text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-sm" style={{ background: cor, opacity: 0.3 }} />
                    {rotulo(ponto.dataAnterior, granularidade)}
                  </span>
                  <span className="tabular-nums">{anterior != null ? formatValor(anterior) : "sem dados"}</span>
                </div>
              </div>
            );
          }}
        />
        <Bar
          dataKey="anterior"
          name="Período anterior"
          fill={cor}
          fillOpacity={0.28}
          radius={[4, 4, 0, 0]}
          maxBarSize={28 * escala(detalhado).barra}
          isAnimationActive={false}
        />
        <Line
          dataKey="atual"
          name={nomeAtual}
          type="monotone"
          stroke={cor}
          strokeWidth={2}
          dot={({ cx, cy, payload, index }: PropriedadesDoPonto & { index?: number }) =>
            cx == null || cy == null || payload?.atual == null ? (
              <g key={index} />
            ) : (
              // O ponto de hoje (parcial) é vazado, com o contorno na cor de hoje.
              <circle
                key={index}
                cx={cx}
                cy={cy}
                r={escala(detalhado).ponto}
                fill={parcial(payload) ? "var(--card)" : cor}
                stroke={parcial(payload) ? "var(--hoje)" : "var(--card)"}
                strokeWidth={2}
              />
            )
          }
          // eslint-disable-next-line id-length -- nomes da API do Recharts (r, x, y)
          activeDot={{ r: escala(detalhado).pontoAtivo, stroke: "var(--card)", strokeWidth: 2 }}
          connectNulls={false}
          isAnimationActive={false}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/**
 * Período atual (linha) sobre o período de comparação (barras claras), mesma
 * escala. As duas séries medem a mesma coisa: um único eixo Y. O card tem o
 * seletor de agrupamento (diário, semanal, mensal).
 */
export function EvolucaoChart({
  titulo,
  nomeAtual,
  cor,
  formatValor,
  formatEixo,
  larguraEixo = 84,
  eixoDesdeZero = false,
  pontos,
  carregando,
  className = "",
  alturaGrafico = "h-44",
}: {
  titulo: string;
  /** Legenda da série atual (ex.: "Venda atual"). */
  nomeAtual: string;
  /** Cor da série (token CSS, ex.: var(--chart-1)). */
  cor: string;
  formatValor: (value: number) => string;
  formatEixo: (value: number) => string;
  larguraEixo?: number;
  /** Eixo Y começa em zero (ex.: percentuais). */
  eixoDesdeZero?: boolean;
  /** Pontos já agrupados na granularidade escolhida no card. */
  pontos: (granularidade: Granularidade) => PontoComparativo[];
  carregando: boolean;
  className?: string;
  /** Altura da área do gráfico (classe Tailwind). */
  alturaGrafico?: string;
}) {
  const [granularidade, setGranularidade] = useState<Granularidade>("dia");
  const dados = pontos(granularidade);
  const temDados = dados.some((pontoComparativo) => !!pontoComparativo.atual || !!pontoComparativo.anterior);
  const legenda: ItemLegenda[] = [
    { nome: nomeAtual, cor, forma: "circulo" },
    { nome: "Período anterior", cor, opacidade: 0.3 },
  ];
  const seletor = (
    <Select
      aria-label={`Agrupamento de ${titulo}`}
      className="w-32"
      value={granularidade}
      options={GRANULARIDADES}
      onValueChange={setGranularidade}
    />
  );
  const hoje = useHojeParcial();
  const plot = { dados, granularidade, nomeAtual, cor, formatValor, formatEixo, larguraEixo, eixoDesdeZero, hoje };

  return (
    <Card className={`min-w-0 ${className}`}>
      <CardHeader>
        <div>
          <CardTitle>{titulo}</CardTitle>
          <div className="[[data-baixo]_&]:hidden">
            <LegendaGrafico itens={legenda} />
          </div>
        </div>
        {/* Card estreito: o agrupamento fica só na janela ampliada (clique no gráfico). */}
        <div className="[[data-estreito]_&]:hidden">{seletor}</div>
      </CardHeader>

      <ExpandirGrafico
        className={`relative ${alturaGrafico} px-1 pb-2 pt-1`}
        ocupado={carregando}
        titulo={titulo}
        descricao={`${nomeAtual} contra o período anterior, em agrupamento ${GRANULARIDADES.find((opcao) => opcao.value === granularidade)!.label.toLowerCase()}.`}
        legenda={<LegendaGrafico itens={legenda} grande />}
        filtros={seletor}
        desabilitado={!temDados || carregando}
        detalhe={<EvolucaoPlot {...plot} detalhado />}
      >
        {carregando && !temDados ? (
          <div className="h-full" />
        ) : !temDados ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            Sem dados no período
          </div>
        ) : (
          <EvolucaoPlot {...plot} detalhado={false} />
        )}
        <LoadingOverlay ativo={carregando} className="rounded-b-2xl" />
      </ExpandirGrafico>
    </Card>
  );
}
