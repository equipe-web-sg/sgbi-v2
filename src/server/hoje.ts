import "server-only";

import { lerDataSistema } from "@/lib/hoje";
import { statusDoVx, VxError } from "./vx";

/** Dia de hoje segundo o VX; `dia` é `null` quando a API não respondeu ou não informou a data. */
export type DiaDoVx = { dia: string | null };

// O "hoje" do VX muda uma vez por dia: um minuto de cache poupa o `/status` a cada tela aberta. Quando a
// API não responde, a falha também fica guardada por pouco tempo, para não insistir a cada consulta.
const VALIDADE_MS = 60_000;
const VALIDADE_FALHA_MS = 15_000;
let guardado: { ate: number; valor: DiaDoVx } | null = null;

/**
 * Dia do sistema do VX (`dataSistema` do `GET /status`). Não é o do relógio do BI: em homologação o VX
 * fica semanas atrás, e é nesse dia que as rotas "online" respondem.
 */
export async function diaDoVx(): Promise<DiaDoVx> {
  const agora = Date.now();
  if (guardado && guardado.ate > agora) return guardado.valor;
  try {
    const status = await statusDoVx();
    const dia = lerDataSistema(status.dataSistema);
    guardado = { ate: agora + (dia ? VALIDADE_MS : VALIDADE_FALHA_MS), valor: { dia } };
  } catch (error) {
    // API fora do ar, lenta ou recusando: a tela cai no dia do navegador e mostra só o banco.
    if (!(error instanceof VxError)) throw error;
    guardado = { ate: agora + VALIDADE_FALHA_MS, valor: { dia: null } };
  }
  return guardado.valor;
}
