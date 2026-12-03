import type { NextRequest } from "next/server";
import { resumoDeHoje } from "@/server/hoje";
import { handle, parseFiliais, parseOrigem } from "@/server/params";

// Vendas de hoje direto do VX (D56). Não passa por `exigirAcesso`: vale para Painel, Vendas e Metas, e quem
// pede já decidiu pela fonte "venda" da tela; a plataforma sem as rotas online responde erro e a tela mostra
// "sem os dados de hoje".
export async function GET(request: NextRequest) {
  return handle(async () => {
    const params = request.nextUrl.searchParams;
    return resumoDeHoje(parseFiliais(params), parseOrigem(params));
  }, "hoje-resumo");
}
