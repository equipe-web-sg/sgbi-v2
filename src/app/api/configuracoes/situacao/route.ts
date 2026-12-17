import { connection } from "next/server";
import { lerParametros } from "@/lib/situacao";
import { exigirAcesso } from "@/server/acesso";
import { getParametrosSituacao, salvarParametrosSituacao } from "@/server/configuracoes";
import { handle, ParamError } from "@/server/params";
import { usuarioAtual } from "@/server/sessao";

export function GET() {
  return handle(async () => {
    await connection();
    return getParametrosSituacao();
  }, "configuracoes/situacao");
}

export function PUT(request: Request) {
  return handle(async () => {
    await exigirAcesso("configuracoes", []);
    const lido = lerParametros(await request.json().catch(() => null));
    if ("erro" in lido) throw new ParamError(lido.erro);
    const usuario = await usuarioAtual();
    await salvarParametrosSituacao(lido.parametros, usuario!.login);
    return lido.parametros;
  }, "configuracoes/situacao");
}
