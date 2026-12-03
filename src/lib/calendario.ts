import { addDays, daysInMonth, eachDay, firstDayOfMonth, lastDayOfMonth, mesesDoPeriodo } from "./date";
import type { Periodo } from "./filtros";
import { formatData } from "./format";
import type { LeituraHoje } from "./hoje";

// Regras do filtro de datas (D57): o calendário navega livremente e marca o que não tem dados.

export type DadosCalendario = {
  dataMinima: string | null;
  dataMaxima: string | null;
  /** Dias entre a primeira e a última carga sem venda em nenhuma filial. */
  diasSemCarga: ReadonlySet<string>;
  /** Dia de hoje (o do VX, ou o do navegador quando o VX não respondeu). */
  hoje: string;
  leitura: LeituraHoje["situacao"];
};

/** Por que um dia aparece diferente no calendário (balão do dia). */
export type MotivoDia = { tipo: "sem-dados" | "hoje"; texto: string };

/** Dias de `dataMinima` a `dataMaxima` que não estão em `diasComVenda`. */
export function diasSemCarga(diasComVenda: readonly string[], dataMinima: string | null, dataMaxima: string | null): string[] {
  if (!dataMinima || !dataMaxima || dataMinima > dataMaxima) return [];
  const comVenda = new Set(diasComVenda);
  return eachDay({ inicio: dataMinima, fim: dataMaxima }).filter((dia) => !comVenda.has(dia));
}

function textoDeHoje(leitura: DadosCalendario["leitura"]): string {
  switch (leitura) {
    case "ok":
      return "Hoje: o dia está em andamento; os dados vêm do VX, em tempo real, somados à carga do headquarter.";
    case "falhou":
      return "Hoje: sem os dados do VX; os valores do dia só aparecem depois da carga da noite.";
    case "carregando":
      return "Hoje: buscando os dados do dia no VX…";
    case "inativa":
      return "Hoje: o dia está em andamento. Os dados do dia vêm do VX quando o período mostrado inclui hoje.";
  }
}

/**
 * Balão de um dia do calendário, ou `null` quando é um dia comum com dados. Ordem: futuro, hoje, antes do
 * início dos dados, dia sem carga e carga que ainda não chegou.
 */
export function motivoDoDia(dia: string, dados: DadosCalendario): MotivoDia | null {
  const { hoje, dataMinima, dataMaxima } = dados;
  if (dia > hoje) return { tipo: "sem-dados", texto: "Dia futuro: sem dados." };
  if (dia === hoje) {
    if (dataMaxima && dataMaxima >= hoje) return { tipo: "hoje", texto: "Hoje: dia já carregado pelo headquarter." };
    return { tipo: "hoje", texto: textoDeHoje(dados.leitura) };
  }
  if (dataMinima && dia < dataMinima) {
    return { tipo: "sem-dados", texto: `Sem dados: os dados começam em ${formatData(dataMinima)}.` };
  }
  if (dados.diasSemCarga.has(dia)) return { tipo: "sem-dados", texto: "Sem dados: dia sem carga do headquarter." };
  if (dataMaxima && dia > dataMaxima) return { tipo: "sem-dados", texto: "Sem dados: a carga deste dia ainda não chegou." };
  return null;
}

export type AtalhoPeriodo = { id: string; label: string; intervalo: Periodo };

/** Período inicial das telas: do dia 1 do mês da última carga até ela. `null` sem carga. */
export function periodoDaUltimaCarga(dataMaxima: string | null): Periodo | null {
  return dataMaxima ? { inicio: firstDayOfMonth(dataMaxima), fim: dataMaxima } : null;
}

/** Atalhos do Período: a maioria a partir do dia de hoje; "Mês da última carga" a partir do último dia carregado. */
export function atalhosDePeriodo(hoje: string, dataMaxima: string | null): AtalhoPeriodo[] {
  const mesAnterior = addDays(firstDayOfMonth(hoje), -1);
  const ultimaCarga = periodoDaUltimaCarga(dataMaxima);
  return [
    { id: "hoje", label: "Hoje", intervalo: { inicio: hoje, fim: hoje } },
    { id: "ontem", label: "Ontem", intervalo: { inicio: addDays(hoje, -1), fim: addDays(hoje, -1) } },
    { id: "7-dias", label: "Últimos 7 dias", intervalo: { inicio: addDays(hoje, -6), fim: hoje } },
    { id: "30-dias", label: "Últimos 30 dias", intervalo: { inicio: addDays(hoje, -29), fim: hoje } },
    { id: "90-dias", label: "Últimos 90 dias", intervalo: { inicio: addDays(hoje, -89), fim: hoje } },
    ...(ultimaCarga ? [{ id: "ultima-carga", label: "Mês da última carga", intervalo: ultimaCarga }] : []),
    { id: "mes-atual", label: "Mês atual", intervalo: { inicio: firstDayOfMonth(hoje), fim: lastDayOfMonth(hoje) } },
    {
      id: "mes-anterior",
      label: "Mês anterior",
      intervalo: { inicio: firstDayOfMonth(mesAnterior), fim: lastDayOfMonth(mesAnterior) },
    },
  ];
}

export type OpcaoMes = { mes: string; semDados: boolean; atual: boolean };

/**
 * Meses dos seletores de Metas e do Fluxo de Caixa: os que têm venda, os de `extras` (ex.: com meta), o
 * mês escolhido e o de hoje, e os que ficam entre a primeira carga e hoje. O mês sem nenhum dia com venda
 * é `semDados` (continua selecionável). Do mais novo para o mais antigo.
 */
export function opcoesDeMes(dados: DadosCalendario, extras: readonly string[]): OpcaoMes[] {
  const { dataMinima, dataMaxima, hoje } = dados;
  const mesAtual = hoje.slice(0, 7);
  const entreCargaEHoje = dataMinima ? mesesDoPeriodo({ inicio: dataMinima, fim: hoje }) : [];
  const meses = [...new Set([...entreCargaEHoje, ...extras, mesAtual])].sort().reverse();
  return meses.map((mes) => {
    const inicio = dataMinima && `${mes}-01` < dataMinima ? dataMinima : `${mes}-01`;
    const limite = `${mes}-${String(daysInMonth(`${mes}-01`)).padStart(2, "0")}`;
    const fim = dataMaxima && limite > dataMaxima ? dataMaxima : limite;
    const dias = inicio <= fim ? eachDay({ inicio, fim }) : [];
    const semDados = !dias.some((dia) => !dados.diasSemCarga.has(dia));
    return { mes, semDados, atual: mes === mesAtual };
  });
}
