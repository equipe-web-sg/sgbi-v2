import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";
import type { Origem } from "@/lib/filtros";
import { lerDataSistema, type ProdutoHoje, type ResumoHoje } from "@/lib/hoje";
import { statusDoVx, vx, VxError } from "./vx";

// Dados de hoje (D56, `docs/dados-do-dia.md`): a API "online" do VX, só leitura e só no servidor.

/** Dia de hoje segundo o VX; `dia` é `null` quando a API não respondeu ou não informou a data. */
export type DiaDoVx = { dia: string | null };

type ItemRentabilidade = {
  id: number;
  descricao: string;
  totalValorVendas: number;
  totalQuantidade: number;
  totalValorCusto: number;
  /** Só no arquivo de teste: origem da venda (PDV por padrão). */
  origem?: "PDV" | "FATURAMENTO";
};

type ItemFilial = {
  id: number;
  descricao?: string;
  totalValorVendas: number;
  totalQuantidade: number;
  totalQuantidadeItens?: number;
  totalCusto?: number;
};

type Pagina<T> = { dados: T[]; paginacao?: { quantidadePaginas?: number } };

// ---------------------------------------------------------------------------
// Arquivo de teste de desenvolvimento
// ---------------------------------------------------------------------------

type Fixture = {
  /** Dia de hoje simulado (no lugar do `dataSistema` do VX). */
  dia: string;
  /** `true`: todas as leituras falham, como a API fora do ar. */
  falha?: boolean;
  /** Espera antes de cada leitura, para ver o estado "buscando". */
  atrasoMs?: number;
  /** Resposta de `online/resumido/vendas/filiais`. */
  filiais: ItemFilial[];
  /** Resposta de `online/resumido/vendas/produtos/rentabilidade`, por filial. */
  rentabilidade: Record<string, ItemRentabilidade[]>;
};

/**
 * Respostas simuladas do VX, só com `NODE_ENV=development` e `VX_HOJE_FIXTURE=<arquivo.json>` (o VX de
 * homologação não tem vendas no dia dele). Fora de desenvolvimento a variável é ignorada: nenhum cliente vê
 * dado inventado.
 */
async function fixtureDeHoje(): Promise<Fixture | null> {
  if (process.env.NODE_ENV !== "development") return null;
  const arquivo = env.vxHojeFixture;
  if (!arquivo) return null;
  return JSON.parse(await readFile(path.resolve(process.cwd(), arquivo), "utf8")) as Fixture;
}

async function prepararFixture(fixture: Fixture) {
  if (fixture.atrasoMs) await new Promise((resolver) => setTimeout(resolver, fixture.atrasoMs));
  if (fixture.falha) throw new VxError(0, "Falha simulada pelo arquivo de teste.");
}

// ---------------------------------------------------------------------------
// Dia do VX
// ---------------------------------------------------------------------------

// O "hoje" do VX muda uma vez por dia: um minuto de cache poupa o `/status` a cada tela aberta. Quando a
// API não responde, a falha também fica guardada por pouco tempo, para não insistir a cada consulta.
const VALIDADE_MS = 60_000;
const VALIDADE_FALHA_MS = 15_000;
let guardado: { ate: number; valor: DiaDoVx } | null = null;

/**
 * Dia do sistema do VX (`dataSistema` do `GET /status`). Não é o do relógio do BI: em homologação o VX
 * fica semanas atrás, e é nesse dia que as rotas "online" respondem.
 */
export async function diaDoVx(): Promise<DiaDoVx> {
  const fixture = await fixtureDeHoje();
  if (fixture) return { dia: fixture.dia };
  const agora = Date.now();
  if (guardado && guardado.ate > agora) return guardado.valor;
  try {
    const status = await statusDoVx();
    const dia = lerDataSistema(status.dataSistema);
    guardado = { ate: agora + (dia ? VALIDADE_MS : VALIDADE_FALHA_MS), valor: { dia } };
  } catch (error) {
    // API fora do ar, lenta ou recusando: a tela cai no dia do navegador e mostra só o banco.
    if (!(error instanceof VxError)) throw error;
    guardado = { ate: agora + VALIDADE_FALHA_MS, valor: { dia: null } };
  }
  return guardado.valor;
}

// ---------------------------------------------------------------------------
// Leitura das vendas de hoje
// ---------------------------------------------------------------------------

/** Itens por página da rentabilidade. Conservador: o limite da API não foi conferido (homologação sem vendas, P71). */
export const TAMANHO_PAGINA = 500;

const ORIGEM_DO_VX: Record<Origem, string> = { todos: "TODOS", pdv: "PDV", faturamento: "FATURAMENTO" };

/** Todas as páginas da rentabilidade por produto de uma filial (a rota aceita uma filial por chamada). */
async function lerRentabilidade(filial: number, origem: Origem, fixture: Fixture | null): Promise<ItemRentabilidade[]> {
  if (fixture) {
    return (fixture.rentabilidade[String(filial)] ?? []).filter(
      (item) => origem === "todos" || (item.origem ?? "PDV") === ORIGEM_DO_VX[origem],
    );
  }
  const consulta = (pagina: number) =>
    vx<Pagina<ItemRentabilidade>>(
      `/sgbi/online/resumido/vendas/produtos/rentabilidade?${new URLSearchParams({
        filial: String(filial),
        origem: ORIGEM_DO_VX[origem],
        por: "id",
        direcao: "asc",
        itensPorPagina: String(TAMANHO_PAGINA),
        pagina: String(pagina),
      })}`,
    );
  const primeira = await consulta(1);
  const paginas = primeira.paginacao?.quantidadePaginas ?? 1;
  const demais = await Promise.all(Array.from({ length: Math.max(paginas - 1, 0) }, (_, indice) => consulta(indice + 2)));
  return [primeira, ...demais].flatMap((pagina) => pagina.dados ?? []);
}

/** Totais de hoje por filial (a rota não filtra por `filiais`: o filtro é feito aqui). */
async function lerFiliais(filiais: number[], fixture: Fixture | null): Promise<ItemFilial[]> {
  const resposta = fixture
    ? { dados: fixture.filiais }
    : await vx<Pagina<ItemFilial>>(
        `/sgbi/online/resumido/vendas/filiais?${new URLSearchParams({ filiais: filiais.join(","), por: "id", direcao: "asc" })}`,
      );
  return (resposta.dados ?? []).filter((item) => filiais.includes(Number(item.id)));
}

export type VendaDeHoje = {
  dia: string;
  lidoEm: string;
  produtos: ProdutoHoje[];
  porFilial: ItemFilial[];
};

/** Soma o mesmo produto de várias filiais. */
export function somarProdutos(itens: ItemRentabilidade[]): ProdutoHoje[] {
  const porCodigo = new Map<number, ProdutoHoje>();
  for (const item of itens) {
    const codigo = Number(item.id);
    const produto = porCodigo.get(codigo) ?? { codigo, descricao: (item.descricao ?? "").trim(), venda: 0, custo: 0, quantidade: 0 };
    produto.venda += item.totalValorVendas ?? 0;
    produto.custo += item.totalValorCusto ?? 0;
    produto.quantidade += item.totalQuantidade ?? 0;
    porCodigo.set(codigo, produto);
  }
  return [...porCodigo.values()];
}

/** Resumo de hoje: venda e custo da rentabilidade (conforme a Origem); cupons e itens da rota por filial. */
export function resumirHoje({ dia, lidoEm, produtos, porFilial }: VendaDeHoje): ResumoHoje {
  return {
    dia,
    lidoEm,
    venda: produtos.reduce((total, produto) => total + produto.venda, 0),
    custo: produtos.reduce((total, produto) => total + produto.custo, 0),
    vendaPdv: porFilial.reduce((total, filial) => total + (filial.totalValorVendas ?? 0), 0),
    cupons: porFilial.reduce((total, filial) => total + (filial.totalQuantidade ?? 0), 0),
    itens: porFilial.reduce((total, filial) => total + (filial.totalQuantidadeItens ?? 0), 0),
  };
}

// Painel, Vendas e Metas pedem o mesmo dia ao mesmo tempo (cada card, uma rota): uma leitura só por filiais
// e origem, guardada por poucos segundos, poupa a API do VX.
const VALIDADE_LEITURA_MS = 20_000;
const leituras = new Map<string, { ate: number; promessa: Promise<VendaDeHoje> }>();

/**
 * Vendas de hoje nas filiais escolhidas, direto do VX (sem o cache de horas do banco). Falha com `VxError`
 * quando a API não responde (e, no arquivo de teste, quando ele manda falhar).
 */
export async function lerHoje(filiais: number[], origem: Origem): Promise<VendaDeHoje> {
  const chave = `${origem}|${filiais.join(",")}`;
  const agora = Date.now();
  const existente = leituras.get(chave);
  if (existente && existente.ate > agora) return existente.promessa;
  for (const [outra, leitura] of leituras) if (leitura.ate <= agora) leituras.delete(outra);

  const promessa = (async () => {
    const fixture = await fixtureDeHoje();
    if (fixture) await prepararFixture(fixture);
    const dia = fixture?.dia ?? (await diaDoVx()).dia;
    if (!dia) throw new VxError(0, "O VX não informou o dia do sistema.");
    const [porFilial, rentabilidade] = await Promise.all([
      lerFiliais(filiais, fixture),
      Promise.all(filiais.map((filial) => lerRentabilidade(filial, origem, fixture))),
    ]);
    return { dia, lidoEm: new Date().toISOString(), produtos: somarProdutos(rentabilidade.flat()), porFilial };
  })();
  // Falha não fica guardada: a próxima consulta tenta de novo.
  promessa.catch(() => leituras.delete(chave));
  leituras.set(chave, { ate: agora + VALIDADE_LEITURA_MS, promessa });
  return promessa;
}

export const resumoDeHoje = async (filiais: number[], origem: Origem) => resumirHoje(await lerHoje(filiais, origem));

/**
 * Produtos de hoje para uma rota que já consulta o banco (Vendas e Metas, por nível e por produto): só quando o
 * cliente pediu (`dia`), esse dia está no período e o VX ainda está nele. Se o VX falhar, a rota segue só com o
 * banco (a tela já mostra "sem os dados de hoje" pela leitura do resumo) em vez de perder tudo.
 */
export async function produtosDeHojeNoPeriodo(
  dia: string | null,
  periodo: { inicio: string; fim: string },
  filiais: number[],
  origem: Origem,
): Promise<ProdutoHoje[] | null> {
  if (!dia || dia < periodo.inicio || dia > periodo.fim) return null;
  try {
    const leitura = await lerHoje(filiais, origem);
    return leitura.dia === dia ? leitura.produtos : null;
  } catch (error) {
    if (!(error instanceof VxError)) throw error;
    console.error("[hoje] leitura do VX falhou; seguindo só com o banco:", error.message);
    return null;
  }
}
