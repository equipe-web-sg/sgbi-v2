import { connection } from "next/server";
import { getDiasSemCarga } from "@/server/filiais";
import { handle } from "@/server/params";

// Rota própria: a consulta varre a analise gerencial inteira (cerca de 5 s na primeira vez) e não pode
// atrasar a lista de filiais, de que o resto da tela depende.
export async function GET() {
  await connection();
  return handle(() => getDiasSemCarga(), "dias-sem-carga");
}
