"use client";

import Icon from "@mdi/react";
import { mdiDatabaseClockOutline } from "@mdi/js";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useAvisos, type Aviso } from "@/components/avisos";
import { ProvedorHoje } from "@/components/hoje/contexto";
import { AvisoDeHoje } from "@/components/hoje/indicador-hoje";
import { useCalendario, useDadosDeHoje } from "@/components/hoje/use-hoje";
import { BarraEdicao } from "@/components/layout/barra-edicao";
import { BlocoKpis } from "@/components/layout/bloco-kpis";
import { GradePersonalizavel } from "@/components/layout/grade-personalizavel";
import { useLayout } from "@/components/layout/use-layout";
import { Spinner } from "@/components/ui/spinner";
import { variacao } from "@/lib/calc";
import { addDays, lastDayOfMonth } from "@/lib/date";
import type { ResumoHoje } from "@/lib/hoje";
import { formatData, formatMesAno } from "@/lib/format";
import { curvaCumprimento, percentual, resumirMeta, somaMetaDiaria, somaRealizado, type ResumoMeta } from "../compute";
import { dataReferencia, periodosDaReferencia } from "../periodos";
import { metasQueries } from "../queries";
import type { AbaPeriodo, FiltrosMetas, MetaDia, PeriodoMeta, RealizadoDia } from "../types";
import { AbasPeriodo } from "./abas-periodo";
import { calcularLinha, AcompanhamentoTable, type LinhaAcompanhamento } from "./acompanhamento-table";
import { AtingimentoDepartamentos } from "./atingimento-departamentos";
import { MetasPorPeriodo, RankingDepartamentos, ritmo, SituacaoMargem } from "./cards-inferiores";
import { CumprimentoChart } from "./cumprimento-chart";
import { FiltrosMetasBar } from "./filtros-metas";
import { kpisDasMetas, type Comparativo } from "./kpis-metas";
import { FONTES, HOJE, LAYOUT_PADRAO, LIMITES, ROTULOS } from "../layout";

/** Nomes fixos dos KPIs na lista de ocultos (o título do card muda com a aba). */
const TITULOS_KPIS: Record<string, string> = {
  meta: "Meta",
  realizado: "Venda Realizada",
  atingimento: "Atingimento da Meta",
  diferenca: "Diferença para a Meta",
  projecao: "Projeção",
  status: "Status",
};

type FiltrosEstado = Omit<FiltrosMetas, "filiais" | "mes"> & {
  filiais: number[] | null;
  mes: string | null;
};

const carregando = (consulta: { isPending: boolean; isPlaceholderData: boolean; fetchStatus: string }) =>
  (consulta.isPending && consulta.fetchStatus !== "idle") || consulta.isPlaceholderData;

/** Resumo de uma aba a partir das metas diárias e do realizado (ou do total, na aba Ano). */
function resumoDaAba(
  periodoMeta: PeriodoMeta,
  metas: MetaDia[],
  realizados: RealizadoDia[],
  totalAno: { venda: number; custo: number } | undefined,
  hoje: ResumoHoje | undefined,
): ResumoMeta {
  const meta = somaMetaDiaria(metas, periodoMeta.periodo);
  // O ritmo (meta esperada, situação e projeção) conta só os dias fechados; hoje, em andamento, só entra no realizado.
  const esperada = somaMetaDiaria(metas, periodoMeta.decorridoRitmo);
  const totalAnoComHoje = totalAno && hoje ? { venda: totalAno.venda + hoje.venda, custo: totalAno.custo + hoje.custo } : totalAno;
  const real = periodoMeta.id === "ano" ? (periodoMeta.decorrido ? totalAnoComHoje : null) : somaRealizado(realizados, periodoMeta.decorrido);
  const realRitmo = periodoMeta.id === "ano" ? (periodoMeta.decorridoRitmo ? totalAno : null) : somaRealizado(realizados, periodoMeta.decorridoRitmo);
  return resumirMeta({
    meta,
    // Período não começado: nada esperado ainda; sem meta: null.
    metaEsperada: meta ? (esperada?.meta ?? 0) : null,
    venda: real?.venda ?? 0,
    custo: real?.custo ?? 0,
    periodo: periodoMeta.periodo,
    decorrido: periodoMeta.decorrido,
    ritmo: { venda: realRitmo?.venda ?? 0, decorrido: periodoMeta.decorridoRitmo },
  });
}

export function Metas() {
  const filiaisQuery = useQuery(metasQueries.filiais());
  const dataMaxima = filiaisQuery.data?.dataMaxima ?? null;
  const [estado, setEstado] = useState<FiltrosEstado>({
    // null = mês do último dia carregado (resolvido quando as filiais chegam).
    mes: null,
    filiais: null,
    origem: "todos",
    departamento: null,
  });
  const [aba, setAba] = useState<AbaPeriodo>("dia");

  const filtros: FiltrosMetas = {
    ...estado,
    mes: estado.mes ?? dataMaxima?.slice(0, 7) ?? "",
    filiais: estado.filiais ?? filiaisQuery.data?.filiais.map((filial) => filial.codigo) ?? [],
  };
  const opcoes = useQuery(metasQueries.opcoes(filtros.filiais));

  // O "período" da tela é o mês escolhido (a referência anda dentro dele): é ele que pode conter hoje.
  const periodoDoMes = useMemo(
    () => ({ inicio: `${filtros.mes}-01`, fim: filtros.mes ? lastDayOfMonth(`${filtros.mes}-01`) : "" }),
    [filtros.mes],
  );
  const dadosDeHoje = useDadosDeHoje({ periodo: periodoDoMes, dataMaxima, filiais: filtros.filiais, origem: filtros.origem });
  const calendario = useCalendario(filiaisQuery.data, dadosDeHoje.leitura.situacao);

  // Com hoje lido (D56), a referência é hoje; o ritmo continua nos dias fechados (até ontem).
  const hojeLido = dadosDeHoje.resumo;
  const diaDeHoje = hojeLido?.dia ?? null;
  const referencia = filtros.mes && dataMaxima ? dataReferencia(filtros.mes, diaDeHoje ?? dataMaxima) : null;
  const periodos = useMemo(
    () => (filtros.mes && referencia ? periodosDaReferencia(filtros.mes, referencia, diaDeHoje) : []),
    [filtros.mes, referencia, diaDeHoje],
  );
  const ativa = periodos.find((periodoMeta) => periodoMeta.id === aba);
  const porId = (id: AbaPeriodo) => periodos.find((periodoMeta) => periodoMeta.id === id);
  const ano = porId("ano");
  const mes = porId("mes");
  const semana = porId("semana");

  // Janela diária: do início da semana (ou do mês) até a referência.
  const janela =
    mes?.decorrido && semana
      ? {
          inicio: semana.periodo.inicio < mes.periodo.inicio ? semana.periodo.inicio : mes.periodo.inicio,
          fim: mes.decorrido.fim,
        }
      : null;

  const metasAno = useQuery(metasQueries.metasDiarias(filtros, ano?.periodo ?? null));
  const metasComparacao = useQuery(metasQueries.metasDiarias(filtros, ativa?.periodoComparacao ?? null));
  const realizadoMes = useQuery(metasQueries.realizadoDiario(filtros, janela));
  const totalAno = useQuery(metasQueries.total(filtros, ano?.decorrido ?? null));
  const totalComparacao = useQuery(metasQueries.total(filtros, ativa?.comparacao ?? null));
  const departamentos = useQuery(metasQueries.niveis(filtros, "departamento", ativa, diaDeHoje));

  const metasDias = metasAno.data?.dias ?? [];
  // O banco não tem o dia de hoje: ele entra como o último dia, com a venda e o custo lidos do VX.
  const realizados = useMemo(() => {
    const dias = realizadoMes.data?.dias ?? [];
    return hojeLido ? [...dias.filter((dia) => dia.data !== hojeLido.dia), { data: hojeLido.dia, venda: hojeLido.venda, custo: hojeLido.custo }] : dias;
  }, [realizadoMes.data, hojeLido]);
  const metasPendentes = carregando(metasAno);
  const realizadoPendente = carregando(realizadoMes) || (aba === "ano" && carregando(totalAno));

  const resumos = periodos.map((periodoMeta) => ({
    periodo: periodoMeta,
    resumo: resumoDaAba(periodoMeta, metasDias, realizados, totalAno.data, hojeLido),
  }));
  const resumoAtivo = resumos.find((resumo) => resumo.periodo.id === aba)?.resumo;

  // Comparação: meta do período anterior inteiro e realizado até o mesmo ponto.
  let comparativo: Comparativo | null = null;
  if (ativa?.comparacao && metasComparacao.data && totalComparacao.data) {
    const meta = somaMetaDiaria(metasComparacao.data.dias, ativa.periodoComparacao)?.meta ?? null;
    const realizado = totalComparacao.data.venda;
    comparativo = {
      meta,
      realizado,
      atingimento: meta ? percentual(realizado, meta) : null,
      diferenca: meta != null ? realizado - meta : null,
    };
  }

  // Séries diárias da parte decorrida (minigráficos).
  const diasDecorridos = ativa?.decorrido
    ? realizados.filter((realizadoDia) => realizadoDia.data >= ativa.decorrido!.inicio && realizadoDia.data <= ativa.decorrido!.fim)
    : [];
  const metaDoDia = new Map(metasDias.map((metaDia) => [metaDia.data, metaDia.meta]));
  const series = {
    meta: diasDecorridos.map((realizadoDia) => ({
      data: realizadoDia.data,
      valor: metaDoDia.get(realizadoDia.data) ?? null,
    })),
    realizado: diasDecorridos.map((realizadoDia) => ({ data: realizadoDia.data, valor: realizadoDia.venda })),
    atingimento: diasDecorridos.map((realizadoDia) => {
      const metaDia = metaDoDia.get(realizadoDia.data);
      return { data: realizadoDia.data, valor: metaDia ? (realizadoDia.venda / metaDia) * 100 : null };
    }),
  };

  const referenciaRitmo = diaDeHoje ? addDays(diaDeHoje, -1) : referencia;
  const pontosCumprimento =
    mes && referencia && referenciaRitmo ? curvaCumprimento(mes.periodo, referencia, metasDias, realizados, referenciaRitmo) : [];

  const linhasDepartamento: LinhaAcompanhamento[] = ativa
    ? (departamentos.data?.linhas ?? []).map((linhaMetaNivel) => calcularLinha(linhaMetaNivel, ativa))
    : [];
  const comRitmo = linhasDepartamento.filter((linhaAcompanhamento) => ritmo(linhaAcompanhamento.resumo) != null);
  const emRisco = comRitmo
    .filter((linhaAcompanhamento) => linhaAcompanhamento.resumo.status === "abaixo")
    .sort((primeiro, segundo) => ritmo(primeiro.resumo)! - ritmo(segundo.resumo)!);
  const melhores = comRitmo
    .filter((linhaAcompanhamento) => linhaAcompanhamento.resumo.status === "acima" || linhaAcompanhamento.resumo.status === "no-ritmo")
    .sort((primeiro, segundo) => ritmo(segundo.resumo)! - ritmo(primeiro.resumo)!);

  const total: LinhaAcompanhamento | null = resumoAtivo
    ? {
        codigo: 0,
        descricao: "Total",
        pai: null,
        resumo: resumoAtivo,
        variacaoVenda: ativa?.decorrido ? variacao(resumoAtivo.realizado, totalComparacao.data?.venda ?? null) : null,
      }
    : null;
  const esperadoPct =
    resumoAtivo?.meta && resumoAtivo.metaEsperada != null ? (resumoAtivo.metaEsperada / resumoAtivo.meta) * 100 : null;

  const erro = [
    filiaisQuery,
    opcoes,
    metasAno,
    metasComparacao,
    realizadoMes,
    totalAno,
    totalComparacao,
    departamentos,
  ].find((consulta) => consulta.isError);
  const avisos: Aviso[] = [];
  if (erro) {
    avisos.push({
      id: "erro-carregamento",
      nivel: "erro",
      titulo: "Não foi possível carregar parte dos dados",
      detalhes: [erro.error?.message ?? "Erro desconhecido."],
      acao: { label: "Tentar novamente", onClick: () => void erro.refetch() },
    });
  }
  if (!metasPendentes && filtros.mes && !metasDias.some((metaDia) => metaDia.data.startsWith(filtros.mes) && metaDia.meta > 0)) {
    avisos.push({
      id: "sem-meta",
      nivel: "atencao",
      titulo: `Sem meta cadastrada em ${formatMesAno(filtros.mes)}`,
      detalhes: [
        opcoes.data?.mesesComMeta.length
          ? `Meses com meta nas filiais escolhidas: ${opcoes.data.mesesComMeta.map(formatMesAno).join(", ")}.`
          : "Nenhum mês tem meta cadastrada nas filiais escolhidas.",
        "A tela mostra o realizado e a projeção pela média diária.",
      ],
    });
  }
  const dataMinima = filiaisQuery.data?.dataMinima;
  if (mes && dataMinima && mes.periodo.fim < dataMinima) {
    avisos.push({
      id: "sem-venda",
      nivel: "atencao",
      titulo: `Sem venda carregada em ${formatMesAno(filtros.mes)}`,
      detalhes: [
        `A venda carregada começa em ${formatData(dataMinima)}: o realizado aparece zerado e a situação "Abaixo" não reflete a loja.`,
      ],
    });
  }
  // Avisos vão para o botão de triângulo na barra lateral (popup), não para faixas no topo.
  useAvisos("metas", avisos);

  const grade = useLayout("metas", LAYOUT_PADRAO, LIMITES);
  const deptoCarregando = carregando(departamentos);

  return (
    <ProvedorHoje periodo={periodoDoMes} dataMaxima={dataMaxima} leitura={dadosDeHoje.leitura} resumo={dadosDeHoje.resumo} declaracoes={HOJE}>
    <div className="mx-auto flex w-full max-w-[1920px] flex-col gap-2.5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Metas</h1>
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Icon path={mdiDatabaseClockOutline} size={0.6} aria-hidden />
            {referencia ? `Referência ${formatData(referencia)}` : "Carregando…"}
            <AvisoDeHoje />
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {filiaisQuery.data && calendario && opcoes.data && filtros.mes ? (
            <FiltrosMetasBar
              filtros={filtros}
              onChange={(novosFiltros) => setEstado(novosFiltros)}
              filiais={filiaisQuery.data.filiais}
              calendario={calendario}
              mesesComMeta={opcoes.data.mesesComMeta}
              departamentos={opcoes.data.departamentos}
            />
          ) : (
            <div className="flex h-14 items-center gap-2 text-sm text-muted-foreground">
              <Spinner className="size-5 text-primary" />
              Carregando filtros…
            </div>
          )}
          <BarraEdicao
            grade={grade}
            rotulos={ROTULOS}
            rotulosBlocos={{ kpis: { titulo: "Indicadores", itens: TITULOS_KPIS } }}
          />
        </div>
      </div>

      {!referencia || !ativa || !resumoAtivo || !mes || !total ? (
        <div className="flex h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Spinner className="size-5 text-primary" />
          Carregando…
        </div>
      ) : (
        <>
          <AbasPeriodo periodos={periodos} value={aba} onChange={setAba} referencia={referencia} />

          <GradePersonalizavel
            fontes={FONTES}
            grade={grade}
            rotulos={ROTULOS}
            blocos={["kpis"]}
            cards={{
              kpis: (
                <BlocoKpis fontes={FONTES}
                  grade={grade}
                  bloco="kpis"
                  itens={kpisDasMetas({
                    aba: aba,
                    resumo: resumoAtivo,
                    comparativo: comparativo,
                    rotuloComparacao: ativa.rotuloComparacao,
                    series: series,
                    carregando: { meta: metasPendentes, realizado: realizadoPendente },
                  })}
                  maxColunas={6}
                />
              ),
              cumprimento: (
                <CumprimentoChart
                  mes={filtros.mes}
                  referencia={referencia}
                  pontos={pontosCumprimento}
                  carregando={metasPendentes || carregando(realizadoMes)}
                />
              ),
              atingimento: (
                <AtingimentoDepartamentos
                  titulo={`Atingimento por Departamento · ${ativa.label}`}
                  linhas={linhasDepartamento}
                  esperado={esperadoPct}
                  carregando={deptoCarregando}
                />
              ),
              acompanhamento: <AcompanhamentoTable filtros={filtros} aba={ativa} total={total} hoje={diaDeHoje} />,
              "metas-periodo": (
                <MetasPorPeriodo
                  linhas={resumos}
                  ativa={aba}
                  onSelecionar={setAba}
                  carregando={metasPendentes || carregando(realizadoMes)}
                />
              ),
              "em-risco": (
                <RankingDepartamentos
                  titulo={`Departamentos em Risco · ${ativa.label}`}
                  descricao="Departamentos abaixo do ritmo da meta (realizado ÷ meta esperada até a referência), do pior para o melhor."
                  linhas={emRisco}
                  carregando={deptoCarregando}
                />
              ),
              melhores: (
                <RankingDepartamentos
                  titulo={`Melhor Desempenho · ${ativa.label}`}
                  descricao="Departamentos acima ou no ritmo da meta, do melhor para o pior."
                  linhas={melhores}
                  carregando={deptoCarregando}
                />
              ),
              margem: <SituacaoMargem linhas={linhasDepartamento} carregando={deptoCarregando} />,
            }}
          />
        </>
      )}
    </div>
    </ProvedorHoje>
  );
}
