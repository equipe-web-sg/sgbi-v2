import { connection } from "next/server";
import { diaDoVx } from "@/server/hoje";
import { handle } from "@/server/params";

export async function GET() {
  // Roda na requisição, não no build: o build (Docker) não tem banco nem API do VX.
  await connection();
  return handle(() => diaDoVx(), "hoje-dia");
}
