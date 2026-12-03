import "server-only";

import { eq, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import { analiseGerencial } from "@/db/schema";
import { CACHE_TAG_SGBI } from "./filiais";

/** Departamento, grupo e subgrupo de um produto. */
export type NiveisDoProduto = { departamento: number; grupo: number; subgrupo: number };

/**
 * Nível mercadológico de cada produto (pela última linha dele na analise gerencial), para somar as vendas de
 * hoje por departamento, grupo e subgrupo: a API do VX devolve só o código do produto. Produto vendido pela
 * primeira vez hoje não está aqui (fica "Sem cadastro" até a carga da noite). Percorre a tabela toda (cerca de
 * 4 s, 12 mil produtos): cache de horas, como as outras consultas do banco.
 */
export async function getNiveisDosProdutos(): Promise<Record<string, NiveisDoProduto>> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAG_SGBI);

  const ultimas = db
    .select({ codigo: analiseGerencial.codigo, ultimo: sql<number>`max(${analiseGerencial.id})`.as("ultimo") })
    .from(analiseGerencial)
    .groupBy(analiseGerencial.codigo)
    .as("ultimas");
  const linhas = await db
    .select({
      codigo: analiseGerencial.codigo,
      departamento: analiseGerencial.departamento,
      grupo: analiseGerencial.grupo,
      subgrupo: analiseGerencial.subgrupo,
    })
    .from(analiseGerencial)
    .innerJoin(ultimas, eq(analiseGerencial.id, ultimas.ultimo));
  return Object.fromEntries(
    linhas.map(({ codigo, ...niveis }) => [String(codigo), niveis] satisfies [string, NiveisDoProduto]),
  );
}
