"use client";

import Icon from "@mdi/react";
import { mdiDatabaseClockOutline } from "@mdi/js";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useAvisos, type Aviso } from "@/components/avisos";
import { FiliaisSelect } from "@/components/filtros/filiais-select";
import { BarraEdicao } from "@/components/layout/barra-edicao";
import { BlocoKpis } from "@/components/layout/bloco-kpis";
import { GradePersonalizavel } from "@/components/layout/grade-personalizavel";
import { useLayout } from "@/components/layout/use-layout";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { formatMesAno } from "@/lib/format";
import {
  cascata,
  deslocarMes,
  itensDeDespesa,
  mesesEntre,
  montarArvore,
  periodoDeComparacao,
  receitaDaArvore,
  resumir,
  resumoPorMes,
  ultimoMesComReceita,
} from "../compute";
import { DRE_CONFIG } from "../config";
import { rotuloDoPeriodo, type ContextoExportacao } from "../exportacao";
import { FONTES, LAYOUT_PADRAO, LIMITES, ROTULOS } from "../layout";
import { dreQueries } from "../queries";
import type { Comparacao, Mes } from "../types";
import { CascataCard } from "./cascata-card";
import { DespesasCard } from "./despesas-card";
import { DreTable } from "./dre-table";
import { EvolucaoCard } from "./evolucao-card";
import { kpisDaDre } from "./kpis-dre";

type Estado = { inicio: Mes | null; fim: Mes | null; filiais: number[] | null; comparacao: Comparacao };

const COMPARACOES: { value: Comparacao; label: string }[] = [
  { value: "periodo-anterior", label: "Período anterior" },
  { value: "ano-anterior", label: "Mesmo período do ano anterior" },
];

/** Nomes dos KPIs na lista de ocultos. */
const TITULOS_KPIS: Record<string, string> = {
  "receita-liquida": "Receita Líquida",
  "lucro-bruto": "Lucro Bruto",
  despesas: "Despesas",
  "lucro-liquido": "Lucro Líquido",
};

const carregando = (consulta: { isPending: boolean; isPlaceholderData: boolean; fetchStatus: string }) =>
  (consulta.isPending && consulta.fetchStatus !== "idle") || consulta.isPlaceholderData;

/** Período mais longo que se pode escolher: a comparação e a evolução saem da mesma consulta. */
const MAXIMO_DO_PERIODO = 12;

export function Dre() {
  const opcoes = useQuery(dreQueries.opcoes());
  const [estado, setEstado] = useState<Estado>({ inicio: null, fim: null, filiais: null, comparacao: "periodo-anterior" });
  const grade = useLayout("dre", LAYOUT_PADRAO, LIMITES);

  const mesesDoBanco = opcoes.data?.meses.map((registro) => registro.mes) ?? [];
  const ultimoMes = opcoes.data ? ultimoMesComReceita(opcoes.data.meses) ?? mesesDoBanco.at(-1) ?? null : null;
  const fim = estado.fim ?? ultimoMes;
  const inicio = estado.inicio ?? fim;
  const filiais = estado.filiais ?? opcoes.data?.filiais.map((filial) => filial.codigo) ?? [];

  const periodo = inicio && fim ? mesesEntre(inicio, fim) : [];
  const comparado = inicio && fim ? periodoDeComparacao(inicio, fim, estado.comparacao) : null;
  const mesesComparados = comparado ? mesesEntre(comparado.inicio, comparado.fim) : [];
  const mesesDaEvolucao = fim ? mesesEntre(deslocarMes(fim, -(DRE_CONFIG.mesesDaEvolucao - 1)), fim) : [];
  // Uma consulta traz o período, a comparação e a evolução.
  const intervalo =
    inicio && fim && comparado
      ? { inicio: [comparado.inicio, mesesDaEvolucao[0]].sort()[0], fim }
      : null;
  const consulta = useQuery(dreQueries.linhas(filiais, intervalo));
  const linhas = consulta.data?.linhas ?? [];
  const pendente = carregando(consulta);

  const erro = [opcoes, consulta].find((item) => item.isError);
  const avisos: Aviso[] = [];
  if (erro) {
    avisos.push({
      id: "erro-carregamento",
      nivel: "erro",
      titulo: "Não foi possível carregar a DRE",
      detalhes: [erro.error?.message ?? "Erro desconhecido."],
      acao: { label: "Tentar novamente", onClick: () => void erro.refetch() },
    });
  }
  const semReceita = consulta.data
    ? periodo.filter((mes) => {
        const resumo = resumir(linhas, [mes]);
        return !resumo || resumo.receitaBruta <= 0;
      })
    : [];
  if (semReceita.length) {
    avisos.push({
      id: "dre-sem-receita",
      nivel: "atencao",
      titulo: "Parte do período está sem receita na DRE",
      detalhes: [
        `Sem Receita Bruta em ${semReceita.map(formatMesAno).join(", ")}: a DRE do VX ainda não foi gerada ou fechada nesse mês (P55). Os percentuais usam só a receita que existe.`,
      ],
    });
  }
  useAvisos("dre", avisos);

  const opcoesDeMeses = mesesDoBanco.map((mes) => ({ value: mes, label: formatMesAno(mes) })).reverse();
  const limiteDoFim = inicio ? deslocarMes(inicio, MAXIMO_DO_PERIODO - 1) : null;
  const opcoesDoFim = opcoesDeMeses.filter((opcao) => (!inicio || opcao.value >= inicio) && (!limiteDoFim || opcao.value <= limiteDoFim));

  const cabecalho = (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold tracking-tight">
          DRE <span className="text-base font-medium text-muted-foreground">· Demonstração do Resultado</span>
        </h1>
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <Icon path={mdiDatabaseClockOutline} size={0.6} aria-hidden />
          {ultimoMes ? `Dados até ${formatMesAno(ultimoMes)}` : "Carregando…"}
        </p>
      </div>
      {opcoes.data && inicio && fim ? (
        <div className="flex flex-wrap items-end gap-3">
          <Field label="De">
            <Select
              aria-label="Primeiro mês"
              className="w-36"
              value={inicio}
              options={opcoesDeMeses}
              onValueChange={(mes) =>
                setEstado((atual) => {
                  const fimAtual = atual.fim ?? fim;
                  const limite = deslocarMes(mes, MAXIMO_DO_PERIODO - 1);
                  return { ...atual, inicio: mes, fim: fimAtual < mes ? mes : fimAtual > limite ? limite : fimAtual };
                })
              }
            />
          </Field>
          <Field label="Até">
            <Select
              aria-label="Último mês"
              className="w-36"
              value={fim}
              options={opcoesDoFim}
              onValueChange={(mes) => setEstado((atual) => ({ ...atual, inicio: atual.inicio ?? inicio, fim: mes }))}
            />
          </Field>
          <Field label="Comparar com">
            <Select
              aria-label="Comparar com"
              className="w-64"
              value={estado.comparacao}
              options={COMPARACOES}
              onValueChange={(comparacao) => setEstado((atual) => ({ ...atual, comparacao }))}
            />
          </Field>
          <Field label="Filial">
            <FiliaisSelect
              filiais={opcoes.data.filiais}
              value={filiais}
              onChange={(valor) => setEstado((atual) => ({ ...atual, filiais: valor }))}
            />
          </Field>
          <BarraEdicao grade={grade} rotulos={ROTULOS} rotulosBlocos={{ kpis: { titulo: "Indicadores", itens: TITULOS_KPIS } }} />
        </div>
      ) : (
        <div className="flex h-14 items-center gap-2 text-sm text-muted-foreground">
          <Spinner className="size-5 text-primary" />
          Carregando filtros…
        </div>
      )}
    </div>
  );

  if (!inicio || !fim || !comparado || !opcoes.data) {
    return (
      <div className="mx-auto flex w-full max-w-[1920px] flex-col gap-2.5">
        {cabecalho}
        {opcoes.data && !opcoes.data.meses.length ? (
          <p className="py-16 text-center text-sm text-muted-foreground">Ainda não há DRE no banco do BI.</p>
        ) : (
          <div className="flex h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
            <Spinner className="size-5 text-primary" />
            Carregando…
          </div>
        )}
      </div>
    );
  }

  const rotuloAtual = rotuloDoPeriodo(inicio, fim);
  const rotuloComparacao = rotuloDoPeriodo(comparado.inicio, comparado.fim);
  const arvore = montarArvore(linhas, periodo, mesesComparados);
  const receita = receitaDaArvore(arvore);
  const resumo = resumir(linhas, periodo);
  const anterior = resumir(linhas, mesesComparados);
  const evolucao = resumoPorMes(linhas, mesesDaEvolucao);
  const serieDe = (campo: "receitaLiquida" | "lucroBruto" | "despesas" | "lucroLiquido") =>
    evolucao.map(({ mes, resumo: resumoDoMes }) => ({ data: `${mes}-01`, valor: resumoDoMes ? resumoDoMes[campo] : null }));
  const nomesDasFiliais = opcoes.data.filiais.filter((filial) => filiais.includes(filial.codigo)).map((filial) => filial.descricao);
  const contexto: ContextoExportacao = {
    periodo: rotuloAtual,
    comparacao: rotuloComparacao,
    filiais: filiais.length === opcoes.data.filiais.length ? "Todas as filiais" : `Filiais: ${nomesDasFiliais.join(", ")}`,
    receitaBruta: receita,
    inicio,
    fim,
  };

  return (
    <div className="mx-auto flex w-full max-w-[1920px] flex-col gap-2.5">
      {cabecalho}
      <GradePersonalizavel
        fontes={FONTES}
        grade={grade}
        rotulos={ROTULOS}
        blocos={["kpis"]}
        cards={{
          kpis: (
            <BlocoKpis
              fontes={FONTES}
              grade={grade}
              bloco="kpis"
              maxColunas={4}
              itens={kpisDaDre({
                resumo,
                anterior,
                series: {
                  receitaLiquida: serieDe("receitaLiquida"),
                  lucroBruto: serieDe("lucroBruto"),
                  despesas: serieDe("despesas"),
                  lucroLiquido: serieDe("lucroLiquido"),
                },
                rotuloComparacao: estado.comparacao === "ano-anterior" ? "ano ant." : periodo.length === 1 ? "mês ant." : "período ant.",
                carregando: pendente,
              })}
            />
          ),
          dre: (
            <DreTable
              arvore={arvore}
              receita={receita}
              rotuloAtual={rotuloAtual}
              rotuloComparacao={rotuloComparacao}
              contexto={contexto}
              carregando={pendente}
            />
          ),
          cascata: <CascataCard passos={resumo ? cascata(resumo) : []} receitaBruta={resumo?.receitaBruta ?? 0} rotuloPeriodo={rotuloAtual} carregando={pendente} />,
          evolucao: <EvolucaoCard meses={evolucao} carregando={pendente} />,
          despesas: (
            <DespesasCard
              itens={itensDeDespesa(arvore)}
              receitaBruta={receita.atual}
              rotuloAtual={rotuloAtual}
              contexto={contexto}
              carregando={pendente}
            />
          ),
        }}
      />
    </div>
  );
}
