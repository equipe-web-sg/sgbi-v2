"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, useSyncExternalStore } from "react";
import { diaDoVxQuery, diasSemCargaQuery } from "@/lib/api";
import type { DadosCalendario } from "@/lib/calendario";
import type { FiliaisResponse } from "@/lib/filtros";
import { hojeLocal, horaLocal, type LeituraHoje } from "@/lib/hoje";

type Simulacao = "inclui" | "carregando" | "falha";

const semAssinatura = () => () => {};
const buscaDaPagina = () => window.location.search;

/**
 * Só em desenvolvimento: `?hoje=inclui`, `?hoje=carregando` ou `?hoje=falha` na URL da tela simula a
 * leitura dos dados de hoje, para ver o ícone e o balão de cada estado enquanto a leitura real do VX não
 * está ativa (o VX de homologação também não tem vendas no dia dele). Fora de desenvolvimento é ignorada.
 */
function useSimulacao(): Simulacao | null {
  const busca = useSyncExternalStore(semAssinatura, buscaDaPagina, () => "");
  if (process.env.NODE_ENV !== "development") return null;
  const valor = new URLSearchParams(busca).get("hoje");
  return valor === "inclui" || valor === "carregando" || valor === "falha" ? valor : null;
}

/**
 * Dia de hoje: o do sistema do VX (em homologação ele fica semanas atrás do relógio) ou, enquanto o VX não
 * responde, o do navegador. Na simulação (desenvolvimento), o do navegador.
 */
export function useDiaDeHoje(): { hoje: string; doVx: boolean } {
  const consulta = useQuery(diaDoVxQuery());
  const simulacao = useSimulacao();
  const [local] = useState(() => hojeLocal(new Date()));
  const diaDoVx = simulacao ? null : (consulta.data?.dia ?? null);
  return { hoje: diaDoVx ?? local, doVx: !!diaDoVx };
}

const INATIVA: LeituraHoje = { situacao: "inativa" };

/**
 * Situação da leitura dos dados de hoje. A leitura real do VX (etapa 4 de `docs/dados-do-dia.md`) ainda
 * não existe: até lá é sempre `inativa`, e só a simulação de desenvolvimento muda isso.
 */
export function useLeituraDeHoje(): LeituraHoje {
  const simulacao = useSimulacao();
  const [hora] = useState(() => horaLocal(new Date()));
  return useMemo<LeituraHoje>(() => {
    switch (simulacao) {
      case "inclui":
        return { situacao: "ok", lidoEm: hora };
      case "carregando":
        return { situacao: "carregando" };
      case "falha":
        return { situacao: "falhou", tentativaEm: hora };
      default:
        return INATIVA;
    }
  }, [simulacao, hora]);
}

/**
 * Dados do filtro de datas: primeiro e último dia carregados, dias sem carga e o dia de hoje. `null` até as
 * filiais chegarem. Os dias sem carga vêm de uma consulta pesada à parte: enquanto ela não responde, o
 * calendário já funciona e só não mostra esses dias em cinza.
 */
export function useCalendario(filiais: FiliaisResponse | undefined): DadosCalendario | null {
  const { hoje } = useDiaDeHoje();
  const leitura = useLeituraDeHoje();
  const semCarga = useQuery(diasSemCargaQuery());
  const diasSemCarga = useMemo(() => new Set(semCarga.data?.dias ?? []), [semCarga.data]);
  return useMemo(
    () =>
      filiais
        ? {
            dataMinima: filiais.dataMinima,
            dataMaxima: filiais.dataMaxima,
            diasSemCarga,
            hoje,
            leitura: leitura.situacao,
          }
        : null,
    [filiais, diasSemCarga, hoje, leitura.situacao],
  );
}
