import { formatMesAno } from "@/lib/format";
import type { TabelaExportavel } from "@/lib/exportar";
import { comparar, sobreReceita, type ItemDeDespesa, type NoDre } from "./compute";
import type { Mes } from "./types";

/** "jul/2026" ou "jan/2026 a jul/2026". */
export function rotuloDoPeriodo(inicio: Mes, fim: Mes): string {
  return inicio === fim ? formatMesAno(inicio) : `${formatMesAno(inicio)} a ${formatMesAno(fim)}`;
}

/** Nome do arquivo sem acento nem espaço: `dre-2026-07` ou `dre-2026-01-a-2026-07`. */
export function nomeDoArquivo(prefixo: string, inicio: Mes, fim: Mes): string {
  return inicio === fim ? `${prefixo}-${inicio}` : `${prefixo}-${inicio}-a-${fim}`;
}

export type ContextoExportacao = {
  periodo: string;
  comparacao: string;
  /** Texto do filtro de filiais ("Todas as filiais", "Filiais: SUPERALVO - MATRIZ, ..."). */
  filiais: string;
  receitaBruta: { atual: number; comparacao: number | null };
  inicio: Mes;
  fim: Mes;
};

const detalhesDe = (contexto: ContextoExportacao) => [
  `Período: ${contexto.periodo} · comparado com ${contexto.comparacao}`,
  contexto.filiais,
  "Percentuais sobre a Receita Bruta do período. Valores como na DRE do VX (despesas e deduções positivas).",
];

/** Linhas visíveis da tabela da DRE (o que está na tela). */
export function tabelaDaDre(linhas: readonly NoDre[], contexto: ContextoExportacao): TabelaExportavel {
  return {
    nome: nomeDoArquivo("dre", contexto.inicio, contexto.fim),
    titulo: `DRE · ${contexto.periodo}`,
    detalhes: detalhesDe(contexto),
    colunas: [
      { titulo: "Descrição", tipo: "texto" },
      { titulo: contexto.periodo, tipo: "moeda" },
      { titulo: "% da Receita", tipo: "percentual" },
      { titulo: contexto.comparacao, tipo: "moeda" },
      { titulo: "% da Receita (comp.)", tipo: "percentual" },
      { titulo: "Variação (R$)", tipo: "moeda" },
      { titulo: "Variação (%)", tipo: "variacao" },
    ],
    linhas: linhas.map((no) => ({
      celulas: [
        no.descricao,
        no.valor,
        sobreReceita(no.valor, contexto.receitaBruta.atual),
        no.comparacao,
        no.comparacao == null ? null : sobreReceita(no.comparacao, contexto.receitaBruta.comparacao),
        no.comparacao == null ? null : Math.round((no.valor - no.comparacao) * 100) / 100,
        comparar.valor(no.valor, no.comparacao),
      ],
      nivel: no.nivel,
      destaque: no.nivel === 0 && no.natureza === "resultado",
      // Como na tela: só as linhas de baixo levam (+) ou (-); as de soma ("=") não.
      marcador: no.nivel > 0 && (no.marcador === "+" || no.marcador === "-") ? no.marcador : undefined,
    })),
  };
}

/** Despesas por item, na ordem em que aparecem na tela. */
export function tabelaDeDespesas(itens: readonly ItemDeDespesa[], contexto: ContextoExportacao): TabelaExportavel {
  return {
    nome: nomeDoArquivo("dre-despesas", contexto.inicio, contexto.fim),
    titulo: `Despesas por item · ${contexto.periodo}`,
    detalhes: detalhesDe(contexto),
    colunas: [
      { titulo: "Despesa", tipo: "texto" },
      { titulo: "Grupo", tipo: "texto" },
      { titulo: contexto.periodo, tipo: "moeda" },
      { titulo: "% da Receita", tipo: "percentual" },
      { titulo: contexto.comparacao, tipo: "moeda" },
      { titulo: "Variação (R$)", tipo: "moeda" },
      { titulo: "Variação (%)", tipo: "variacao" },
    ],
    linhas: itens.map((item) => ({
      celulas: [
        item.descricao,
        [item.grupo, item.subgrupo].filter(Boolean).join(" › "),
        item.valor,
        sobreReceita(item.valor, contexto.receitaBruta.atual),
        item.comparacao,
        item.comparacao == null ? null : Math.round((item.valor - item.comparacao) * 100) / 100,
        comparar.valor(item.valor, item.comparacao),
      ],
    })),
  };
}
