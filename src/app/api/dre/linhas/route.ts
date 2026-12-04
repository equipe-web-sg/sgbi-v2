import type { NextRequest } from "next/server";
import { getLinhasDre } from "@/features/dre/server/data";
import { parseMeses } from "@/features/dre/server/params";
import type { DreResponse } from "@/features/dre/types";
import { exigirAcesso } from "@/server/acesso";
import { handle, parseFiliais } from "@/server/params";

export async function GET(request: NextRequest) {
  return handle(async (): Promise<DreResponse> => {
    await exigirAcesso("dre", ["dre"]);
    const params = request.nextUrl.searchParams;
    const { inicio, fim } = parseMeses(params);
    return { linhas: await getLinhasDre(inicio, fim, parseFiliais(params)) };
  }, "dre");
}
