import type { NextRequest } from "next/server";
import { getNiveisMetasComHoje } from "@/features/metas/server/data";
import { parseDepartamento, parsePeriodoOpcional } from "@/features/metas/server/params";
import { produtosDeHojeNoPeriodo } from "@/server/hoje";
import { handle, parseFiliais, parseHoje, parseNivel, parseOrigem, parsePeriodo } from "@/server/params";
import { exigirAcesso } from "@/server/acesso";

export async function GET(request: NextRequest) {
  return handle(async () => {
    await exigirAcesso("metas", ["metas", "venda"]);
    const params = request.nextUrl.searchParams;
    const [periodo, filiais, origem] = [parsePeriodo(params), parseFiliais(params), parseOrigem(params)];
    return getNiveisMetasComHoje(
      parseNivel(params),
      periodo,
      parsePeriodoOpcional(params, "decorrido"),
      parsePeriodoOpcional(params, "comparacao"),
      filiais,
      origem,
      parseDepartamento(params),
      await produtosDeHojeNoPeriodo(parseHoje(params), periodo, filiais, origem),
    );
  }, "metas");
}
