"use client";

import { Bar, BarChart, Cell, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { DEBOUNCE_GRAFICO, propsEixoX, propsEixoY, propsGrade } from "@/components/charts/estilo";
import { ExpandirGrafico } from "@/components/charts/expandir-grafico";
import { LegendaGrafico, type ItemLegenda } from "@/components/charts/legenda-grafico";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingOverlay } from "@/components/ui/loading-overlay";
import { formatMoeda, formatMoedaCompacta, formatPercentual } from "@/lib/format";
import { sobreReceita, type PassoCascata } from "../compute";

const LEGENDA: ItemLegenda[] = [
  { nome: "Resultado", cor: "var(--chart-1)" },
  { nome: "Soma", cor: "var(--success)" },
  { nome: "Subtração", cor: "var(--error)" },
];

const corDoPasso = (passo: PassoCascata) => (passo.tipo === "total" ? "var(--chart-1)" : passo.tipo === "mais" ? "var(--success)" : "var(--error)");

type Dado = PassoCascata & { faixa: [number, number] };

function CascataPlot({ dados, receitaBruta, detalhado }: { dados: Dado[]; receitaBruta: number; detalhado: boolean }) {
  return (
    <ResponsiveContainer width="100%" height="100%" debounce={DEBOUNCE_GRAFICO}>
      <BarChart data={dados} layout="vertical" margin={{ top: 4, right: 12, bottom: 0, left: 4 }}>
        <CartesianGrid {...propsGrade(detalhado)} horizontal={false} vertical />
        <XAxis type="number" tickFormatter={formatMoedaCompacta} {...propsEixoX(detalhado)} />
        <YAxis type="category" dataKey="rotulo" width={detalhado ? 130 : 104} {...propsEixoY(detalhado)} />
        <ReferenceLine x={0} stroke="var(--border)" />
        <Tooltip
          cursor={{ fill: "var(--muted)", opacity: 0.35 }}
          content={({ active, payload }) => {
            const passo = payload?.[0]?.payload as Dado | undefined;
            if (!active || !passo) return null;
            return (
              <div className="min-w-48 rounded-lg border bg-popover p-2.5 text-xs text-popover-foreground shadow-lg">
                <div className="mb-1 font-semibold">{passo.rotulo}</div>
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">{passo.tipo === "menos" ? "Subtrai" : passo.tipo === "mais" ? "Soma" : "Valor"}</span>
                  <span className="font-semibold tabular-nums">{formatMoeda(passo.valor)}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">% da receita bruta</span>
                  <span className="font-semibold tabular-nums">{formatPercentual(sobreReceita(passo.valor, receitaBruta))}</span>
                </div>
                {passo.tipo !== "total" && (
                  <div className="mt-1 flex justify-between gap-4 border-t pt-1">
                    <span className="text-muted-foreground">Saldo depois</span>
                    <span className="font-semibold tabular-nums">{formatMoeda(passo.fim)}</span>
                  </div>
                )}
              </div>
            );
          }}
        />
        <Bar dataKey="faixa" maxBarSize={detalhado ? 28 : 18} isAnimationActive={false} radius={3}>
          {dados.map((dado) => (
            <Cell key={dado.id} fill={corDoPasso(dado)} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/**
 * Cascata da Receita Bruta ao Lucro Líquido: cada barra parte de onde a anterior terminou, então dá para ver
 * quanto cada linha da DRE tira (ou soma) até o lucro. Os percentuais são sobre a Receita Bruta.
 */
export function CascataCard({ passos, receitaBruta, rotuloPeriodo, carregando }: { passos: PassoCascata[]; receitaBruta: number; rotuloPeriodo: string; carregando: boolean }) {
  const dados: Dado[] = passos.map((passo) => ({ ...passo, faixa: [Math.min(passo.inicio, passo.fim), Math.max(passo.inicio, passo.fim)] }));
  const titulo = `Da Receita ao Lucro · ${rotuloPeriodo}`;
  const temDados = passos.length > 0 && receitaBruta > 0;

  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="min-w-0">
          <CardTitle>{titulo}</CardTitle>
          <LegendaGrafico itens={LEGENDA} />
        </div>
      </CardHeader>
      <ExpandirGrafico
        className="relative min-h-0 flex-1 px-1 pb-2 pt-1"
        ocupado={carregando}
        titulo={titulo}
        descricao="Cada barra parte de onde a anterior terminou: o que cada linha da DRE tira da receita até chegar ao lucro."
        legenda={<LegendaGrafico itens={LEGENDA} grande />}
        desabilitado={!temDados || carregando}
        detalhe={<CascataPlot dados={dados} receitaBruta={receitaBruta} detalhado />}
      >
        {!temDados ? (
          !carregando && <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Sem receita no período</div>
        ) : (
          <CascataPlot dados={dados} receitaBruta={receitaBruta} detalhado={false} />
        )}
        <LoadingOverlay ativo={carregando} className="rounded-b-2xl" />
      </ExpandirGrafico>
    </Card>
  );
}
