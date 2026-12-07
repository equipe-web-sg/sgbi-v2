"use client";

import Icon from "@mdi/react";
import { mdiMagnify, mdiStorefrontOutline } from "@mdi/js";
import { useDeferredValue, useState } from "react";
import { ExportarMenu } from "@/components/exportar-menu";
import { Delta } from "@/components/kpi/kpi-card";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Coluna } from "@/components/ui/data-table";
import { LoadingOverlay } from "@/components/ui/loading-overlay";
import { Segmented } from "@/components/ui/segmented";
import { InfoTooltip } from "@/components/ui/tooltip";
import { VerTodos } from "@/components/ui/ver-todos";
import { exportarTabela, type FormatoExportacao } from "@/lib/exportar";
import { formatMoeda, formatPercentual } from "@/lib/format";
import { comparar, sobreReceita, type ItemDeDespesa } from "../compute";
import { tabelaDeDespesas, type ContextoExportacao } from "../exportacao";

type Ordem = "valor" | "aumento";
const ORDENS: { value: Ordem; label: string }[] = [
  { value: "valor", label: "Maiores" },
  { value: "aumento", label: "Que mais subiram" },
];

const aumentoDe = (item: ItemDeDespesa) => item.valor - (item.comparacao ?? 0);

function colunas(receitaBruta: number, rotuloAtual: string): Coluna<ItemDeDespesa>[] {
  return [
    {
      id: "despesa",
      titulo: "Despesa",
      align: "left",
      cell: (item) => (
        <span className="flex flex-col leading-tight">
          <span>{item.descricao}</span>
          <span className="text-[11px] text-muted-foreground">{[item.grupo, item.subgrupo].filter(Boolean).join(" › ")}</span>
        </span>
      ),
      ordenar: (item) => item.descricao,
    },
    { id: "valor", titulo: rotuloAtual, cell: (item) => formatMoeda(item.valor), ordenar: (item) => item.valor },
    { id: "percentual", titulo: "% da receita", cell: (item) => formatPercentual(sobreReceita(item.valor, receitaBruta)), ordenar: (item) => item.valor },
    {
      id: "variacao",
      titulo: "Variação",
      cell: (item) => <Delta value={comparar.valor(item.valor, item.comparacao)} unidade="%" maiorMelhor={false} />,
      ordenar: (item) => comparar.valor(item.valor, item.comparacao),
    },
  ];
}

/** Despesas item a item (as folhas da linha Despesas da DRE): as maiores do período ou as que mais subiram. */
export function DespesasCard({
  itens,
  receitaBruta,
  rotuloAtual,
  contexto,
  carregando,
}: {
  itens: ItemDeDespesa[];
  receitaBruta: number;
  rotuloAtual: string;
  contexto: ContextoExportacao;
  carregando: boolean;
}) {
  const [ordem, setOrdem] = useState<Ordem>("valor");
  const [busca, setBusca] = useState("");
  const buscaAdiada = useDeferredValue(busca);
  const termo = buscaAdiada.trim().toLocaleLowerCase("pt-BR");

  const filtrados = itens
    .filter((item) => item.valor || item.comparacao)
    .filter((item) => !termo || `${item.descricao} ${item.grupo} ${item.subgrupo}`.toLocaleLowerCase("pt-BR").includes(termo));
  const ordenados =
    ordem === "valor"
      ? [...filtrados].sort((primeiro, segundo) => segundo.valor - primeiro.valor)
      : [...filtrados].sort((primeiro, segundo) => aumentoDe(segundo) - aumentoDe(primeiro)).filter((item) => aumentoDe(item) > 0);
  const exportar = (formato: FormatoExportacao) => exportarTabela(formato, tabelaDeDespesas(ordenados, contexto));

  const controles = (
    <>
      <Segmented label="Ordem das despesas" value={ordem} options={ORDENS} onChange={setOrdem} />
      <label className="relative">
        <span className="sr-only">Buscar despesa</span>
        <Icon path={mdiMagnify} size={0.75} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={busca}
          onChange={(evento) => setBusca(evento.target.value)}
          placeholder="Buscar despesa…"
          className="h-9 w-44 rounded-lg border bg-card pl-8 pr-3 text-sm shadow-xs outline-none focus-visible:border-primary"
        />
      </label>
      <ExportarMenu aoExportar={exportar} desabilitado={!ordenados.length || carregando} />
    </>
  );
  const tabela = (
    <DataTable
      colunas={colunas(receitaBruta, rotuloAtual)}
      linhas={ordenados}
      chave={(item) => item.chave}
      densidade="compacto"
      vazio={ordem === "aumento" && !termo ? "Nenhuma despesa subiu na comparação." : "Nenhuma despesa encontrada."}
    />
  );

  return (
    <Card className="h-full min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon path={mdiStorefrontOutline} size={0.9} className="text-primary" aria-hidden />
          Despesas por Item
          <InfoTooltip texto="Cada despesa lançada na linha Despesas da DRE, com o grupo a que pertence. Em 'Que mais subiram', só entram as que aumentaram em reais sobre o período de comparação." />
        </CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          <div className="[[data-baixo]_&]:hidden">
            <Segmented label="Ordem das despesas" value={ordem} options={ORDENS} onChange={setOrdem} />
          </div>
          <VerTodos
            titulo={`Despesas por Item · ${rotuloAtual}`}
            descricao="Todas as despesas do período, com o percentual da receita e a variação sobre a comparação."
            filtros={controles}
            desabilitado={!itens.length}
            carregando={carregando}
          >
            {tabela}
          </VerTodos>
        </div>
      </CardHeader>
      <div className="relative flex min-h-0 flex-1 flex-col px-3 pb-3 pt-2" aria-busy={carregando}>
        <div className="min-h-0 flex-1 overflow-auto rounded-xl border">{tabela}</div>
        <LoadingOverlay ativo={carregando} className="z-20 rounded-b-2xl" />
      </div>
    </Card>
  );
}
