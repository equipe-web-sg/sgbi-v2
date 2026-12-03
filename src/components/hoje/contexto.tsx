"use client";

import { createContext, use, useMemo, type ReactNode } from "react";
import type { Periodo } from "@/lib/filtros";
import { hojePrecisaDaApi, type ContextoHoje, type EntradaHoje, type LeituraHoje, type ResumoHoje } from "@/lib/hoje";
import { useDiaDeHoje } from "./use-hoje";

export type ValorHoje = ContextoHoje & {
  /** O que cada card e KPI da tela faz com hoje (`HOJE` do `layout.ts`). */
  declaracoes: Record<string, EntradaHoje>;
  /** Por que a tela não soma hoje, quando nenhum card soma (balão do cabeçalho). */
  notaDaTela?: string;
};

const ContextoDeHoje = createContext<ValorHoje | null>(null);

/** Chave do card (`evolucao-venda`) ou do KPI (`kpis:venda`) que está sendo desenhado, como em `FONTES`. */
export const ContextoCardHoje = createContext<string | null>(null);

/**
 * Dados de hoje da tela (D56): o período mostrado, o último dia carregado e a leitura do VX. Os cards leem
 * daqui o ícone "inclui hoje"; a tela envolve o conteúdo todo, cabeçalho incluído.
 */
export function ProvedorHoje({
  periodo,
  dataMaxima,
  leitura,
  resumo,
  declaracoes,
  notaDaTela,
  children,
}: {
  periodo: Periodo;
  dataMaxima: string | null;
  /** Situação da leitura de hoje no VX (`useDadosDeHoje`); `LEITURA_INATIVA` na tela que não soma hoje. */
  leitura: LeituraHoje;
  /** Vendas de hoje lidas (`useDadosDeHoje`), para o balão mostrar a parte de hoje. */
  resumo?: ResumoHoje;
  declaracoes: Record<string, EntradaHoje>;
  notaDaTela?: string;
  children: ReactNode;
}) {
  const { hoje } = useDiaDeHoje();
  const valor = useMemo(
    () => ({ hoje, periodo, dataMaxima, leitura, resumo, declaracoes, notaDaTela }),
    [hoje, periodo, dataMaxima, leitura, resumo, declaracoes, notaDaTela],
  );
  return <ContextoDeHoje value={valor}>{children}</ContextoDeHoje>;
}

/**
 * Dia de hoje quando ele está somado aos números da tela (leitura feita), para os gráficos marcarem esse ponto
 * como parcial; `null` quando não está (fora de um `ProvedorHoje`, período sem hoje, leitura em andamento ou falha).
 */
export function useHojeParcial(): string | null {
  const contexto = use(ContextoDeHoje);
  return contexto && contexto.leitura.situacao === "ok" && hojePrecisaDaApi(contexto) ? contexto.hoje : null;
}

/** Dados de hoje da tela, ou `null` fora de um `ProvedorHoje` (ex.: janela da DFC, que ainda não soma hoje). */
export const useContextoHoje = () => use(ContextoDeHoje);
