import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { getJson, STALE_TIME } from "@/lib/api";
import type { DreResponse, Mes, OpcoesDreResponse } from "./types";

const BASE = "/api/dre";

export const dreQueries = {
  /** Filiais e meses com DRE (a DRE tem a própria lista de filiais, P56). */
  opcoes: () =>
    queryOptions({
      queryKey: ["dre", "opcoes"],
      queryFn: () => getJson<OpcoesDreResponse>(`${BASE}/opcoes`),
      staleTime: Infinity,
    }),

  /** Linhas da DRE de cada mês no intervalo (o período, a comparação e a evolução vêm de uma consulta só). */
  linhas: (filiais: number[], intervalo: { inicio: Mes; fim: Mes } | null) => {
    const params = {
      filiais: [...filiais].sort((primeiro, segundo) => primeiro - segundo).join(","),
      inicio: intervalo?.inicio ?? "",
      fim: intervalo?.fim ?? "",
    };
    return queryOptions({
      queryKey: ["dre", "linhas", params],
      queryFn: () => getJson<DreResponse>(`${BASE}/linhas`, params),
      staleTime: STALE_TIME,
      placeholderData: keepPreviousData,
      enabled: filiais.length > 0 && !!intervalo,
    });
  },
};
