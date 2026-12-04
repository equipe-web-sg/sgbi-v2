import "server-only";

import { and, between, inArray, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import { filiais, viewDre } from "@/db/schema";
import type { Mes, OpcoesDreResponse, LinhaDreMes } from "../types";

// Dados D-1 (carga noturna): cache de horas, invalidável pela tag.
const CACHE_TAG = "dre";

const mesDoPeriodo = sql<string>`date_format(${viewDre.periodo}, '%Y-%m')`;

/**
 * DRE por mês e linha, somando as filiais escolhidas (mesmos dados do relatório de DRE do BI antigo: `view_dre`).
 * Linhas de mesmo `id_geral` mas texto diferente continuam separadas (o VX repete o 02004 para devolução e desconto
 * condicional). A leitura é por `periodo` (1º dia do mês) e filial, que a tabela indexa.
 */
export async function getLinhasDre(inicio: Mes, fim: Mes, lojas: number[]): Promise<LinhaDreMes[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAG);

  const linhas = await db
    .select({
      mes: mesDoPeriodo,
      codigo: viewDre.idGeral,
      descricao: sql<string>`trim(${viewDre.descricao})`,
      valor: sql<number>`round(coalesce(sum(${viewDre.valor}), 0), 2)`.mapWith(Number),
    })
    .from(viewDre)
    .where(and(between(viewDre.periodo, `${inicio}-01`, `${fim}-01`), inArray(viewDre.filial, lojas)))
    .groupBy(mesDoPeriodo, viewDre.idGeral, sql`trim(${viewDre.descricao})`)
    .orderBy(mesDoPeriodo, viewDre.idGeral);

  return linhas.flatMap((linha) => (linha.codigo ? [{ ...linha, codigo: linha.codigo }] : []));
}

/** Filiais e meses que têm DRE. A DRE tem a própria lista de filiais (P56). */
export async function getOpcoesDre(): Promise<OpcoesDreResponse> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAG);

  const [listaFiliais, meses] = await Promise.all([
    db
      .selectDistinct({
        codigo: viewDre.filial,
        descricao: sql<string>`coalesce(trim(${filiais.descricao}), concat('Filial ', ${viewDre.filial}))`,
      })
      .from(viewDre)
      .leftJoin(filiais, sql`${filiais.codigo} = ${viewDre.filial}`)
      .orderBy(viewDre.filial),
    db
      .select({
        mes: mesDoPeriodo,
        receitaBruta: sql<number>`round(coalesce(sum(case when ${viewDre.idGeral} = '01' then ${viewDre.valor} end), 0), 2)`.mapWith(Number),
      })
      .from(viewDre)
      .groupBy(mesDoPeriodo)
      .orderBy(mesDoPeriodo),
  ]);

  return {
    filiais: listaFiliais.flatMap((filial) => (filial.codigo != null ? [{ codigo: filial.codigo, descricao: filial.descricao }] : [])),
    meses,
  };
}
