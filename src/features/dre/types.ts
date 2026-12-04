import type { Filial } from "@/lib/filtros";

/** Mês no formato YYYY-MM. */
export type Mes = string;

/** Com o que o período escolhido é comparado. */
export type Comparacao = "periodo-anterior" | "ano-anterior";

export type FiltrosDre = {
  /** Primeiro e último mês do período (YYYY-MM). */
  inicio: Mes;
  fim: Mes;
  filiais: number[];
  comparacao: Comparacao;
};

/**
 * Uma linha da DRE de um mês (soma das filiais escolhidas). `codigo` é o `id_geral` da `view_dre`:
 * 2 dígitos = linha principal, 5 = grupo, 8 = subgrupo, 13 = item.
 * `descricao` vem do VX como está (com o marcador "(=)", "(+)" ou "(-)").
 */
export type LinhaDreMes = {
  mes: Mes;
  codigo: string;
  descricao: string;
  valor: number;
};

export type DreResponse = { linhas: LinhaDreMes[] };

/** Meses com DRE e a receita bruta de cada um (para o "dados até" e para os filtros). */
export type OpcoesDreResponse = {
  filiais: Filial[];
  meses: { mes: Mes; receitaBruta: number }[];
};
