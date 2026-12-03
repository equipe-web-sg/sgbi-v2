import type { ProdutoHoje } from "@/lib/hoje";
import type { NiveisDoProduto } from "@/server/niveis-dos-produtos";
import type { ProdutoVenda } from "./abc";
import type { LinhaVendaNivel, Nivel, NiveisResponse } from "./types";

// Vendas de hoje (D56) somadas às consultas por nível e por produto, que vêm do banco (até a última carga).

/** Código do "nível" dos produtos sem histórico no banco (vendidos pela primeira vez hoje). */
export const SEM_CADASTRO = -1;
const TEXTO_SEM_CADASTRO = "Sem cadastro";

/** Códigos do produto em cada nível; `null` para o produto sem histórico. */
function niveisDe(produto: ProdutoHoje, cadastro: Record<string, NiveisDoProduto>) {
  return cadastro[String(produto.codigo)] ?? null;
}

/**
 * Soma as vendas de hoje (por produto) às linhas de departamento, grupo ou subgrupo. O produto que o banco não
 * conhece entra na linha "Sem cadastro" (código -1) até a carga da noite. A comparação não muda.
 */
export function somarHojeNosNiveis(
  base: NiveisResponse,
  hoje: ProdutoHoje[],
  cadastro: Record<string, NiveisDoProduto>,
  nomes: Map<number, string>,
): NiveisResponse {
  const nivel: Nivel = base.nivel;
  const linhas = new Map<number, LinhaVendaNivel>(base.linhas.map((linha) => [linha.codigo, { ...linha }]));
  for (const produto of hoje) {
    const niveis = niveisDe(produto, cadastro);
    const codigo = niveis ? niveis[nivel] : SEM_CADASTRO;
    const pai = nivel === "departamento" ? null : nivel === "grupo" ? (niveis?.departamento ?? SEM_CADASTRO) : (niveis?.grupo ?? SEM_CADASTRO);
    const linha = linhas.get(codigo) ?? {
      codigo,
      descricao: codigo === SEM_CADASTRO ? TEXTO_SEM_CADASTRO : (nomes.get(codigo) ?? `Código ${codigo}`),
      pai,
      venda: 0,
      custo: 0,
      vendaAnterior: 0,
      custoAnterior: 0,
    };
    linha.venda += produto.venda;
    linha.custo += produto.custo;
    linhas.set(codigo, linha);
  }
  return {
    nivel,
    linhas: [...linhas.values()]
      .filter((linha) => linha.venda || linha.vendaAnterior)
      .sort((primeiro, segundo) => segundo.venda - primeiro.venda),
  };
}

/**
 * Soma as vendas de hoje à venda por produto do período (antes de classificar na Curva ABC e montar as listas:
 * um produto que vendeu hoje pode mudar de classe). O departamento do produto novo vem do cadastro do banco.
 */
export function somarHojeNosProdutos(
  produtos: ProdutoVenda[],
  hoje: ProdutoHoje[],
  cadastro: Record<string, NiveisDoProduto>,
  nomesDepartamento: Map<number, string>,
): ProdutoVenda[] {
  const porCodigo = new Map<number, ProdutoVenda>(produtos.map((produto) => [produto.codigo, { ...produto }]));
  for (const produtoHoje of hoje) {
    const existente = porCodigo.get(produtoHoje.codigo);
    if (existente) {
      existente.venda += produtoHoje.venda;
      existente.custo += produtoHoje.custo;
      continue;
    }
    const departamento = niveisDe(produtoHoje, cadastro)?.departamento;
    porCodigo.set(produtoHoje.codigo, {
      codigo: produtoHoje.codigo,
      descricao: produtoHoje.descricao,
      departamento: departamento == null ? TEXTO_SEM_CADASTRO : (nomesDepartamento.get(departamento) ?? `Código ${departamento}`),
      venda: produtoHoje.venda,
      custo: produtoHoje.custo,
    });
  }
  return [...porCodigo.values()];
}
