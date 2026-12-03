import { nivelDoProduto, SEM_CADASTRO, TEXTO_SEM_CADASTRO, type NiveisDoProduto, type ProdutoHoje } from "@/lib/hoje";
import type { LinhaMetaNivel, NiveisMetasResponse } from "./types";

/**
 * Soma as vendas de hoje (por produto, D56) ao realizado de cada departamento, grupo ou subgrupo. Só `venda` e
 * `custo` mudam: a meta, a meta esperada e `vendaRitmo` (dos dias fechados) ficam como o banco trouxe. Com o
 * filtro Departamento, só entram os produtos desse departamento (o produto sem cadastro não se sabe de qual é).
 * O nível que o banco não conhece vira "Sem cadastro" (código -1) até a carga da noite.
 */
export function somarHojeNosNiveisMetas(
  base: NiveisMetasResponse,
  hoje: ProdutoHoje[],
  cadastro: Record<string, NiveisDoProduto>,
  nomes: Map<number, string>,
  departamento: number | null,
): NiveisMetasResponse {
  const linhas = new Map<number, LinhaMetaNivel>(base.linhas.map((linha) => [linha.codigo, { ...linha }]));
  for (const produto of hoje) {
    if (departamento != null && cadastro[String(produto.codigo)]?.departamento !== departamento) continue;
    const { codigo, pai } = nivelDoProduto(produto, cadastro, base.nivel);
    const linha = linhas.get(codigo) ?? {
      codigo,
      descricao: codigo === SEM_CADASTRO ? TEXTO_SEM_CADASTRO : (nomes.get(codigo) ?? `Código ${codigo} (sem cadastro)`),
      pai,
      meta: null,
      metaEsperada: null,
      metaLucro: null,
      venda: 0,
      custo: 0,
      vendaAnterior: 0,
      vendaRitmo: 0,
    };
    linha.venda += produto.venda;
    linha.custo += produto.custo;
    linhas.set(codigo, linha);
  }
  return {
    nivel: base.nivel,
    linhas: [...linhas.values()]
      .filter((linha) => linha.venda || linha.vendaAnterior || linha.meta)
      .sort((primeiro, segundo) => (segundo.meta ?? 0) - (primeiro.meta ?? 0) || segundo.venda - primeiro.venda),
  };
}
