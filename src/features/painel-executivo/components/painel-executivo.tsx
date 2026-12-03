"use client";

import Icon from "@mdi/react";
import { mdiDatabaseClockOutline } from "@mdi/js";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useAcesso } from "@/components/acesso/contexto";
import { useAvisos } from "@/components/avisos";
import { AvisoDeHoje } from "@/components/hoje/indicador-hoje";
import { ProvedorHoje } from "@/components/hoje/contexto";
import { periodoDaUltimaCarga } from "@/lib/calendario";
import { useCalendario, useDadosDeHoje } from "@/components/hoje/use-hoje";
import { BarraEdicao } from "@/components/layout/barra-edicao";
import { BlocoKpis } from "@/components/layout/bloco-kpis";
import { GradePersonalizavel } from "@/components/layout/grade-personalizavel";
import { useLayout } from "@/components/layout/use-layout";
import { Spinner } from "@/components/ui/spinner";
import {
  alertas as gerarAlertas,
  calcularLinha,
  indicadoresDosAlertas,
  combinarComHoje,
  indicadores,
  margemDoIntervalo,
  totais,
  vendaDoIntervalo,
} from "../compute";
import { periodoComparacao } from "@/lib/date";
import { metaComHoje } from "@/lib/hoje";
import { periodoPadrao } from "../config";
import { formatData, formatMoedaCompacta, formatMoeda, formatPercentual } from "@/lib/format";
import { painelQueries } from "../queries";
import type { Filtros } from "../types";
import { AlertasList } from "./alertas-list";
import { DepartamentosTable } from "./departamentos-table";
import { EvolucaoChart } from "@/components/charts/evolucao-chart";
import { evolucaoComparativa } from "@/lib/serie";
import { FiltrosBar } from "@/components/filtros/filtros-bar";
import { kpisDoPainel } from "./kpi-grid";
import { FONTES, HOJE, LAYOUT_PADRAO, LIMITES, ROTULOS } from "../layout";
import { MetaAcumulado } from "./meta-acumulado";

type FiltrosEstado = Omit<Filtros, "filiais" | "periodo"> & {
  // null = mês da última carga (resolvido quando as filiais chegam).
  periodo: Filtros["periodo"] | null;
  filiais: number[] | null;
};

export function PainelExecutivo() {
  const filiaisQuery = useQuery(painelQueries.filiais());
  const [estado, setEstado] = useState<FiltrosEstado>(() => ({
    periodo: null,
    comparacao: { tipo: "periodo-anterior" },
    // null = todas as filiais com movimento (resolvido quando a lista chega).
    filiais: null,
    origem: "todos",
  }));

  const filtros: Filtros = useMemo(
    () => ({
      ...estado,
      periodo: estado.periodo ?? periodoDaUltimaCarga(filiaisQuery.data?.dataMaxima ?? null) ?? periodoPadrao(),
      filiais: estado.filiais ?? filiaisQuery.data?.filiais.map((filial) => filial.codigo) ?? [],
    }),
    [estado, filiaisQuery.data],
  );

  // Leitura de hoje no VX: só quando o período tem hoje e o banco ainda não tem o dia.
  const dadosDeHoje = useDadosDeHoje({
    periodo: filtros.periodo,
    dataMaxima: filiaisQuery.data?.dataMaxima ?? null,
    filiais: filtros.filiais,
    origem: filtros.origem,
  });
  const calendario = useCalendario(filiaisQuery.data, dadosDeHoje.leitura.situacao);

  // Uma consulta por fonte: cada card aparece assim que as suas fontes chegam. Fonte que a plataforma
  // não envia ao banco não é consultada (os cards que a usam ficam desabilitados, D46).
  const { seHouver: se } = useAcesso();
  const vendas = useQuery(se(painelQueries.serie(filtros, "vendas"), ["venda"]));
  const pdv = useQuery(se(painelQueries.serie(filtros, "pdv"), ["pdv"]));
  const cancelamentos = useQuery(se(painelQueries.serie(filtros, "cancelamentos"), ["cancelamentos"]));
  const despesas = useQuery(se(painelQueries.serie(filtros, "despesas"), ["despesas"]));
  const meta = useQuery(se(painelQueries.meta(filtros), ["metas", "venda"]));
  const departamentos = useQuery(se(painelQueries.departamentos(filtros, "departamento"), ["venda", "compra"]));

  // Carregando = primeira carga ou troca de filtro (dados anteriores ficam cobertos).
  const carregando = (consulta: { isPending: boolean; isPlaceholderData: boolean }) => consulta.isPending || consulta.isPlaceholderData;
  const fontesCarregando = {
    vendas: carregando(vendas),
    pdv: carregando(pdv),
    cancelamentos: carregando(cancelamentos),
    despesas: carregando(despesas),
    meta: carregando(meta),
  };

  const periodoAnterior = useMemo(
    () => periodoComparacao(filtros.periodo, filtros.comparacao),
    [filtros.periodo, filtros.comparacao],
  );
  // Só o banco (até a última carga) e com os dados de hoje somados (D56). Cards que misturam hoje com compras,
  // despesas ou cancelamentos (só chegam na carga da noite) usam o primeiro.
  const hojeLido = dadosDeHoje.resumo;
  const { banco: resumoBanco, comHoje: resumo } = useMemo(
    () =>
      combinarComHoje(
        filtros.periodo,
        periodoAnterior,
        { vendas: vendas.data, pdv: pdv.data, cancelamentos: cancelamentos.data, despesas: despesas.data },
        hojeLido,
      ),
    [filtros.periodo, periodoAnterior, vendas.data, pdv.data, cancelamentos.data, despesas.data, hojeLido],
  );
  const metaDoPainel = useMemo(() => metaComHoje(meta.data, hojeLido, filtros.periodo), [meta.data, hojeLido, filtros.periodo]);

  const alertasCarregando =
    fontesCarregando.vendas || fontesCarregando.despesas || fontesCarregando.cancelamentos || carregando(departamentos);

  const listaAlertas = useMemo(() => {
    if (alertasCarregando || !departamentos.data) return [];
    return gerarAlertas(
      indicadoresDosAlertas(resumo.atual.dias, resumoBanco.atual.dias),
      indicadores(resumo.anterior.dias),
      departamentos.data.linhas.map(calcularLinha),
    );
  }, [alertasCarregando, resumo, resumoBanco, departamentos.data]);

  const erro = [filiaisQuery, vendas, pdv, cancelamentos, despesas, meta, departamentos].find((consulta) => consulta.isError);

  // Dias sem carga distorcem a comparação: avisa em vez de esconder.
  const lacunas = useMemo(() => {
    if (fontesCarregando.vendas) return [];
    return (["atual", "anterior"] as const).flatMap((chave) => {
      const { dias, periodo } = resumo[chave];
      const comVenda = totais(dias).cobertura.venda;
      if (comVenda === dias.length) return [];
      const nome = chave === "atual" ? "Período atual" : "Período de comparação";
      return [
        `${nome} (${formatData(periodo.inicio)} a ${formatData(periodo.fim)}) tem venda carregada em ${comVenda} de ${dias.length} dias.`,
      ];
    });
  }, [fontesCarregando.vendas, resumo]);

  // Avisos vão para o botão de triângulo na barra lateral (popup), não para faixas no topo.
  useAvisos("painel-executivo", [
    ...(erro
      ? [
          {
            id: "erro-carregamento",
            nivel: "erro" as const,
            titulo: "Não foi possível carregar parte dos dados",
            detalhes: [erro.error?.message ?? "Erro desconhecido."],
            acao: { label: "Tentar novamente", onClick: () => void erro.refetch() },
          },
        ]
      : []),
    ...(lacunas.length
      ? [
          {
            id: "dados-incompletos",
            nivel: "atencao" as const,
            titulo: "Dados incompletos: as variações podem estar distorcidas",
            detalhes: lacunas,
          },
        ]
      : []),
  ]);

  const grade = useLayout("painel-executivo", LAYOUT_PADRAO, LIMITES);
  const kpis = kpisDoPainel({ resumo, resumoBanco, meta: metaDoPainel, carregando: fontesCarregando });

  return (
    <ProvedorHoje
      periodo={filtros.periodo}
      dataMaxima={filiaisQuery.data?.dataMaxima ?? null}
      leitura={dadosDeHoje.leitura}
      resumo={dadosDeHoje.resumo}
      declaracoes={HOJE}
    >
    <div className="mx-auto flex w-full max-w-[1920px] flex-col gap-2.5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Painel Executivo</h1>
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            {/* Subtítulo curto: título e filtros cabem na mesma linha. */}
            <Icon path={mdiDatabaseClockOutline} size={0.6} aria-hidden />
            {filiaisQuery.data?.dataMaxima ? `Dados até ${formatData(filiaisQuery.data.dataMaxima)}` : "Carregando…"}
            <AvisoDeHoje />
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {filiaisQuery.data && calendario ? (
            <FiltrosBar
              filtros={filtros}
              onChange={(novosFiltros) => setEstado(novosFiltros)}
              filiais={filiaisQuery.data.filiais}
              calendario={calendario}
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
            rotulosBlocos={{
              kpis: { titulo: "Indicadores", itens: Object.fromEntries(kpis.map((kpi) => [kpi.id, kpi.titulo])) },
            }}
          />
        </div>
      </div>

      <GradePersonalizavel
        fontes={FONTES}
        grade={grade}
        rotulos={ROTULOS}
        blocos={["kpis"]}
        cards={{
          kpis: <BlocoKpis fontes={FONTES} grade={grade} bloco="kpis" itens={kpis} maxColunas={5} />,
          "evolucao-venda": (
            <EvolucaoChart
              titulo="Evolução da Venda"
              nomeAtual="Venda atual"
              cor="var(--chart-1)"
              formatValor={formatMoeda}
              formatEixo={formatMoedaCompacta}
              pontos={(granularidade) => evolucaoComparativa(resumo.atual.dias, resumo.anterior.dias, granularidade, vendaDoIntervalo)}
              carregando={fontesCarregando.vendas}
              alturaGrafico="min-h-0 flex-1"
            />
          ),
          "evolucao-margem": (
            <EvolucaoChart
              titulo="Evolução da Margem Bruta"
              nomeAtual="Margem atual"
              cor="var(--chart-5)"
              formatValor={formatPercentual}
              formatEixo={(valor) => `${Math.round(valor)}%`}
              larguraEixo={44}
              eixoDesdeZero
              pontos={(granularidade) => evolucaoComparativa(resumo.atual.dias, resumo.anterior.dias, granularidade, margemDoIntervalo)}
              carregando={fontesCarregando.vendas}
              alturaGrafico="min-h-0 flex-1"
            />
          ),
          meta: <MetaAcumulado meta={metaDoPainel} carregando={fontesCarregando.meta} />,
          departamentos: <DepartamentosTable filtros={filtros} />,
          alertas: <AlertasList alertas={listaAlertas} carregando={alertasCarregando} />,
        }}
      />
    </div>
    </ProvedorHoje>
  );
}
