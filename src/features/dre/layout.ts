import type { Fonte } from "@/lib/acesso";
import type { Layout, Limites } from "@/lib/layout";

/**
 * Layout padrão da tela de DRE (D43): grade de 12 colunas. `coluna`/`linha` = canto superior esquerdo;
 * `altura` em unidades de linha. Ao mudar ids ou a estrutura, suba a `versao`.
 */
export const LAYOUT_PADRAO: Layout = {
  versao: 1,
  itens: [
    { id: "kpis", coluna: 0, linha: 0, largura: 12, altura: 3, visivel: true },
    { id: "dre", coluna: 0, linha: 3, largura: 8, altura: 9, visivel: true },
    { id: "cascata", coluna: 8, linha: 3, largura: 4, altura: 9, visivel: true },
    { id: "evolucao", coluna: 0, linha: 12, largura: 7, altura: 5, visivel: true },
    { id: "despesas", coluna: 7, linha: 12, largura: 5, altura: 5, visivel: true },
  ],
  blocos: {
    kpis: ["receita-liquida", "lucro-bruto", "despesas", "lucro-liquido"].map((id) => ({
      id,
      coluna: 0,
      linha: 0,
      largura: 1,
      altura: 1,
      visivel: true,
    })),
  },
};

/** Tamanhos mínimo e máximo de cada card (colunas × linhas). */
export const LIMITES: Limites = {
  kpis: { min: { largura: 4, altura: 2 }, max: { largura: 12, altura: 10 } },
  dre: { min: { largura: 6, altura: 5 }, max: { largura: 12, altura: 24 } },
  cascata: { min: { largura: 3, altura: 5 }, max: { largura: 8, altura: 14 } },
  evolucao: { min: { largura: 4, altura: 4 }, max: { largura: 12, altura: 12 } },
  despesas: { min: { largura: 4, altura: 4 }, max: { largura: 12, altura: 20 } },
};

export const ROTULOS: Record<string, string> = {
  kpis: "Indicadores",
  dre: "DRE",
  cascata: "Da Receita ao Lucro",
  evolucao: "Evolução do Resultado",
  despesas: "Despesas por Item",
};

/** Fontes de dados por card (D46): todos leem a DRE gerencial, que a tela inteira já exige (`TELAS`). */
export const FONTES: Record<string, readonly Fonte[]> = {};
