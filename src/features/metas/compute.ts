import { diferencaPp, percentual } from "@/lib/calc";
import { daysBetween, eachDay } from "@/lib/date";
import { METAS_CONFIG } from "./config";
import { somaMetaDiaria } from "./metas";
import type { MetaDia, Periodo, RealizadoDia, StatusMargem, StatusMeta } from "./types";

export { diferencaPp, percentual, somaMetaDiaria };

const dias = (periodo: Periodo) => daysBetween(periodo.inicio, periodo.fim) + 1;

/** Venda e custo somados dos dias de `p` (null quando não há nenhum dia com carga). */
export function somaRealizado(diasRealizados: RealizadoDia[], periodo: Periodo | null): { venda: number; custo: number } | null {
  if (!periodo) return null;
  let venda = 0;
  let custo = 0;
  let encontrou = false;
  for (const realizadoDia of diasRealizados) {
    if (realizadoDia.data < periodo.inicio || realizadoDia.data > periodo.fim) continue;
    encontrou = true;
    venda += realizadoDia.venda;
    custo += realizadoDia.custo;
  }
  return encontrou ? { venda, custo } : null;
}

/** Situação contra o ritmo: realizado × meta esperada até a referência (config.ts). */
export function statusMeta(realizado: number, metaEsperada: number | null, decorrido: Periodo | null): StatusMeta {
  if (!decorrido) return "aguardando";
  if (!metaEsperada) return "sem-meta";
  const ritmo = (realizado / metaEsperada) * 100;
  if (ritmo >= METAS_CONFIG.ritmo.acimaDe) return "acima";
  if (ritmo >= METAS_CONFIG.ritmo.noRitmoDe) return "no-ritmo";
  return "abaixo";
}

/**
 * Projeção de fechamento do período. Com meta: mantém o ritmo atual sobre a
 * curva da meta (realizado ÷ meta esperada × meta). Sem meta: média diária
 * do realizado × dias do período (P35).
 */
export function projecao(
  realizado: number,
  meta: number | null,
  metaEsperada: number | null,
  periodo: Periodo,
  decorrido: Periodo | null,
): number | null {
  if (!decorrido) return null;
  if (meta && metaEsperada) return (realizado / metaEsperada) * meta;
  return (realizado / dias(decorrido)) * dias(periodo);
}

/** Situação da margem atual contra a meta de margem, em p.p. (config.ts). */
export function statusMargem(margem: number | null, metaMargem: number | null): StatusMargem {
  if (margem == null || metaMargem == null) return "sem-meta";
  const diferenca = margem - metaMargem;
  if (diferenca >= -METAS_CONFIG.margem.okAte) return "ok";
  if (diferenca >= -METAS_CONFIG.margem.atencaoAte) return "atencao";
  return "critico";
}

export type ResumoMeta = {
  meta: number | null;
  /** Meta esperada até a referência (até ontem, quando hoje está somado ao realizado, D56). */
  metaEsperada: number | null;
  realizado: number;
  /** Realizado que conta para o ritmo, a situação e a projeção: o dos dias fechados (sem hoje). */
  realizadoRitmo: number;
  /** O ritmo ignora hoje, que ainda está em andamento (P67). */
  ritmoSemHoje: boolean;
  /** Realizado ÷ meta do período inteiro. */
  atingimento: number | null;
  /** Realizado − meta do período (negativo = quanto falta). */
  diferenca: number | null;
  projecao: number | null;
  /** Projeção ÷ meta. */
  projecaoSobreMeta: number | null;
  status: StatusMeta;
  margem: number | null;
  metaMargem: number | null;
  /** Margem atual − meta de margem (p.p.). */
  diferencaMargem: number | null;
  statusMargem: StatusMargem;
};

export function resumirMeta(entrada: {
  meta: { meta: number; metaLucro: number } | null;
  metaEsperada: number | null;
  venda: number;
  custo: number;
  periodo: Periodo;
  decorrido: Periodo | null;
  /**
   * Quando hoje está somado ao realizado (D56), o ritmo, a situação e a projeção comparam só os dias fechados,
   * dos dois lados (um dia pela metade contra a meta do dia inteiro mostraria "Abaixo" a manhã toda). Sem hoje,
   * é o mesmo `venda`, `metaEsperada` e `decorrido`. `metaEsperada` deve ser a dos dias fechados.
   */
  ritmo?: { venda: number; decorrido: Periodo | null };
}): ResumoMeta {
  const meta = entrada.meta?.meta || null;
  const { venda, custo, metaEsperada, periodo, decorrido } = entrada;
  const base = entrada.ritmo ?? { venda, decorrido };
  const proj = projecao(base.venda, meta, metaEsperada, periodo, base.decorrido);
  const margem = decorrido && venda ? percentual(venda - custo, venda) : null;
  const metaMargem = meta && entrada.meta ? percentual(entrada.meta.metaLucro, meta) : null;
  return {
    meta,
    metaEsperada,
    realizado: venda,
    realizadoRitmo: base.venda,
    ritmoSemHoje: base.decorrido?.fim !== decorrido?.fim,
    atingimento: meta ? percentual(venda, meta) : null,
    diferenca: meta != null ? venda - meta : null,
    projecao: proj,
    projecaoSobreMeta: meta && proj != null ? percentual(proj, meta) : null,
    status: statusMeta(base.venda, metaEsperada, base.decorrido),
    margem,
    metaMargem,
    diferencaMargem: diferencaPp(margem, metaMargem),
    statusMargem: statusMargem(margem, metaMargem),
  };
}

export type PontoCumprimento = {
  data: string;
  /** Venda acumulada até o dia (só até a referência). */
  realizado: number | null;
  /** Meta acumulada esperada até o dia. */
  meta: number | null;
  /** Projeção de fechamento (da referência ao fim do mês). */
  projecao: number | null;
};

/**
 * Curvas acumuladas do mês: realizado até a referência, meta esperada no mês
 * inteiro e a projeção a partir da referência (mesmo ritmo da meta ou, sem
 * meta, a média diária).
 */
export function curvaCumprimento(
  mes: Periodo,
  referencia: string,
  metas: MetaDia[],
  realizados: RealizadoDia[],
  /** Dia até o qual vale o ritmo da projeção: ontem, quando `referencia` é hoje (D56). Padrão: a referência. */
  referenciaRitmo: string = referencia,
): PontoCumprimento[] {
  const metaPorDia = new Map(metas.map((metaDia) => [metaDia.data, metaDia.meta]));
  const vendaPorDia = new Map(realizados.map((realizadoDia) => [realizadoDia.data, realizadoDia.venda]));
  const temMeta = metas.some((metaDia) => metaDia.data >= mes.inicio && metaDia.data <= mes.fim && metaDia.meta > 0);

  let metaAcumulada = 0;
  let realizadoAcumulado = 0;
  const pontos = eachDay(mes).map((data) => {
    metaAcumulada += metaPorDia.get(data) ?? 0;
    if (data <= referencia) realizadoAcumulado += vendaPorDia.get(data) ?? 0;
    return { data, metaAcumulada, realizadoAcumulado };
  });

  const naReferencia = pontos.find((periodo) => periodo.data === referenciaRitmo);
  const diasDecorridos = pontos.filter((periodo) => periodo.data <= referenciaRitmo).length;
  const ritmo =
    naReferencia && temMeta && naReferencia.metaAcumulada > 0
      ? naReferencia.realizadoAcumulado / naReferencia.metaAcumulada
      : null;
  const mediaDiaria = naReferencia && diasDecorridos ? naReferencia.realizadoAcumulado / diasDecorridos : 0;

  return pontos.map((periodo, indice) => {
    const depois = naReferencia && periodo.data >= referenciaRitmo;
    let proj: number | null = null;
    if (depois) {
      proj =
        ritmo != null
          ? naReferencia.realizadoAcumulado + (periodo.metaAcumulada - naReferencia.metaAcumulada) * ritmo
          : naReferencia.realizadoAcumulado + mediaDiaria * (indice + 1 - diasDecorridos);
    }
    return {
      data: periodo.data,
      realizado: periodo.data <= referencia ? periodo.realizadoAcumulado : null,
      meta: temMeta ? periodo.metaAcumulada : null,
      projecao: proj,
    };
  });
}
