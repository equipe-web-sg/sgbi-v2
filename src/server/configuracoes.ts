import "server-only";

import { sql } from "drizzle-orm";
import { db } from "@/db";
import { lerParametros, PARAMETROS_PADRAO, type ParametrosSituacao } from "@/lib/situacao";

const CHAVE_SITUACAO = "situacao";

function codigoDoErro(erro: unknown): unknown {
  const { code, cause } = (erro ?? {}) as { code?: unknown; cause?: { code?: unknown } };
  return code ?? cause?.code;
}

export async function getParametrosSituacao(): Promise<ParametrosSituacao> {
  let linhas: { valor: string }[];
  try {
    const [resultado] = await db.execute(sql`select valor from sgbi_v2_configuracoes where chave = ${CHAVE_SITUACAO}`);
    linhas = resultado as unknown as { valor: string }[];
  } catch (erro) {
    if (codigoDoErro(erro) === "ER_NO_SUCH_TABLE") return PARAMETROS_PADRAO;
    throw erro;
  }
  if (!linhas.length) return PARAMETROS_PADRAO;

  let salvo: unknown;
  try {
    salvo = JSON.parse(linhas[0].valor);
  } catch {
    salvo = null;
  }
  const lido = lerParametros(salvo);
  if ("erro" in lido) {
    console.error(`[configuracoes] parametrização de situação inválida no banco, usando a padrão: ${lido.erro}`);
    return PARAMETROS_PADRAO;
  }
  return lido.parametros;
}

export async function salvarParametrosSituacao(parametros: ParametrosSituacao, login: string) {
  await db.execute(sql`
    create table if not exists sgbi_v2_configuracoes (
      chave varchar(100) not null primary key,
      valor text not null,
      atualizado_por varchar(255) not null,
      atualizado_em datetime not null
    ) default character set utf8mb4
  `);
  await db.execute(sql`
    insert into sgbi_v2_configuracoes (chave, valor, atualizado_por, atualizado_em)
    values (${CHAVE_SITUACAO}, ${JSON.stringify(parametros)}, ${login}, now())
    on duplicate key update valor = values(valor), atualizado_por = values(atualizado_por), atualizado_em = values(atualizado_em)
  `);
}
