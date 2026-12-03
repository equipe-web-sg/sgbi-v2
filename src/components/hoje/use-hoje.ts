"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { diaDoVxQuery, diasSemCargaQuery, hojeResumoQuery } from "@/lib/api";
import type { DadosCalendario } from "@/lib/calendario";
import type { FiliaisResponse, Origem, Periodo } from "@/lib/filtros";
import { hojeLocal, hojePrecisaDaApi, horaLocal, type LeituraHoje, type ResumoHoje } from "@/lib/hoje";

/**
 * Dia de hoje: o do sistema do VX (em homologação ele fica semanas atrás do relógio) ou, enquanto o VX não
 * responde, o do navegador.
 */
export function useDiaDeHoje(): { hoje: string; doVx: boolean } {
  const consulta = useQuery(diaDoVxQuery());
  const [local] = useState(() => hojeLocal(new Date()));
  const diaDoVx = consulta.data?.dia ?? null;
  return { hoje: diaDoVx ?? local, doVx: !!diaDoVx };
}

export const LEITURA_INATIVA: LeituraHoje = { situacao: "inativa" };

/**
 * Leitura das vendas de hoje no VX para a tela (D56). Só lê quando o período mostrado tem hoje e o banco
 * ainda não tem o dia (`hojePrecisaDaApi`): fora disso não chama a API. `resumo` só vem com a leitura feita
 * (falha ou leitura em andamento não deixam número velho nos cards); atualiza sozinha a cada
 * `INTERVALO_HOJE_MINUTOS`.
 */
export function useDadosDeHoje({
  periodo,
  dataMaxima,
  filiais,
  origem,
}: {
  periodo: Periodo;
  dataMaxima: string | null;
  filiais: number[];
  origem: Origem;
}): { hoje: string; entra: boolean; leitura: LeituraHoje; resumo: ResumoHoje | undefined } {
  const { hoje } = useDiaDeHoje();
  const entra = filiais.length > 0 && hojePrecisaDaApi({ hoje, periodo, dataMaxima });
  const consulta = useQuery({ ...hojeResumoQuery(filiais, origem), enabled: entra });

  const leitura = useMemo<LeituraHoje>(() => {
    if (!entra) return LEITURA_INATIVA;
    if (consulta.isError) return { situacao: "falhou", tentativaEm: horaLocal(new Date(consulta.errorUpdatedAt)) };
    if (consulta.data) return { situacao: "ok", lidoEm: horaLocal(new Date(consulta.data.lidoEm)) };
    return { situacao: "carregando" };
  }, [entra, consulta.isError, consulta.errorUpdatedAt, consulta.data]);

  return { hoje, entra, leitura, resumo: entra && !consulta.isError ? consulta.data : undefined };
}

/**
 * Dados do filtro de datas: primeiro e último dia carregados, dias sem carga e o dia de hoje. `null` até as
 * filiais chegarem. Os dias sem carga vêm de uma consulta pesada à parte: enquanto ela não responde, o
 * calendário já funciona e só não mostra esses dias esmaecidos.
 */
export function useCalendario(
  filiais: FiliaisResponse | undefined,
  leitura: LeituraHoje["situacao"],
): DadosCalendario | null {
  const { hoje } = useDiaDeHoje();
  const semCarga = useQuery(diasSemCargaQuery());
  const diasSemCarga = useMemo(() => new Set(semCarga.data?.dias ?? []), [semCarga.data]);
  return useMemo(
    () =>
      filiais
        ? { dataMinima: filiais.dataMinima, dataMaxima: filiais.dataMaxima, diasSemCarga, hoje, leitura }
        : null,
    [filiais, diasSemCarga, hoje, leitura],
  );
}
