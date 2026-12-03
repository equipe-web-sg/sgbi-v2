"use client";

import Icon from "@mdi/react";
import { mdiDatabaseClockOutline } from "@mdi/js";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useAvisos, type Aviso } from "@/components/avisos";
import { ProvedorHoje } from "@/components/hoje/contexto";
import { AvisoDeHoje } from "@/components/hoje/indicador-hoje";
import { LEITURA_INATIVA, useCalendario } from "@/components/hoje/use-hoje";
import { FiliaisSelect } from "@/components/filtros/filiais-select";
import { Field } from "@/components/ui/field";
import { BarraEdicao } from "@/components/layout/barra-edicao";
import { BlocoKpis } from "@/components/layout/bloco-kpis";
import { GradePersonalizavel } from "@/components/layout/grade-personalizavel";
import { useLayout } from "@/components/layout/use-layout";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { opcoesDeMes } from "@/lib/calendario";
import { addDays, firstDayOfMonth, lastDayOfMonth, mesesDoPeriodo, resolverAtalhoComparacao } from "@/lib/date";
import { formatData, formatMesAno } from "@/lib/format";
import { evolucaoDoMes, fluxoPrevisto, porCategoria, porDia, porMes, realizadoNoPeriodo, vencidos } from "../compute";
import { FINANCEIRO_CONFIG } from "../config";
import { financeiroQueries } from "../queries";
import type { FiltrosFinanceiro } from "../types";
import { CategoriasCard } from "./categorias-card";
import { CompromissosCard } from "./compromissos-card";
import { EvolucaoMensalChart, IndicadoresCard } from "./cards-inferiores";
import { EvolucaoCaixaChart } from "./evolucao-caixa-chart";
import { FluxoPrevistoTable } from "./fluxo-previsto-table";
import { kpisDoFinanceiro } from "./kpis-financeiro";
import { FONTES, HOJE, LAYOUT_PADRAO, LIMITES, NOTA_HOJE, ROTULOS } from "../layout";

type FiltrosEstado = { mes: string | null; filiais: number[] | null };

const carregando = (consulta: { isPending: boolean; isPlaceholderData: boolean; fetchStatus: string }) =>
  (consulta.isPending && consulta.fetchStatus !== "idle") || consulta.isPlaceholderData;
const max = (primeiro: string, segundo: string) => (primeiro > segundo ? primeiro : segundo);
const min = (primeiro: string, segundo: string) => (primeiro < segundo ? primeiro : segundo);

/** Mês (YYYY-MM) `n` meses antes. */
function mesesAntes(mes: string, quantidade: number) {
  const [ano, numeroMes] = mes.split("-").map(Number);
  const data = new Date(Date.UTC(ano, numeroMes - 1 - quantidade, 1));
  return data.toISOString().slice(0, 7);
}

const SEM_PERIODO = { inicio: "", fim: "" };

/** Nomes dos KPIs na lista de ocultos. */
const TITULOS_KPIS: Record<string, string> = {
  saldo: "Saldo em Caixa Hoje",
  entradas: "Entradas do Período",
  saidas: "Saídas do Período",
  resultado: "Resultado de Caixa",
  "menor-saldo": "Menor Saldo Projetado",
  cobertura: "Dias de Cobertura",
};

export function Financeiro() {
  const filiaisQuery = useQuery(financeiroQueries.filiais());
  const calendario = useCalendario(filiaisQuery.data, LEITURA_INATIVA.situacao);
  const dataMaxima = filiaisQuery.data?.dataMaxima ?? null;
  const [estado, setEstado] = useState<FiltrosEstado>({ mes: null, filiais: null });

  const filtros: FiltrosFinanceiro = {
    // null = mês do último dia com venda (resolvido quando as filiais chegam).
    mes: estado.mes ?? dataMaxima?.slice(0, 7) ?? "",
    filiais: estado.filiais ?? filiaisQuery.data?.filiais.map((filial) => filial.codigo) ?? [],
  };

  // Referência ("hoje"): último dia com venda, limitado ao mês escolhido (como em Metas).
  const inicioMes = filtros.mes ? `${filtros.mes}-01` : null;
  const referencia = inicioMes && dataMaxima ? min(lastDayOfMonth(inicioMes), dataMaxima) : null;
  const mes = inicioMes ? { inicio: inicioMes, fim: lastDayOfMonth(inicioMes) } : null;
  const decorrido = mes && referencia && referencia >= mes.inicio ? { inicio: mes.inicio, fim: referencia } : null;
  const decorridoAnterior = decorrido ? resolverAtalhoComparacao(decorrido, "mes-anterior") : null;
  const dias = FINANCEIRO_CONFIG.diasPrevistos;

  // Janela diária: do início do mês anterior até o fim do mês ou os próximos 30 dias.
  const janela =
    mes && referencia
      ? { inicio: firstDayOfMonth(addDays(mes.inicio, -1)), fim: max(mes.fim, addDays(referencia, dias)) }
      : null;
  const doze = filtros.mes ? { inicio: `${mesesAntes(filtros.mes, 11)}-01`, fim: mes!.fim } : null;

  const movimentos = useQuery(financeiroQueries.movimentos(filtros, janela, referencia));
  const movimentosAno = useQuery(financeiroQueries.movimentos(filtros, doze, referencia));
  const compromissos = useQuery(financeiroQueries.compromissos(filtros, referencia, dias));
  const prazos = useQuery(
    financeiroQueries.prazos(
      filtros,
      referencia ? { inicio: addDays(referencia, -(FINANCEIRO_CONFIG.diasPrazos - 1)), fim: referencia } : null,
    ),
  );

  const lista = movimentos.data?.movimentos ?? [];
  const pendente = carregando(movimentos);
  const grade = useLayout("financeiro", LAYOUT_PADRAO, LIMITES);

  const erro = [filiaisQuery, movimentos, movimentosAno, compromissos, prazos].find((consulta) => consulta.isError);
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
  avisos.push({
    id: "fontes-financeiro",
    nivel: "atencao",
    titulo: "Fluxo de caixa parcial: faltam fontes de dados",
    detalhes: [
      "Saldos bancários e contas não estão no banco do SGBI: saldo em caixa, dias de cobertura e saldo por conta ficam ocultos até haver a fonte (P42).",
      "Vendas em dinheiro e Pix só existem na API do VX: as entradas trazem cartões (pela liquidação) e contas a receber.",
    ],
  });
  useAvisos("financeiro", avisos);

  // Meses de qualquer época, também o atual e os sem dados (cinza, D57).
  const meses = calendario && filtros.mes ? opcoesDeMes(calendario, [filtros.mes]) : [];

  const cabecalho = (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            Financeiro <span className="text-base font-medium text-muted-foreground">· Fluxo de Caixa</span>
          </h1>
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Icon path={mdiDatabaseClockOutline} size={0.6} aria-hidden />
            {referencia ? `Referência ${formatData(referencia)}` : "Carregando…"}
            <AvisoDeHoje />
          </p>
        </div>
      </div>
      {filiaisQuery.data && calendario && filtros.mes ? (
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Mês de referência">
            <Select
              aria-label="Mês de referência"
              className="w-52"
              value={filtros.mes}
              options={meses.map(({ mes: mesOpcao, semDados, atual }) => ({
                value: mesOpcao,
                label: [formatMesAno(mesOpcao), atual && "mês atual", semDados && "sem dados"].filter(Boolean).join(" · "),
                muted: semDados,
              }))}
              onValueChange={(mesEscolhido) => setEstado((filtrosEstado) => ({ ...filtrosEstado, mes: mesEscolhido }))}
            />
          </Field>
          <Field label="Filial">
            <FiliaisSelect
              filiais={filiaisQuery.data.filiais}
              value={filtros.filiais}
              onChange={(value) => setEstado((filtrosEstado) => ({ ...filtrosEstado, filiais: value }))}
            />
          </Field>
          <BarraEdicao
            grade={grade}
            rotulos={ROTULOS}
            rotulosBlocos={{ kpis: { titulo: "Indicadores", itens: TITULOS_KPIS } }}
          />
        </div>
      ) : (
        <div className="flex h-14 items-center gap-2 text-sm text-muted-foreground">
          <Spinner className="size-5 text-primary" />
          Carregando filtros…
        </div>
      )}
    </div>
  );

  // Mês depois da última carga (D57): sem dados, e não "carregando".
  const semDadosNoMes = !!referencia && !!mes && !decorrido;
  if (!referencia || !mes || !decorrido || !decorridoAnterior) {
    return (
      <ProvedorHoje periodo={mes ?? SEM_PERIODO} dataMaxima={dataMaxima} leitura={LEITURA_INATIVA} declaracoes={HOJE} notaDaTela={NOTA_HOJE}>
        <div className="mx-auto flex w-full max-w-[1920px] flex-col gap-2.5">
          {cabecalho}
          {semDadosNoMes ? (
            <div className="flex h-40 items-center justify-center text-center text-sm text-muted-foreground">
              Sem dados em {formatMesAno(filtros.mes)}: a última carga é de {formatData(referencia)}.
            </div>
          ) : (
            <div className="flex h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Spinner className="size-5 text-primary" />
              Carregando…
            </div>
          )}
        </div>
      </ProvedorHoje>
    );
  }

  const atual = realizadoNoPeriodo(lista, decorrido);
  const anterior = realizadoNoPeriodo(lista, decorridoAnterior);
  const diasDoMes = porDia(lista, decorrido);
  const previsto = fluxoPrevisto(lista, referencia, dias, "dia");
  const menor = previsto.reduce<{ valor: number; data: string } | null>(
    (acumulado, linhaPrevista) => (!acumulado || linhaPrevista.acumulado < acumulado.valor ? { valor: linhaPrevista.acumulado, data: linhaPrevista.inicio } : acumulado),
    null,
  );
  const abertos = vencidos(lista);
  const limite = FINANCEIRO_CONFIG.categoriasNoGrafico;

  return (
    <ProvedorHoje periodo={mes} dataMaxima={dataMaxima} leitura={LEITURA_INATIVA} declaracoes={HOJE} notaDaTela={NOTA_HOJE}>
    <div className="mx-auto flex w-full max-w-[1920px] flex-col gap-2.5">
      {cabecalho}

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
              itens={kpisDoFinanceiro({
                atual: atual,
                anterior: anterior,
                menorSaldo: menor,
                series: {
                  entradas: diasDoMes.map((diaCaixa) => ({ data: diaCaixa.data, valor: diaCaixa.entradas })),
                  saidas: diasDoMes.map((diaCaixa) => ({ data: diaCaixa.data, valor: diaCaixa.saidas })),
                  resultado: diasDoMes.map((diaCaixa) => ({ data: diaCaixa.data, valor: diaCaixa.entradas - diaCaixa.saidas })),
                },
                carregando: pendente,
              })}
              maxColunas={4}
            />
          ),
          "evolucao-caixa": (
            <EvolucaoCaixaChart
              mes={filtros.mes}
              referencia={referencia}
              pontos={evolucaoDoMes(lista, mes, referencia)}
              carregando={pendente}
            />
          ),
          categorias: (
            <CategoriasCard
              entradas={porCategoria(lista, decorrido, "entrada", limite)}
              saidas={porCategoria(lista, decorrido, "saida", limite)}
              carregando={pendente}
            />
          ),
          "fluxo-previsto": (
            <FluxoPrevistoTable movimentos={lista} referencia={referencia} dias={dias} carregando={pendente} />
          ),
          compromissos: (
            <CompromissosCard
              compromissos={compromissos.data?.compromissos ?? []}
              carregando={carregando(compromissos)}
            />
          ),
          // "saldo-contas": <SaldoContasCard />, // oculto até existir saldo bancário (P42)
          "evolucao-mensal": (
            <EvolucaoMensalChart
              pontos={porMes(
                movimentosAno.data?.movimentos ?? [],
                mesesDoPeriodo({ inicio: doze!.inicio, fim: doze!.fim }),
              )}
              carregando={carregando(movimentosAno)}
            />
          ),
          "indicadores-caixa": (
            <IndicadoresCard
              indicadores={{
                prazoCartoes: prazos.data?.recebimentoCartoes ?? null,
                prazoClientes: prazos.data?.recebimentoClientes ?? null,
                prazoPagamento: prazos.data?.pagamento ?? null,
                vencidoReceber: abertos.receber,
                vencidoPagar: abertos.pagar,
                previstoEntradas: previsto.reduce((acumulado, linhaPrevista) => acumulado + linhaPrevista.entradas, 0),
                previstoSaidas: previsto.reduce((acumulado, linhaPrevista) => acumulado + linhaPrevista.saidas, 0),
              }}
              carregando={pendente || carregando(prazos)}
            />
          ),
        }}
      />
    </div>
    </ProvedorHoje>
  );
}
