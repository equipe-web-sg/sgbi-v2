import { connection } from "next/server";
import { getOpcoesDre } from "@/features/dre/server/data";
import { exigirAcesso } from "@/server/acesso";
import { handle } from "@/server/params";

export async function GET() {
  // Roda na requisição, não no build: o build (Docker) não tem acesso ao banco do cliente.
  await connection();
  return handle(async () => {
    await exigirAcesso("dre", ["dre"]);
    return getOpcoesDre();
  }, "dre");
}
