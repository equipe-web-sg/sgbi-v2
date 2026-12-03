import type { NextRequest } from "next/server";
import { getProdutos } from "@/features/vendas/server/data";
import { produtosDeHojeNoPeriodo } from "@/server/hoje";
import { handle, parseFiliais, parseHoje, parseOrigem, parsePeriodo, parsePeriodoComparacao } from "@/server/params";
import { exigirAcesso } from "@/server/acesso";

export async function GET(request: NextRequest) {
  return handle(async () => {
    await exigirAcesso("vendas", ["venda"]);
    const params = request.nextUrl.searchParams;
    const [periodo, filiais, origem] = [parsePeriodo(params), parseFiliais(params), parseOrigem(params)];
    return getProdutos(
      periodo,
      parsePeriodoComparacao(params),
      filiais,
      origem,
      await produtosDeHojeNoPeriodo(parseHoje(params), periodo, filiais, origem),
    );
  }, "vendas");
}
