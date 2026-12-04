import { diferencaPp, percentual, variacao } from "@/lib/calc";
import { CODIGO_RECEITA_BRUTA, LINHAS_PRINCIPAIS, type Natureza } from "./config";
import type { Comparacao, LinhaDreMes, Mes } from "./types";

export type Marcador = "+" | "-" | "=";

/** Profundidade de cada linha pelo tamanho do `id_geral`: principal, grupo, subgrupo (só nas despesas) e item. */
const NIVEL_POR_TAMANHO: Record<number, number> = { 2: 0, 5: 1, 8: 2, 13: 3 };
const TAMANHOS = [2, 5, 8, 13];

/** Uma linha da DRE no período, com o mesmo período de comparação e as linhas filhas. */
export type NoDre = {
  /** `codigo|descricao`: o VX repete o `id_geral` 02004 para duas linhas diferentes. */
  chave: string;
  codigo: string;
  descricao: string;
  marcador: Marcador | null;
  nivel: number;
  natureza: Natureza;
  valor: number;
  /** `null` quando a tela está sem comparação. */
  comparacao: number | null;
  filhos: NoDre[];
};

const arredondar = (valor: number) => Math.round(valor * 100) / 100;

/** Mês (YYYY-MM) `quantidade` meses depois (ou antes, se negativa). */
export function deslocarMes(mes: Mes, quantidade: number): Mes {
  const [ano, numeroMes] = mes.split("-").map(Number);
  return new Date(Date.UTC(ano, numeroMes - 1 + quantidade, 1)).toISOString().slice(0, 7);
}

/** Meses de `inicio` a `fim`, inclusive. */
export function mesesEntre(inicio: Mes, fim: Mes): Mes[] {
  const meses: Mes[] = [];
  for (let mes = inicio; mes <= fim; mes = deslocarMes(mes, 1)) meses.push(mes);
  return meses;
}

/** Período de comparação: o mesmo número de meses logo antes, ou o mesmo período um ano antes. */
export function periodoDeComparacao(inicio: Mes, fim: Mes, comparacao: Comparacao): { inicio: Mes; fim: Mes } {
  if (comparacao === "ano-anterior") return { inicio: deslocarMes(inicio, -12), fim: deslocarMes(fim, -12) };
  const quantidade = mesesEntre(inicio, fim).length;
  return { inicio: deslocarMes(inicio, -quantidade), fim: deslocarMes(fim, -quantidade) };
}

/** "    (-) Devolucao de Vendas" → marcador "-" e texto "Devolucao de Vendas". */
export function interpretarDescricao(descricao: string): { marcador: Marcador | null; texto: string } {
  const partes = /^\s*\(([=+-])\)\s*([\s\S]*)$/.exec(descricao);
  const texto = (partes ? partes[2] : descricao).replace(/\s+/g, " ").trim();
  return { marcador: (partes?.[1] as Marcador | undefined) ?? null, texto };
}

/** Código da linha de cima (grupo de um item, linha principal de um grupo), se existir no conjunto. */
function codigoDoPai(codigo: string, existentes: ReadonlySet<string>): string | null {
  for (const tamanho of [...TAMANHOS].reverse()) {
    if (tamanho >= codigo.length) continue;
    const candidato = codigo.slice(0, tamanho);
    if (existentes.has(candidato)) return candidato;
  }
  return null;
}

function somar(linhas: readonly LinhaDreMes[], meses: ReadonlySet<Mes>): Map<string, { codigo: string; descricao: string; valor: number }> {
  const totais = new Map<string, { codigo: string; descricao: string; valor: number }>();
  for (const linha of linhas) {
    if (!meses.has(linha.mes) || !(linha.codigo.length in NIVEL_POR_TAMANHO)) continue;
    const chave = `${linha.codigo}|${linha.descricao}`;
    const atual = totais.get(chave);
    if (atual) atual.valor += linha.valor;
    else totais.set(chave, { codigo: linha.codigo, descricao: linha.descricao, valor: linha.valor });
  }
  return totais;
}

/**
 * Árvore da DRE do período (e da comparação, quando há): linhas principais → grupos → subgrupos → itens, na ordem
 * do `id_geral`. Os valores já vêm somados e fechados pelo VX em cada nível; aqui só se somam os meses.
 */
export function montarArvore(linhas: readonly LinhaDreMes[], periodo: readonly Mes[], comparacao: readonly Mes[] | null): NoDre[] {
  const atual = somar(linhas, new Set(periodo));
  const anterior = comparacao ? somar(linhas, new Set(comparacao)) : null;
  const chaves = new Set([...atual.keys(), ...(anterior?.keys() ?? [])]);
  const ordenadas = [...chaves].sort((primeira, segunda) => {
    const [codigoA, descricaoA] = primeira.split("|");
    const [codigoB, descricaoB] = segunda.split("|");
    return codigoA === codigoB ? descricaoA.localeCompare(descricaoB, "pt-BR") : codigoA.localeCompare(codigoB);
  });

  const existentes = new Set(ordenadas.map((chave) => chave.split("|")[0]));
  const nos = new Map<string, NoDre>();
  const porCodigo = new Map<string, NoDre>();
  const raizes: NoDre[] = [];

  for (const chave of ordenadas) {
    const linha = atual.get(chave) ?? anterior!.get(chave)!;
    const { marcador, texto } = interpretarDescricao(linha.descricao);
    const principal = LINHAS_PRINCIPAIS[linha.codigo.slice(0, 2)];
    const natureza = principal?.natureza ?? "despesa";
    const nivelDoCodigo = NIVEL_POR_TAMANHO[linha.codigo.length];
    const codigoPai = codigoDoPai(linha.codigo, existentes);
    const pai = codigoPai ? porCodigo.get(codigoPai) : null;
    // Profundidade real na árvore: uma linha sem o nível de cima (sem subgrupo) sobe um nível.
    const nivel = pai ? pai.nivel + 1 : 0;
    // Nas despesas o VX repete "Despesas" em cada grupo ("Despesas OPERACIONAIS"): o título da linha já diz isso.
    const nome = linha.codigo.startsWith("08") && (nivelDoCodigo === 1 || nivelDoCodigo === 2) ? texto.replace(/^Despesas\s+/i, "") : texto;
    const no: NoDre = {
      chave,
      codigo: linha.codigo,
      descricao: nivel === 0 && principal ? principal.rotulo : nome,
      marcador: marcador ?? (nivel === 0 ? "=" : natureza === "receita" ? "+" : "-"),
      nivel,
      natureza,
      valor: arredondar(atual.get(chave)?.valor ?? 0),
      comparacao: anterior ? arredondar(anterior.get(chave)?.valor ?? 0) : null,
      filhos: [],
    };
    nos.set(chave, no);
    if (!porCodigo.has(linha.codigo)) porCodigo.set(linha.codigo, no);

    if (pai) pai.filhos.push(no);
    else raizes.push(no);
  }
  return raizes;
}

/** Linhas visíveis (na ordem da tela), contando só os nós abertos. */
export function achatar(arvore: readonly NoDre[], abertas: ReadonlySet<string>): NoDre[] {
  return arvore.flatMap((no) => [no, ...(abertas.has(no.chave) ? achatar(no.filhos, abertas) : [])]);
}

/** Chaves dos nós de profundidade menor que `niveis` (abre a árvore até esse nível). */
export function abrirAte(arvore: readonly NoDre[], niveis: number): Set<string> {
  const chaves = new Set<string>();
  const visitar = (nos: readonly NoDre[]) => {
    for (const no of nos) {
      if (no.nivel < niveis && no.filhos.length) {
        chaves.add(no.chave);
        visitar(no.filhos);
      }
    }
  };
  visitar(arvore);
  return chaves;
}

/** Linhas principais de um conjunto de meses. */
export type ResumoDre = {
  receitaBruta: number;
  deducoes: number;
  receitaLiquida: number;
  cmv: number;
  lucroBruto: number;
  outrosRecebimentos: number;
  outrasDeducoes: number;
  despesas: number;
  lucroLiquido: number;
};

const CAMPOS_DO_RESUMO: Record<string, keyof ResumoDre> = {
  "01": "receitaBruta",
  "02": "deducoes",
  "03": "receitaLiquida",
  "04": "cmv",
  "05": "lucroBruto",
  "06": "outrosRecebimentos",
  "07": "outrasDeducoes",
  "08": "despesas",
  "09": "lucroLiquido",
};

/** Resumo (linhas de 2 dígitos) dos meses pedidos; `null` se nenhum deles tem DRE. */
export function resumir(linhas: readonly LinhaDreMes[], meses: readonly Mes[]): ResumoDre | null {
  const pedidos = new Set(meses);
  const resumo: ResumoDre = {
    receitaBruta: 0, deducoes: 0, receitaLiquida: 0, cmv: 0, lucroBruto: 0, outrosRecebimentos: 0, outrasDeducoes: 0, despesas: 0, lucroLiquido: 0,
  };
  let achou = false;
  for (const linha of linhas) {
    const campo = CAMPOS_DO_RESUMO[linha.codigo];
    if (!campo || !pedidos.has(linha.mes)) continue;
    resumo[campo] += linha.valor;
    achou = true;
  }
  if (!achou) return null;
  for (const campo of Object.keys(resumo) as (keyof ResumoDre)[]) resumo[campo] = arredondar(resumo[campo]);
  return resumo;
}

/** Resumo de cada mês (`null` no mês sem DRE), para a evolução e os minigráficos. */
export function resumoPorMes(linhas: readonly LinhaDreMes[], meses: readonly Mes[]): { mes: Mes; resumo: ResumoDre | null }[] {
  return meses.map((mes) => ({ mes, resumo: resumir(linhas, [mes]) }));
}

/** Margens sobre a Receita Bruta (a mesma base do `percentualSobreReceita` da `view_dre`). */
export function margens(resumo: ResumoDre) {
  return {
    bruta: percentual(resumo.lucroBruto, resumo.receitaBruta),
    despesas: percentual(resumo.despesas, resumo.receitaBruta),
    liquida: percentual(resumo.lucroLiquido, resumo.receitaBruta),
  };
}

/** Variação em % (e em p.p., para percentuais) do período sobre a comparação. */
export const comparar = {
  valor: (atual: number, anterior: number | null | undefined) => variacao(atual, anterior ?? null),
  pontos: (atual: number | null, anterior: number | null | undefined) => diferencaPp(atual, anterior ?? null),
};

/** Aumentar é bom? (receita e resultado sim; custos, despesas e deduções não.) */
export const maiorEhMelhor = (natureza: Natureza) => natureza === "receita" || natureza === "resultado";

/** % da Receita Bruta (null sem receita). */
export const sobreReceita = (valor: number, receitaBruta: number | null | undefined) => percentual(valor, receitaBruta ?? 0);

/** Receita Bruta de uma árvore (período e comparação). */
export function receitaDaArvore(arvore: readonly NoDre[]): { atual: number; comparacao: number | null } {
  const no = arvore.find((raiz) => raiz.codigo === CODIGO_RECEITA_BRUTA);
  return { atual: no?.valor ?? 0, comparacao: no?.comparacao ?? null };
}

/** Despesa de um item (nível 3 da linha 08), com o grupo e o subgrupo a que pertence. */
export type ItemDeDespesa = {
  chave: string;
  descricao: string;
  grupo: string;
  subgrupo: string;
  valor: number;
  comparacao: number | null;
};

/** Itens das despesas (nível mais baixo da linha 08) com valor no período ou na comparação. */
export function itensDeDespesa(arvore: readonly NoDre[]): ItemDeDespesa[] {
  const despesas = arvore.find((raiz) => raiz.codigo === "08");
  if (!despesas) return [];
  const itens: ItemDeDespesa[] = [];
  const visitar = (no: NoDre, trilha: string[]) => {
    if (!no.filhos.length) {
      if (no.nivel >= 1 && (no.valor || no.comparacao)) {
        itens.push({
          chave: no.chave,
          descricao: no.descricao,
          grupo: trilha[0] ?? "",
          subgrupo: trilha[1] ?? "",
          valor: no.valor,
          comparacao: no.comparacao,
        });
      }
      return;
    }
    for (const filho of no.filhos) visitar(filho, no.nivel === 0 ? [] : [...trilha, no.descricao]);
  };
  visitar(despesas, []);
  return itens;
}

/** Passo do gráfico em cascata: de onde a barra parte (`inicio`) e onde termina (`fim`). */
export type PassoCascata = {
  id: string;
  rotulo: string;
  tipo: "total" | "mais" | "menos";
  inicio: number;
  fim: number;
  /** Valor da linha (sempre positivo, como na DRE). */
  valor: number;
};

/** Da Receita Bruta ao Lucro Líquido, passo a passo (cada passo parte de onde o anterior terminou). */
export function cascata(resumo: ResumoDre): PassoCascata[] {
  const passos: PassoCascata[] = [];
  let acumulado = 0;
  const total = (id: string, rotulo: string, valor: number) => {
    acumulado = valor;
    passos.push({ id, rotulo, tipo: "total", inicio: 0, fim: valor, valor });
  };
  const variar = (id: string, rotulo: string, valor: number, sinal: 1 | -1) => {
    const inicio = acumulado;
    acumulado += sinal * valor;
    passos.push({ id, rotulo, tipo: sinal === 1 ? "mais" : "menos", inicio, fim: acumulado, valor });
  };
  total("receita-bruta", "Receita Bruta", resumo.receitaBruta);
  variar("deducoes", "Deduções", resumo.deducoes, -1);
  variar("cmv", "CMV", resumo.cmv, -1);
  total("lucro-bruto", "Lucro Bruto", resumo.lucroBruto);
  variar("outros-recebimentos", "Outros recebimentos", resumo.outrosRecebimentos, 1);
  variar("outras-deducoes", "Outras deduções", resumo.outrasDeducoes, -1);
  variar("despesas", "Despesas", resumo.despesas, -1);
  total("lucro-liquido", "Lucro Líquido", resumo.lucroLiquido);
  return passos;
}

/** Último mês com receita (o "dados até" da DRE); `null` sem nenhum. */
export function ultimoMesComReceita(meses: readonly { mes: Mes; receitaBruta: number }[]): Mes | null {
  return meses.filter((mes) => mes.receitaBruta > 0).at(-1)?.mes ?? null;
}
