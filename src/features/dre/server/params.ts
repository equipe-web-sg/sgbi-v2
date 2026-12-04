import "server-only";

import { ParamError } from "@/server/params";
import { DRE_CONFIG } from "../config";
import type { Mes } from "../types";

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

function parseMes(params: URLSearchParams, nome: string): Mes {
  const valor = params.get(nome) ?? "";
  if (!MES.test(valor)) throw new ParamError(`Parâmetro "${nome}" é obrigatório (YYYY-MM).`);
  return valor;
}

/** Primeiro e último mês pedidos, até `maximoDeMeses`. */
export function parseMeses(params: URLSearchParams): { inicio: Mes; fim: Mes } {
  const inicio = parseMes(params, "inicio");
  const fim = parseMes(params, "fim");
  if (inicio > fim) throw new ParamError('"inicio" deve ser anterior a "fim".');
  const quantidade = (Number(fim.slice(0, 4)) - Number(inicio.slice(0, 4))) * 12 + Number(fim.slice(5)) - Number(inicio.slice(5)) + 1;
  if (quantidade > DRE_CONFIG.maximoDeMeses) {
    throw new ParamError(`O período pode ter no máximo ${DRE_CONFIG.maximoDeMeses} meses.`);
  }
  return { inicio, fim };
}
