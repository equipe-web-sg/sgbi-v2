"use client";

import Icon from "@mdi/react";
import { mdiChevronRight, mdiFileTableOutline, mdiUnfoldLessHorizontal, mdiUnfoldMoreHorizontal } from "@mdi/js";
import { useState } from "react";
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
import { abrirAte, achatar, comparar, maiorEhMelhor, sobreReceita, type Marcador, type NoDre } from "../compute";
import { tabelaDaDre, type ContextoExportacao } from "../exportacao";

type Detalhe = "resumo" | "grupos" | "itens";

const DETALHES: { value: Detalhe; label: string }[] = [
  { value: "resumo", label: "Resumo" },
  { value: "grupos", label: "Grupos" },
  { value: "itens", label: "Detalhado" },
];
/** Quantos níveis ficam abertos em cada detalhe. */
const NIVEIS_ABERTOS: Record<Detalhe, number> = { resumo: 0, grupos: 1, itens: 99 };

const BOTAO =
  "flex h-9 items-center gap-1.5 rounded-lg border bg-card px-3 text-sm font-medium shadow-xs transition-colors hover:border-primary/60 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50";

const SEM_VALOR = <span className="text-muted-foreground">—</span>;

/** "(+)" verde, "(−)" vermelho; as linhas de soma ("=") não levam marcador, já são em negrito. */
function MarcadorDaLinha({ marcador }: { marcador: Marcador | null }) {
  if (marcador === "+") return <span className="mr-1 text-success" aria-label="soma">(+)</span>;
  if (marcador === "-") return <span className="mr-1 text-error" aria-label="subtração">(−)</span>;
  return null;
}

function colunasDaDre({
  abertas,
  alternar,
  receita,
  rotuloAtual,
  rotuloComparacao,
}: {
  abertas: ReadonlySet<string>;
  alternar: (chave: string) => void;
  receita: { atual: number; comparacao: number | null };
  rotuloAtual: string;
  rotuloComparacao: string;
}): Coluna<NoDre>[] {
  const destaque = (no: NoDre) => (no.nivel === 0 ? "font-semibold" : "");
  const valor = (numero: number | null) => (numero == null ? SEM_VALOR : formatMoeda(numero));
  const diferenca = (no: NoDre) => (no.comparacao == null ? null : Math.round((no.valor - no.comparacao) * 100) / 100);

  return [
    {
      id: "descricao",
      titulo: "Descrição",
      align: "left",
      cell: (no) => {
        const aberto = abertas.has(no.chave);
        return (
          <span className="flex items-center gap-1" style={{ paddingLeft: `${no.nivel * 1.1}rem` }}>
            {no.filhos.length ? (
              <button
                type="button"
                onClick={() => alternar(no.chave)}
                aria-expanded={aberto}
                aria-label={`${aberto ? "Recolher" : "Expandir"} ${no.descricao}`}
                className="flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Icon path={mdiChevronRight} size={0.7} className={`transition-transform ${aberto ? "rotate-90" : ""}`} />
              </button>
            ) : (
              <span className="w-5 shrink-0" />
            )}
            <span className={destaque(no)}>
              <MarcadorDaLinha marcador={no.nivel === 0 ? null : no.marcador} />
              {no.descricao}
            </span>
          </span>
        );
      },
    },
    { id: "valor", titulo: rotuloAtual, subtitulo: "Valor", divisor: true, className: "min-w-32", cell: (no) => <span className={destaque(no)}>{valor(no.valor)}</span> },
    {
      id: "percentual",
      titulo: rotuloAtual,
      subtitulo: "% da receita",
      dica: "Percentual sobre a Receita Bruta do período",
      className: "min-w-28",
      cell: (no) => formatPercentual(sobreReceita(no.valor, receita.atual)),
    },
    { id: "valor-comparacao", titulo: rotuloComparacao, subtitulo: "Valor", divisor: true, className: "min-w-32", cell: (no) => valor(no.comparacao) },
    {
      id: "percentual-comparacao",
      titulo: rotuloComparacao,
      subtitulo: "% da receita",
      dica: "Percentual sobre a Receita Bruta do período de comparação",
      className: "min-w-28",
      cell: (no) => (no.comparacao == null ? SEM_VALOR : formatPercentual(sobreReceita(no.comparacao, receita.comparacao))),
    },
    {
      id: "variacao-valor",
      titulo: "Variação",
      subtitulo: "R$",
      divisor: true,
      className: "min-w-32",
      cell: (no) => {
        const delta = diferenca(no);
        if (delta == null) return SEM_VALOR;
        const bom = delta === 0 ? null : delta > 0 === maiorEhMelhor(no.natureza);
        return <span className={bom == null ? "text-muted-foreground" : bom ? "text-success" : "text-error"}>{formatMoeda(delta)}</span>;
      },
    },
    {
      id: "variacao-percentual",
      titulo: "Variação",
      subtitulo: "%",
      className: "min-w-24",
      cell: (no) => <Delta value={comparar.valor(no.valor, no.comparacao)} unidade="%" maiorMelhor={maiorEhMelhor(no.natureza)} />,
    },
  ];
}

/**
 * DRE em árvore: linhas principais (Receita Bruta ... Lucro Líquido), com os grupos, subgrupos e itens de cada uma,
 * o período, a comparação e a variação. O que está na tela é o que sai na exportação (PDF, Excel e CSV).
 */
export function DreTable({
  arvore,
  receita,
  rotuloAtual,
  rotuloComparacao,
  contexto,
  carregando,
}: {
  arvore: NoDre[];
  receita: { atual: number; comparacao: number | null };
  rotuloAtual: string;
  rotuloComparacao: string;
  contexto: ContextoExportacao;
  carregando: boolean;
}) {
  const [detalhe, setDetalhe] = useState<Detalhe>("resumo");
  const [abertas, setAbertas] = useState<ReadonlySet<string>>(new Set());

  const alternar = (chave: string) =>
    setAbertas((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(chave)) proximo.delete(chave);
      else proximo.add(chave);
      return proximo;
    });
  const escolherDetalhe = (novo: Detalhe) => {
    setDetalhe(novo);
    setAbertas(abrirAte(arvore, NIVEIS_ABERTOS[novo]));
  };

  const linhas = achatar(arvore, abertas);
  // Com tudo aberto o botão vira "Recolher todos"; com só algumas linhas abertas, o primeiro clique abre o resto.
  const expansiveis = abrirAte(arvore, 99);
  const tudoAberto = expansiveis.size > 0 && [...expansiveis].every((chave) => abertas.has(chave));
  const vazio = !arvore.length;
  const exportar = (formato: FormatoExportacao) => exportarTabela(formato, tabelaDaDre(linhas, contexto));

  // Os controles são os mesmos no card e na janela "Ver todos" (o estado é do card).
  const controles = (
    <>
      <Segmented label="Detalhe da DRE" value={detalhe} options={DETALHES} onChange={escolherDetalhe} />
      <button type="button" onClick={() => escolherDetalhe(tudoAberto ? "resumo" : "itens")} disabled={vazio} className={BOTAO}>
        <Icon path={tudoAberto ? mdiUnfoldLessHorizontal : mdiUnfoldMoreHorizontal} size={0.75} aria-hidden />
        {tudoAberto ? "Recolher todos" : "Expandir todos"}
      </button>
      <ExportarMenu aoExportar={exportar} desabilitado={vazio || carregando} />
    </>
  );
  const tabela = (
    <DataTable
      colunas={colunasDaDre({ abertas, alternar, receita, rotuloAtual, rotuloComparacao })}
      linhas={linhas}
      chave={(no) => no.chave}
      vazio="Sem DRE no período e nas filiais escolhidos."
      classeLinha={(no) => (no.nivel === 0 && no.natureza === "resultado" ? "bg-secondary/50" : "")}
    />
  );
  const titulo = `DRE · ${rotuloAtual}`;

  return (
    <Card className="h-full min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon path={mdiFileTableOutline} size={0.9} className="text-primary" aria-hidden />
          {titulo}
          <InfoTooltip texto="Demonstração do Resultado do Exercício: da Receita Bruta ao Lucro Líquido, como a DRE gerencial do VX. Os valores de deduções, custos e despesas aparecem positivos, com (−) na frente. Abra uma linha para ver os grupos e os itens dela." />
        </CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          {controles}
          <VerTodos
            titulo={titulo}
            descricao="Use a seta de cada linha para abrir os grupos e os itens; a exportação leva o que está aberto."
            filtros={controles}
            desabilitado={vazio}
            carregando={carregando}
          >
            {tabela}
          </VerTodos>
        </div>
      </CardHeader>

      <div className="relative flex min-h-0 flex-1 flex-col px-3 pb-3 pt-2" aria-busy={carregando}>
        <div className="min-h-0 flex-1 overflow-auto rounded-xl border">{tabela}</div>
        {/* z-20: acima do cabeçalho fixo (sticky) da tabela. */}
        <LoadingOverlay ativo={carregando} className="z-20 rounded-b-2xl" />
      </div>
    </Card>
  );
}
