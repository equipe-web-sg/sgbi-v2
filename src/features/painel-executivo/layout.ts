import type { Fonte } from "@/lib/acesso";
import type { EntradaHoje } from "@/lib/hoje";
import type { Layout, Limites } from "@/lib/layout";

/**
 * Layout padrão do Painel Executivo (D43): grade de 12 colunas; `altura` em
 * unidades de linha (a unidade é calculada para o padrão ocupar a tela sem rolar).
 * `coluna`/`linha` = coluna e linha do canto superior esquerdo. Ao mudar ids ou a estrutura, suba a `versao` (o salvo antigo é descartado).
 * O KPI `descontos` está fora do padrão (sem cálculo definido, P-descontos): o código segue em `kpi-grid.tsx`, mas ele não aparece nem na lista de ocultos.
 */
export const LAYOUT_PADRAO: Layout = {
  versao: 5,
  itens: [
    { id: "kpis", coluna: 0, linha: 0, largura: 12, altura: 5, visivel: true },
    { id: "evolucao-venda", coluna: 0, linha: 5, largura: 4, altura: 6, visivel: true },
    { id: "evolucao-margem", coluna: 4, linha: 5, largura: 4, altura: 6, visivel: true },
    { id: "meta", coluna: 8, linha: 5, largura: 4, altura: 6, visivel: true },
    { id: "departamentos", coluna: 0, linha: 11, largura: 8, altura: 7, visivel: true },
    { id: "alertas", coluna: 8, linha: 11, largura: 4, altura: 7, visivel: true },
  ],
  blocos: {
    kpis: [
      "venda",
      "lucro-bruto",
      "margem-bruta",
      "despesas-operacionais",
      "resultado-operacional",
      "venda-vs-meta",
      "ticket-medio",
      "compra-sobre-venda",
      "cancelamentos",
      // "descontos": oculto até o cálculo ser definido (ver comentário acima).
    ].map((id) => ({ id, coluna: 0, linha: 0, largura: id === "venda-vs-meta" ? 2 : 1, altura: 1, visivel: true })),
  },
};

/** Tamanhos mínimo e máximo de cada card (colunas × linhas). */
export const LIMITES: Limites = {
  kpis: { min: { largura: 4, altura: 3 }, max: { largura: 12, altura: 10 } },
  "evolucao-venda": { min: { largura: 3, altura: 4 }, max: { largura: 12, altura: 12 } },
  "evolucao-margem": { min: { largura: 3, altura: 4 }, max: { largura: 12, altura: 12 } },
  meta: { min: { largura: 3, altura: 5 }, max: { largura: 8, altura: 10 } },
  departamentos: { min: { largura: 5, altura: 4 }, max: { largura: 12, altura: 20 } },
  alertas: { min: { largura: 3, altura: 4 }, max: { largura: 12, altura: 20 } },
};

export const ROTULOS: Record<string, string> = {
  kpis: "Indicadores",
  "evolucao-venda": "Evolução da Venda",
  "evolucao-margem": "Evolução da Margem Bruta",
  meta: "Venda vs Meta (acumulado)",
  departamentos: "Compra sobre Venda",
  alertas: "Alertas e Pontos de Atenção",
};

/**
 * Fontes de dados de cada card e KPI (`kpis:<id>`), D46: na plataforma que não
 * envia alguma delas ao banco do BI, o card fica desabilitado. A tela inteira
 * exige `venda` (`TELAS` em `src/lib/acesso.ts`).
 */
export const FONTES: Record<string, readonly Fonte[]> = {
  "evolucao-venda": ["venda"],
  "evolucao-margem": ["venda"],
  meta: ["metas", "venda"],
  departamentos: ["venda", "compra"],
  // Os alertas comparam venda, despesas, cancelamentos (sobre a venda PDV) e compra sobre venda.
  alertas: ["venda", "pdv", "cancelamentos", "despesas", "compra"],
  "kpis:venda": ["venda"],
  "kpis:lucro-bruto": ["venda"],
  "kpis:margem-bruta": ["venda"],
  "kpis:despesas-operacionais": ["despesas", "venda"],
  "kpis:resultado-operacional": ["despesas", "venda"],
  "kpis:venda-vs-meta": ["metas", "venda"],
  "kpis:ticket-medio": ["pdv"],
  "kpis:compra-sobre-venda": ["compra", "venda"],
  "kpis:cancelamentos": ["cancelamentos", "pdv"],
  "kpis:descontos": ["pdv"],
};

const INCLUI: EntradaHoje = { tipo: "inclui" };
const SO_PDV: EntradaHoje = { tipo: "parcial", nota: "Considera só o PDV: cupons e itens não existem no faturamento." };

/**
 * O que cada card faz com os dados de hoje (D56, `docs/dados-do-dia.md`): `inclui` soma hoje ao banco,
 * `parcial` soma só parte (a `nota` diz o que fica de fora) e `nao` fica só com o banco até a última carga.
 * Compras, despesas e cancelamentos só chegam na carga da noite: os indicadores que dependem deles ficam
 * inteiros até ontem (somar só a venda de hoje faria a razão melhorar durante o dia sem nada ter mudado).
 * Cada card e KPI do layout padrão precisa estar aqui (há um teste).
 */
export const HOJE: Record<string, EntradaHoje> = {
  "evolucao-venda": INCLUI,
  "evolucao-margem": INCLUI,
  meta: { tipo: "parcial", nota: "A meta vem do banco e não muda no dia; só o realizado soma hoje." },
  departamentos: {
    tipo: "nao",
    nota: "A compra só chega na carga da noite; a venda da tabela também vai só até a última carga, para não descasar da compra.",
  },
  alertas: {
    tipo: "parcial",
    nota: "Só o alerta de margem bruta usa os dados de hoje; compra, despesas e cancelamentos ficam até a última carga.",
  },
  "kpis:venda": INCLUI,
  "kpis:lucro-bruto": INCLUI,
  "kpis:margem-bruta": INCLUI,
  "kpis:despesas-operacionais": {
    tipo: "nao",
    nota: "As despesas só chegam na carga da noite; para o percentual sobre a venda não ficar distorcido, a venda também vai só até a última carga.",
  },
  "kpis:resultado-operacional": {
    tipo: "nao",
    nota: "O resultado é o lucro bruto menos as despesas, que só chegam na carga da noite; o lucro bruto também vai só até a última carga.",
  },
  "kpis:venda-vs-meta": { tipo: "inclui", nota: "A meta vem do banco e não muda no dia; só o realizado soma hoje." },
  "kpis:ticket-medio": SO_PDV,
  "kpis:compra-sobre-venda": {
    tipo: "nao",
    nota: "A compra só chega na carga da noite; para a razão não ficar distorcida, a venda também vai só até a última carga.",
  },
  "kpis:cancelamentos": {
    tipo: "nao",
    nota: "Os cancelamentos só chegam na carga da noite; o percentual sobre a venda PDV usa a venda até a última carga.",
  },
  "kpis:descontos": { tipo: "nao", nota: "Os descontos só chegam na carga da noite." },
};
