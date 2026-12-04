/** Regras ajustáveis da tela de DRE (pendências P65 a P68 em docs/decisoes-e-pendencias.md). */
export const DRE_CONFIG = {
  /** Meses da evolução e dos minigráficos dos KPIs, terminando no último mês do período. */
  mesesDaEvolucao: 12,
  /** O período pode ter no máximo estes meses (a comparação e a evolução vêm da mesma consulta). */
  maximoDeMeses: 36,
} as const;

/**
 * Linhas principais da DRE do VX (`id_geral` de 2 dígitos): o plano é o mesmo em todos os clientes (P65), mas o
 * VX grava o texto sem acento ("Deducoes da Receita"); aqui vai o nome certo e o que cada linha significa
 * para a leitura (se aumentar é bom ou ruim).
 */
export type Natureza = "receita" | "deducao" | "custo" | "despesa" | "resultado";

export const LINHAS_PRINCIPAIS: Record<string, { rotulo: string; natureza: Natureza; ajuda: string }> = {
  "01": { rotulo: "Receita Bruta", natureza: "receita", ajuda: "Vendas do PDV e do faturamento, antes das deduções." },
  "02": { rotulo: "Deduções da Receita", natureza: "deducao", ajuda: "Devoluções de vendas e descontos condicionais." },
  "03": { rotulo: "Receita Líquida", natureza: "resultado", ajuda: "Receita Bruta menos as deduções." },
  "04": { rotulo: "CMV (Custo das Mercadorias Vendidas)", natureza: "custo", ajuda: "Custo dos produtos vendidos no período." },
  "05": { rotulo: "Lucro Bruto", natureza: "resultado", ajuda: "Receita Líquida menos o CMV." },
  "06": { rotulo: "Outros Recebimentos", natureza: "receita", ajuda: "Juros recebidos, descontos obtidos em boletos e outros recebimentos." },
  "07": { rotulo: "Outras Deduções", natureza: "deducao", ajuda: "Perdas, uso e consumo, descontos concedidos e outras deduções." },
  "08": { rotulo: "Despesas", natureza: "despesa", ajuda: "Despesas operacionais, não operacionais, impostos sobre a receita e IRPJ/CSLL." },
  "09": { rotulo: "Lucro Líquido", natureza: "resultado", ajuda: "Lucro Bruto, mais outros recebimentos, menos outras deduções e despesas." },
};

/** Código da linha de onde vêm os percentuais (Receita Bruta, como na `view_dre`). */
export const CODIGO_RECEITA_BRUTA = "01";
