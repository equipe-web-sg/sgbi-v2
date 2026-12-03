import "server-only";

import { and, between, inArray, sql, type AnyColumn, type SQL } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import { analiseGerencial, departamentos, grupos, logpdv, subgrupos } from "@/db/schema";
import type { Origem } from "@/lib/filtros";
import type { ProdutoHoje } from "@/lib/hoje";
import { getCuponsDiarios } from "@/server/cupons";
import { getNiveisDosProdutos } from "@/server/niveis-dos-produtos";
import { montarProdutos, type ProdutoVenda } from "../abc";
import { somarHojeNosNiveis, somarHojeNosProdutos } from "../hoje";
import type {
  CuponsNivelResponse,
  FonteVendas,
  LinhaVendaNivel,
  Nivel,
  NiveisResponse,
  Periodo,
  PontoVendas,
  ProdutosResponse,
} from "../types";

// Dados D-1 (carga noturna): cache de horas, invalidável pela tag.
const CACHE_TAG = "vendas";

function vendaPorOrigem(origem: Origem) {
  if (origem === "pdv") return analiseGerencial.totalPDV;
  if (origem === "faturamento") return analiseGerencial.totalFaturamento;
  return analiseGerencial.totalVenda;
}

function custoPorOrigem(origem: Origem) {
  if (origem === "pdv") return analiseGerencial.totalCustoPDV;
  if (origem === "faturamento") return analiseGerencial.totalCustoFaturamento;
  return analiseGerencial.totalCusto;
}

const sum = (column: AnyColumn | SQL | SQL.Aliased) => sql<number>`coalesce(sum(${column}), 0)`.mapWith(Number);
const count = () => sql<number>`count(*)`.mapWith(Number);

const filtroAnalise = (periodo: Periodo, lojas: number[]) =>
  and(inArray(analiseGerencial.filial, lojas), between(analiseGerencial.data, periodo.inicio, periodo.fim));

// Sempre pelo índice (filial, dataVenda): o logpdv tem milhões de linhas.
const filtroLogpdv = (periodo: Periodo, lojas: number[]) =>
  and(inArray(logpdv.filial, lojas), between(logpdv.dataVenda, periodo.inicio, periodo.fim));

/** Colunas de um cupom no logpdv (o número do cupom só é único por filial, dia e caixa). */
const chaveCupom = [logpdv.filial, logpdv.dataVenda, logpdv.numeroCaixa, logpdv.numeroCupom] as const;

/**
 * Série diária de uma fonte (só os dias com carga). `origem` só afeta "vendas":
 * os cupons vêm do PDV.
 */
export async function getSerie(
  fonte: FonteVendas,
  periodo: Periodo,
  lojas: number[],
  origem: Origem,
): Promise<PontoVendas[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAG);

  if (fonte === "vendas") {
    return db
      .select({
        data: analiseGerencial.data,
        venda: sum(vendaPorOrigem(origem)),
        custo: sum(custoPorOrigem(origem)),
      })
      .from(analiseGerencial)
      .where(filtroAnalise(periodo, lojas))
      .groupBy(analiseGerencial.data);
  }

  return getCuponsDiarios(periodo, lojas);
}

const niveis = {
  departamento: { coluna: analiseGerencial.departamento, pai: null, colunaPdv: logpdv.departamento },
  grupo: { coluna: analiseGerencial.grupo, pai: analiseGerencial.departamento, colunaPdv: logpdv.grupo },
  subgrupo: { coluna: analiseGerencial.subgrupo, pai: analiseGerencial.grupo, colunaPdv: logpdv.subgrupo },
} as const;

async function descricoes(nivel: Nivel) {
  const tabela = { departamento: departamentos, grupo: grupos, subgrupo: subgrupos }[nivel];
  const linhas = await db
    .select({ codigo: tabela.codigo, descricao: sql<string>`trim(${tabela.descricao})` })
    .from(tabela);
  return new Map(linhas.map((linha) => [linha.codigo, linha.descricao]));
}

async function vendaPorNivel(nivel: Nivel, periodo: Periodo, lojas: number[], origem: Origem) {
  const { coluna, pai } = niveis[nivel];
  return db
    .select({
      codigo: coluna,
      // Códigos são únicos em toda a hierarquia: o pai é o mesmo em todas as linhas.
      pai: pai ? sql<number>`max(${pai})`.mapWith(Number) : sql<null>`null`,
      venda: sum(vendaPorOrigem(origem)),
      custo: sum(custoPorOrigem(origem)),
    })
    .from(analiseGerencial)
    .where(filtroAnalise(periodo, lojas))
    .groupBy(coluna);
}

/** Venda e custo por departamento, grupo ou subgrupo, nos dois períodos. */
export async function getNiveis(
  nivel: Nivel,
  periodo: Periodo,
  anterior: Periodo,
  lojas: number[],
  origem: Origem,
): Promise<NiveisResponse> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAG);

  const [atual, comparacao, nomes] = await Promise.all([
    vendaPorNivel(nivel, periodo, lojas, origem),
    vendaPorNivel(nivel, anterior, lojas, origem),
    descricoes(nivel),
  ]);

  const linhas = new Map<number, LinhaVendaNivel>();
  const linha = (codigo: number, pai: number | null) => {
    let existente = linhas.get(codigo);
    if (!existente) {
      existente = {
        codigo,
        descricao: nomes.get(codigo) ?? `Código ${codigo}`,
        pai,
        venda: 0,
        custo: 0,
        vendaAnterior: 0,
        custoAnterior: 0,
      };
      linhas.set(codigo, existente);
    }
    return existente;
  };
  for (const registro of atual) Object.assign(linha(registro.codigo, registro.pai), { venda: registro.venda, custo: registro.custo });
  for (const registroComparacao of comparacao) Object.assign(linha(registroComparacao.codigo, registroComparacao.pai), { vendaAnterior: registroComparacao.venda, custoAnterior: registroComparacao.custo });

  return {
    nivel,
    linhas: [...linhas.values()]
      .filter((linhaVendaNivel) => linhaVendaNivel.venda || linhaVendaNivel.vendaAnterior)
      .sort((registro, registroComparacao) => registroComparacao.venda - registro.venda),
  };
}

/**
 * Venda por nível com as vendas de hoje somadas (D56). A parte do banco continua em cache (`getNiveis`); hoje
 * (lido do VX, sem cache de horas) é somado depois, por cima de uma cópia.
 */
export async function getNiveisComHoje(
  nivel: Nivel,
  periodo: Periodo,
  anterior: Periodo,
  lojas: number[],
  origem: Origem,
  hoje: ProdutoHoje[] | null,
): Promise<NiveisResponse> {
  const base = await getNiveis(nivel, periodo, anterior, lojas, origem);
  if (!hoje?.length) return base;
  const [cadastro, nomes] = await Promise.all([getNiveisDosProdutos(), descricoes(nivel)]);
  return somarHojeNosNiveis(base, hoje, cadastro, nomes);
}

async function cuponsPorNivel(nivel: Nivel, periodo: Periodo, lojas: number[]) {
  const { colunaPdv } = niveis[nivel];
  const porCupom = db
    .select({ codigo: colunaPdv, itens: sql<number>`sum(${logpdv.quantidadeVendida})`.as("itens") })
    .from(logpdv)
    .where(filtroLogpdv(periodo, lojas))
    .groupBy(colunaPdv, ...chaveCupom)
    .as("por_cupom");

  return db
    .select({ codigo: porCupom.codigo, cupons: count(), itens: sum(porCupom.itens) })
    .from(porCupom)
    .groupBy(porCupom.codigo);
}

/** Cupons e itens por nível (PDV, logpdv). Consulta lenta: rota separada da venda. */
export async function getCuponsNiveis(
  nivel: Nivel,
  periodo: Periodo,
  anterior: Periodo,
  lojas: number[],
): Promise<CuponsNivelResponse> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAG);

  const [atual, comparacao] = await Promise.all([
    cuponsPorNivel(nivel, periodo, lojas),
    cuponsPorNivel(nivel, anterior, lojas),
  ]);
  const anteriorPorCodigo = new Map(comparacao.map((registro) => [registro.codigo, registro]));
  const codigos = new Set([...atual, ...comparacao].map((registro) => registro.codigo).filter((registro) => registro != null));
  const atualPorCodigo = new Map(atual.map((registro) => [registro.codigo, registro]));

  return {
    nivel,
    linhas: [...codigos].map((codigo) => ({
      codigo: codigo!,
      cupons: atualPorCodigo.get(codigo)?.cupons ?? 0,
      itens: atualPorCodigo.get(codigo)?.itens ?? 0,
      cuponsAnterior: anteriorPorCodigo.get(codigo)?.cupons ?? 0,
      itensAnterior: anteriorPorCodigo.get(codigo)?.itens ?? 0,
    })),
  };
}

function vendaPorProduto(periodo: Periodo, lojas: number[], origem: Origem) {
  return db
    .select({
      codigo: analiseGerencial.codigo,
      descricao: sql<string>`trim(max(${analiseGerencial.descricao}))`,
      departamento: sql<number>`max(${analiseGerencial.departamento})`.mapWith(Number),
      venda: sum(vendaPorOrigem(origem)),
      custo: sum(custoPorOrigem(origem)),
    })
    .from(analiseGerencial)
    .where(filtroAnalise(periodo, lojas))
    .groupBy(analiseGerencial.codigo);
}

/** Venda por produto do período e do período de comparação (banco, em cache). */
async function getVendaPorProduto(
  periodo: Periodo,
  anterior: Periodo,
  lojas: number[],
  origem: Origem,
): Promise<{ atual: ProdutoVenda[]; anterior: [number, number][] }> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAG);

  const [atual, comparacao, nomes] = await Promise.all([
    vendaPorProduto(periodo, lojas, origem),
    vendaPorProduto(anterior, lojas, origem),
    descricoes("departamento"),
  ]);
  return {
    atual: atual.map((produto) => ({ ...produto, departamento: nomes.get(produto.departamento) ?? `Código ${produto.departamento}` })),
    anterior: comparacao.map((produto) => [produto.codigo, produto.venda]),
  };
}

/**
 * Curva ABC (por faturamento e por rentabilidade) e listas de produtos.
 * Calculada no servidor: o período tem milhares de produtos. As vendas de hoje (D56), quando pedidas, entram
 * antes de classificar: o produto que vendeu hoje pode mudar de classe. A parte do banco fica em cache; a
 * classificação (milhares de produtos) é refeita a cada pedido.
 */
export async function getProdutos(
  periodo: Periodo,
  anterior: Periodo,
  lojas: number[],
  origem: Origem,
  hoje: ProdutoHoje[] | null = null,
): Promise<ProdutosResponse> {
  const base = await getVendaPorProduto(periodo, anterior, lojas, origem);
  const produtos = hoje?.length
    ? somarHojeNosProdutos(base.atual, hoje, await getNiveisDosProdutos(), await descricoes("departamento"))
    : base.atual;
  return montarProdutos(produtos, new Map(base.anterior));
}
