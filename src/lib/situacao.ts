import { formatDecimal } from "./format";

export type Situacao = "bom" | "atencao" | "critico";

export const SITUACOES = ["bom", "atencao", "critico"] as const satisfies readonly Situacao[];

export const ROTULO_SITUACAO: Record<Situacao, string> = { bom: "Bom", atencao: "Atenção", critico: "Crítico" };

export type Limites = { bom: number; atencao: number };

export type ParametrosSituacao = {
  compraSobreVenda: Limites;
  atingimentoMeta: Limites;
  margem: Limites;
};

export type IndicadorSituacao = keyof ParametrosSituacao;

export const PARAMETROS_PADRAO: ParametrosSituacao = {
  compraSobreVenda: { bom: 2, atencao: 6 },
  atingimentoMeta: { bom: 100, atencao: 95 },
  margem: { bom: 0.5, atencao: 2 },
};

type Indicador = {
  relatorio: string;
  titulo: string;
  descricao: string;
  unidade: "%" | "p.p.";
  corte: "minimo" | "maximo";
  campos: Record<keyof Limites, string>;
};

export const INDICADORES: Record<IndicadorSituacao, Indicador> = {
  compraSobreVenda: {
    relatorio: "Painel Executivo",
    titulo: "Compra sobre Venda",
    descricao:
      "Variação da compra sobre venda contra o período de comparação, para mais ou para menos. Também define os alertas de departamento crítico.",
    unidade: "p.p.",
    corte: "maximo",
    campos: { bom: "Bom com variação de até", atencao: "Atenção com variação de até" },
  },
  atingimentoMeta: {
    relatorio: "Metas",
    titulo: "Atingimento da Meta",
    descricao:
      "Venda realizada dividida pela meta esperada até a data de referência. Também define os departamentos em risco e os de melhor desempenho.",
    unidade: "%",
    corte: "minimo",
    campos: { bom: "Bom a partir de", atencao: "Atenção a partir de" },
  },
  margem: {
    relatorio: "Metas",
    titulo: "Margem Bruta",
    descricao: "Distância da margem atual para a meta de margem. Margem igual ou acima da meta é sempre Bom.",
    unidade: "p.p.",
    corte: "maximo",
    campos: { bom: "Bom com margem abaixo da meta em até", atencao: "Atenção com margem abaixo da meta em até" },
  },
};

export const IDS_INDICADORES = Object.keys(INDICADORES) as IndicadorSituacao[];

export function classificar(valor: number, limites: Limites, corte: Indicador["corte"]): Situacao {
  const atendeInclusive = (limite: number) => (corte === "minimo" ? valor >= limite : valor <= limite);
  if (atendeInclusive(limites.bom)) return "bom";
  if (atendeInclusive(limites.atencao)) return "atencao";
  return "critico";
}

const MAXIMO = 1000;

export function erroDosLimites(id: IndicadorSituacao, limites: { bom: unknown; atencao: unknown }): string | null {
  const { bom, atencao } = limites;
  if (typeof bom !== "number" || typeof atencao !== "number" || !Number.isFinite(bom) || !Number.isFinite(atencao)) {
    return "Preencha os dois valores com números.";
  }
  if (bom < 0 || atencao < 0 || bom > MAXIMO || atencao > MAXIMO) return `Use valores de 0 a ${MAXIMO}.`;
  if (INDICADORES[id].corte === "minimo") {
    return atencao < bom ? null : "O início do Atenção precisa ser menor que o início do Bom.";
  }
  return atencao > bom ? null : "O limite do Atenção precisa ser maior que o do Bom.";
}

const duasCasas = (valor: number) => Math.round(valor * 100) / 100;

export function lerParametros(entrada: unknown): { parametros: ParametrosSituacao } | { erro: string } {
  if (typeof entrada !== "object" || entrada === null) return { erro: "Parametrização inválida." };
  const parametros = {} as ParametrosSituacao;
  for (const id of IDS_INDICADORES) {
    const bruto = (entrada as Record<string, unknown>)[id];
    if (typeof bruto !== "object" || bruto === null) return { erro: `Faltam os limites de ${INDICADORES[id].titulo}.` };
    const { bom, atencao } = bruto as Record<string, unknown>;
    const limites = {
      bom: typeof bom === "number" ? duasCasas(bom) : bom,
      atencao: typeof atencao === "number" ? duasCasas(atencao) : atencao,
    };
    const erro = erroDosLimites(id, limites);
    if (erro) return { erro: `${INDICADORES[id].titulo}: ${erro}` };
    parametros[id] = limites as Limites;
  }
  return { parametros };
}

export function numeroDigitado(texto: string): number | null {
  const limpo = texto.trim();
  const comMilhar = /^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(limpo);
  if (!comMilhar && !/^\d+([.,]\d+)?$/.test(limpo)) return null;
  const valor = Number((comMilhar ? limpo.replaceAll(".", "") : limpo).replace(",", "."));
  return Number.isFinite(valor) ? valor : null;
}

export function criterios(id: IndicadorSituacao, limites: Limites): Record<Situacao, string> {
  const bom = formatDecimal(limites.bom);
  const atencao = formatDecimal(limites.atencao);
  switch (id) {
    case "compraSobreVenda":
      return {
        bom: `a variação, para mais ou para menos, é de até ${bom} p.p.`,
        atencao: `a variação passa de ${bom} p.p. e vai até ${atencao} p.p.`,
        critico: `a variação passa de ${atencao} p.p.`,
      };
    case "atingimentoMeta":
      return {
        bom: `o realizado é ${bom}% ou mais da meta esperada até a data.`,
        atencao: `o realizado vai de ${atencao}% até menos de ${bom}% da meta esperada até a data.`,
        critico: `o realizado está abaixo de ${atencao}% da meta esperada até a data.`,
      };
    case "margem":
      return {
        bom: `a margem está acima da meta ou até ${bom} p.p. abaixo dela.`,
        atencao: `a margem está mais de ${bom} p.p. e até ${atencao} p.p. abaixo da meta.`,
        critico: `a margem está mais de ${atencao} p.p. abaixo da meta.`,
      };
  }
}
