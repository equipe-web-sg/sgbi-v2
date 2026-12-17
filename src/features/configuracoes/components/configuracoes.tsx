"use client";

import Icon from "@mdi/react";
import { mdiAlertCircle, mdiCheckCircle, mdiCloseCircle, mdiContentSaveOutline, mdiRestore } from "@mdi/js";
import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { salvarSituacao, situacaoQuery } from "@/lib/api";
import {
  criterios,
  erroDosLimites,
  IDS_INDICADORES,
  INDICADORES,
  numeroDigitado,
  PARAMETROS_PADRAO,
  ROTULO_SITUACAO,
  SITUACOES,
  type IndicadorSituacao,
  type Limites,
  type ParametrosSituacao,
  type Situacao,
} from "@/lib/situacao";

type TextosDosCampos = Record<IndicadorSituacao, Record<keyof Limites, string>>;

const paraTexto = (valor: number) => String(valor).replace(".", ",");

function paraTextosDosCampos(parametros: ParametrosSituacao): TextosDosCampos {
  return Object.fromEntries(
    IDS_INDICADORES.map((id) => [id, { bom: paraTexto(parametros[id].bom), atencao: paraTexto(parametros[id].atencao) }]),
  ) as TextosDosCampos;
}

const ESTILO: Record<Situacao, { icone: string; classe: string }> = {
  bom: { icone: mdiCheckCircle, classe: "bg-positive-highlight text-success" },
  atencao: { icone: mdiAlertCircle, classe: "bg-summary-orange-bg text-warning" },
  critico: { icone: mdiCloseCircle, classe: "bg-negative-highlight text-error" },
};

const BOTAO =
  "flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium shadow-xs transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50";

function CardIndicador({
  id,
  campos,
  onChange,
  desabilitado,
}: {
  id: IndicadorSituacao;
  campos: Record<keyof Limites, string>;
  onChange: (campos: Record<keyof Limites, string>) => void;
  desabilitado: boolean;
}) {
  const indicador = INDICADORES[id];
  const limites = { bom: numeroDigitado(campos.bom), atencao: numeroDigitado(campos.atencao) };
  const erro = erroDosLimites(id, limites);
  const frases = erro ? null : criterios(id, limites as Limites);

  return (
    <Card className="min-w-0">
      <CardHeader>
        <div>
          <p className="text-xs font-semibold text-primary">{indicador.relatorio}</p>
          <CardTitle>{indicador.titulo}</CardTitle>
        </div>
      </CardHeader>
      <div className="flex flex-1 flex-col gap-4 px-4 pb-4 pt-1.5">
        <CardDescription className="xl:min-h-12">{indicador.descricao}</CardDescription>
        {(["bom", "atencao"] as const).map((campo) => (
          <Field key={campo} label={indicador.campos[campo]} htmlFor={`${id}-${campo}`}>
            <div className="relative">
              <input
                id={`${id}-${campo}`}
                type="text"
                inputMode="decimal"
                value={campos[campo]}
                disabled={desabilitado}
                aria-invalid={erro != null}
                aria-describedby={erro ? `${id}-erro` : undefined}
                onChange={(evento) => onChange({ ...campos, [campo]: evento.target.value })}
                className="h-9 w-full rounded-lg border bg-card pl-3 pr-12 text-sm tabular-nums shadow-xs outline-none focus-visible:border-primary aria-invalid:border-error disabled:opacity-50"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                {indicador.unidade}
              </span>
            </div>
          </Field>
        ))}
        {erro || !frases ? (
          <p id={`${id}-erro`} role="alert" className="text-xs text-error">
            {erro}
          </p>
        ) : (
          <dl className="flex flex-col gap-2 text-xs">
            {SITUACOES.map((situacao) => (
              <div key={situacao} className="flex items-start gap-2">
                <dt className={`inline-flex w-[5.5rem] shrink-0 items-center gap-1 rounded-md px-2 py-0.5 font-medium ${ESTILO[situacao].classe}`}>
                  <Icon path={ESTILO[situacao].icone} size={0.6} aria-hidden />
                  {ROTULO_SITUACAO[situacao]}
                </dt>
                <dd className="pt-0.5 text-muted-foreground">{frases[situacao]}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </Card>
  );
}

async function substituirDescartandoLeiturasEmAndamento(queryClient: QueryClient, salvos: ParametrosSituacao) {
  const { queryKey } = situacaoQuery();
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData(queryKey, salvos);
}

export function Configuracoes() {
  const consulta = useQuery(situacaoQuery());
  const queryClient = useQueryClient();
  const [rascunhoEditado, setRascunhoEditado] = useState<TextosDosCampos | null>(null);
  const salvamento = useMutation({
    mutationFn: salvarSituacao,
    onSuccess: async (salvos) => {
      await substituirDescartandoLeiturasEmAndamento(queryClient, salvos);
      setRascunhoEditado(null);
    },
  });

  if (!consulta.data) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-24 text-sm text-muted-foreground">
        {consulta.isError ? (
          <>
            <p className="text-error">{consulta.error.message}</p>
            <button type="button" className={`${BOTAO} bg-card`} onClick={() => void consulta.refetch()}>
              Tentar novamente
            </button>
          </>
        ) : (
          <span className="flex items-center gap-2">
            <Spinner className="size-5 text-primary" /> Carregando…
          </span>
        )}
      </div>
    );
  }

  const emVigor = paraTextosDosCampos(consulta.data);
  const rascunho = rascunhoEditado ?? emVigor;
  const parametros = Object.fromEntries(
    IDS_INDICADORES.map((id) => [id, { bom: numeroDigitado(rascunho[id].bom), atencao: numeroDigitado(rascunho[id].atencao) }]),
  );
  const valido = IDS_INDICADORES.every((id) => erroDosLimites(id, parametros[id]) === null);
  const alterado = JSON.stringify(rascunho) !== JSON.stringify(emVigor);
  const editar = (novo: TextosDosCampos) => {
    salvamento.reset();
    setRascunhoEditado(novo);
  };

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-2.5">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Configurações</h1>
        <p className="text-xs text-muted-foreground">
          Defina quando cada indicador aparece como Bom, Atenção ou Crítico. Vale para todos os usuários.
        </p>
      </div>

      <form
        className="flex flex-col gap-2.5"
        onSubmit={(evento) => {
          evento.preventDefault();
          if (valido && alterado && !salvamento.isPending) salvamento.mutate(parametros as ParametrosSituacao);
        }}
      >
        <h2 className="mt-1 text-base font-semibold">Situação dos relatórios</h2>
        <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
          {IDS_INDICADORES.map((id) => (
            <CardIndicador
              key={id}
              id={id}
              campos={rascunho[id]}
              desabilitado={salvamento.isPending}
              onChange={(campos) => editar({ ...rascunho, [id]: campos })}
            />
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={!valido || !alterado || salvamento.isPending}
            className={`${BOTAO} border-primary bg-primary text-primary-foreground hover:bg-primary/90`}
          >
            {salvamento.isPending ? <Spinner className="size-4" /> : <Icon path={mdiContentSaveOutline} size={0.75} aria-hidden />}
            Salvar
          </button>
          <button
            type="button"
            disabled={!alterado || salvamento.isPending}
            onClick={() => {
              salvamento.reset();
              setRascunhoEditado(null);
            }}
            className={`${BOTAO} bg-card hover:border-primary/60 hover:text-primary`}
          >
            Descartar alterações
          </button>
          <button
            type="button"
            disabled={salvamento.isPending}
            onClick={() => editar(paraTextosDosCampos(PARAMETROS_PADRAO))}
            className={`${BOTAO} bg-card hover:border-primary/60 hover:text-primary`}
          >
            <Icon path={mdiRestore} size={0.75} aria-hidden />
            Preencher com o padrão
          </button>
          <p role="status" className={`text-xs ${salvamento.isError ? "text-error" : "text-success"}`}>
            {salvamento.isError ? salvamento.error.message : salvamento.isSuccess ? "Configurações salvas." : ""}
          </p>
        </div>
      </form>
    </div>
  );
}
