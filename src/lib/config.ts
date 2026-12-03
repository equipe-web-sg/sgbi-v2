import { periodoDoMes } from "./date";
import type { Periodo } from "./filtros";

/**
 * Período inicial das telas: o mês atual inteiro (do dia 1 ao último dia), pelo relógio
 * do navegador. Chame ao abrir a tela (`useState(() => ...)`), não no escopo do módulo,
 * para não congelar o mês do momento em que o código foi carregado.
 * Painel e Vendas só usam este período até as filiais chegarem: depois abrem no mês da última carga (`periodoDaUltimaCarga`, `calendario.ts`). Em P7 (docs/decisoes-e-pendencias.md) está a proposta de ir só até ontem.
 */
export const periodoPadrao = (): Periodo => periodoDoMes(new Date());

/**
 * De quanto em quanto tempo os dados de hoje (API do VX) são lidos de novo.
 * Provisório até o P68 (o BI antigo usa o parâmetro `ATUALIZAR_PAINEL_AUTOMATICAMENTE`).
 */
export const INTERVALO_HOJE_MINUTOS = 5;
