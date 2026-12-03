import { INTERVALO_HOJE_MINUTOS } from "./config";
import { parseIso, toIso } from "./date";
import type { Periodo } from "./filtros";
import { formatData, formatMoeda } from "./format";

// Regras dos dados de hoje (API do VX somada ao banco, D56 e docs/dados-do-dia.md): quando o dia entra,
// qual ícone cada card mostra e o texto do balão. Funções puras, sem React.

/** O que um card faz com os dados de hoje (declarado em `HOJE` no `layout.ts` de cada tela). */
export type DeclaracaoHoje = "inclui" | "parcial" | "nao";

export type EntradaHoje = {
  tipo: DeclaracaoHoje;
  /**
   * `parcial`: o que não inclui. `nao`: por que fica de fora. Aparece no balão do ícone; sem a data
   * (o balão acrescenta "Os valores vão até dd/mm/aaaa").
   */
  nota?: string;
};

/** Situação da leitura dos dados de hoje no VX. */
export type LeituraHoje =
  | { situacao: "inativa" }
  | { situacao: "carregando" }
  | { situacao: "falhou"; tentativaEm: string }
  | { situacao: "ok"; lidoEm: string };

export type EstadoHoje =
  /** Soma hoje (leitura feita). */
  | "inclui"
  /** Soma hoje, mas a leitura ainda não chegou. */
  | "carregando"
  /** Deveria somar hoje, mas a leitura falhou. */
  | "indisponivel"
  /** Card que fica só com o banco (até a última carga). */
  | "nao-inclui";

export type ContextoHoje = {
  /** Dia de hoje: o do sistema do VX, ou o do navegador quando o VX não respondeu. */
  hoje: string;
  /** Período que a tela está mostrando (o mês, em Metas e no Fluxo de Caixa). */
  periodo: Periodo;
  /** Último dia com venda no banco (a carga da noite). */
  dataMaxima: string | null;
  leitura: LeituraHoje;
  /** Vendas de hoje lidas (com a leitura feita): o balão mostra quanto do valor do card é de hoje. */
  resumo?: ResumoHoje;
};

/** Dia local (`AAAA-MM-DD`) de um instante, pelo relógio de quem o informa. */
export function hojeLocal(agora: Date): string {
  return `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}-${String(agora.getDate()).padStart(2, "0")}`;
}

/** `HH:MM` de um instante, pelo relógio local. */
export function horaLocal(agora: Date): string {
  return `${String(agora.getHours()).padStart(2, "0")}:${String(agora.getMinutes()).padStart(2, "0")}`;
}

/**
 * Dia do `dataSistema` do `GET /status` do VX. Em homologação vem como `2026-11-25 14:06:07`; aceita
 * também `DD/MM/AAAA` e `AAAAMMDD`. Texto vazio, inválido ou data que não existe: `null`.
 */
export function lerDataSistema(texto: string | null | undefined): string | null {
  const valor = (texto ?? "").trim();
  const candidatos = [
    /^(\d{4})-(\d{2})-(\d{2})/.exec(valor)?.slice(1),
    /^(\d{2})\/(\d{2})\/(\d{4})/.exec(valor)?.slice(1).reverse(),
    /^(\d{4})(\d{2})(\d{2})$/.exec(valor)?.slice(1),
  ];
  const partes = candidatos.find(Boolean);
  if (!partes) return null;
  const [ano, mes, dia] = partes;
  const iso = `${ano}-${mes}-${dia}`;
  // `parseIso` aceita 31/02 e rola para março: só vale a data que volta igual.
  return toIso(parseIso(iso)) === iso ? iso : null;
}

export const periodoContemHoje = (periodo: Periodo, hoje: string) => periodo.inicio <= hoje && hoje <= periodo.fim;

/**
 * Hoje só precisa da API quando o período o contém e o banco ainda não tem o dia: se a carga da noite
 * já chegou (`dataMaxima >= hoje`), o banco vale e não há nada a somar (sem contar o dia duas vezes).
 */
export function hojePrecisaDaApi({ hoje, periodo, dataMaxima }: Pick<ContextoHoje, "hoje" | "periodo" | "dataMaxima">) {
  return periodoContemHoje(periodo, hoje) && (dataMaxima == null || hoje > dataMaxima);
}

/** Ícone do card (ou `null` quando o período não tem hoje ou o banco já tem o dia). */
export function estadoDoIndicador(declaracao: DeclaracaoHoje, contexto: ContextoHoje): EstadoHoje | null {
  if (!hojePrecisaDaApi(contexto)) return null;
  if (declaracao === "nao") return "nao-inclui";
  switch (contexto.leitura.situacao) {
    case "ok":
      return "inclui";
    case "carregando":
      return "carregando";
    case "falhou":
      return "indisponivel";
    case "inativa":
      // Só com o período sem hoje (já tratado acima) ou tela que não lê hoje: sem leitura, nada a mostrar.
      return null;
  }
}

/** A tela tem algum card que soma hoje? Numa tela em que nenhum soma (Fluxo de Caixa), só o cabeçalho avisa. */
export const telaSomaHoje = (declaracoes: Record<string, EntradaHoje>) =>
  Object.values(declaracoes).some((entrada) => entrada.tipo !== "nao");

export type Balao = { titulo: string; linhas: string[] };

const ateQuando = (dataMaxima: string | null) =>
  dataMaxima ? `Os valores vão até ${formatData(dataMaxima)}.` : "Os valores vão até a última carga do banco.";

/**
 * Texto do balão do ícone: a primeira linha em destaque (`titulo`) e as outras com os detalhes. `nota` é a
 * da entrada do card (o que não inclui, ou por que fica de fora); `escopo` "tela" é o balão do cabeçalho.
 */
export function balaoDeHoje(
  estado: EstadoHoje,
  contexto: ContextoHoje,
  { nota, escopo = "card" }: { nota?: string; escopo?: "card" | "tela" } = {},
): Balao {
  const { hoje, dataMaxima, leitura } = contexto;
  const dia = formatData(hoje);
  const sujeito = escopo === "tela" ? "Esta tela" : "Este card";
  const comNota = (linhas: string[]) => (nota ? [...linhas.slice(0, 1), nota, ...linhas.slice(1)] : linhas);
  switch (estado) {
    case "inclui": {
      const lidoEm = leitura.situacao === "ok" ? leitura.lidoEm : "";
      return {
        titulo: `Inclui os dados de hoje (${dia})`,
        linhas: comNota([
          `Lidos do VX às ${lidoEm} e somados aos dados do banco${dataMaxima ? ` até ${formatData(dataMaxima)}` : ""} (carga da noite).`,
          ...(contexto.resumo
            ? [`Parte de hoje: ${formatMoeda(contexto.resumo.venda)} de venda${contexto.resumo.cupons ? ` e ${contexto.resumo.cupons} cupons` : ""}.`]
            : []),
          "Hoje ainda está em andamento: os valores do dia crescem até o fechamento e a comparação com o período anterior tende a ficar menor.",
          `Atualiza a cada ${INTERVALO_HOJE_MINUTOS} minutos.`,
        ]),
      };
    }
    case "carregando":
      return {
        titulo: "Buscando os dados de hoje…",
        linhas: [`${sujeito} já mostra o banco; os dados de hoje entram assim que o VX responder. ${ateQuando(dataMaxima)}`],
      };
    case "indisponivel": {
      const tentativaEm = leitura.situacao === "falhou" ? leitura.tentativaEm : "";
      return {
        titulo: "Sem os dados de hoje",
        linhas: [
          `Não foi possível ler as vendas de hoje no VX (${tentativaEm}). ${ateQuando(dataMaxima)}`,
          `Nova tentativa em ${INTERVALO_HOJE_MINUTOS} minutos.`,
        ],
      };
    }
    case "nao-inclui":
      return {
        titulo: "Não inclui os dados de hoje",
        linhas: [nota ?? `${sujeito} usa só os dados do banco.`, ateQuando(dataMaxima)],
      };
  }
}

/** Estado e balão do cabeçalho da tela ("Dados até dd/mm · hoje..."), ou `null` quando não há o que avisar. */
export function avisoDaTela(
  declaracoes: Record<string, EntradaHoje>,
  contexto: ContextoHoje,
  notaDaTela?: string,
): { estado: EstadoHoje; balao: Balao; resumo: string } | null {
  const estado = estadoDoIndicador(telaSomaHoje(declaracoes) ? "inclui" : "nao", contexto);
  if (!estado) return null;
  const resumo: Record<EstadoHoje, string> = {
    inclui: contexto.leitura.situacao === "ok" ? `hoje até ${contexto.leitura.lidoEm}` : "hoje",
    carregando: "buscando hoje…",
    indisponivel: "sem os dados de hoje",
    "nao-inclui": "hoje não incluído",
  };
  const nota =
    estado === "inclui"
      ? "O ícone de cada card mostra se ele inclui hoje; os cinza continuam só com o banco."
      : estado === "nao-inclui"
        ? notaDaTela
        : undefined;
  return { estado, balao: balaoDeHoje(estado, contexto, { nota, escopo: "tela" }), resumo: resumo[estado] };
}

/** Um produto vendido hoje, somado nas filiais escolhidas. */
export type ProdutoHoje = { codigo: number; descricao: string; venda: number; custo: number; quantidade: number };

/** Vendas de hoje lidas do VX (já somadas nas filiais escolhidas). */
export type ResumoHoje = {
  /** Dia a que os números se referem (o do sistema do VX). */
  dia: string;
  /** Instante da leitura (ISO). */
  lidoEm: string;
  /** Venda e custo conforme a Origem (rota de rentabilidade por produto). */
  venda: number;
  custo: number;
  /** Venda do PDV, cupons e itens (rota por filial, que não filtra por origem). */
  vendaPdv: number;
  cupons: number;
  itens: number;
};

/** Hoje como um ponto a mais no fim da série do período atual (a comparação nunca tem hoje). */
export function comPontoDeHoje<Ponto extends { data: string }>(
  serie: { atual: Ponto[]; anterior: Ponto[] } | undefined,
  ponto: Ponto | null | undefined,
): { atual: Ponto[]; anterior: Ponto[] } | undefined {
  if (!serie || !ponto) return serie;
  return { ...serie, atual: [...serie.atual.filter((existente) => existente.data !== ponto.data), ponto] };
}

/**
 * Meta acumulada do mês (Painel) com a venda de hoje: o realizado do mês vai do dia 1 até o fim do período,
 * então hoje só entra se estiver nesse mês e no período. A meta e os dias restantes não mudam.
 */
export function metaComHoje<Meta extends { mes: string; realizadoMes: number }>(
  meta: Meta | undefined,
  resumo: ResumoHoje | undefined,
  periodo: Periodo,
): Meta | undefined {
  if (!meta || !resumo) return meta;
  if (resumo.dia.slice(0, 7) !== meta.mes || resumo.dia > periodo.fim) return meta;
  return { ...meta, realizadoMes: meta.realizadoMes + resumo.venda };
}

/** Departamento, grupo e subgrupo de um produto (cadastro do banco, `src/server/niveis-dos-produtos.ts`). */
export type NiveisDoProduto = { departamento: number; grupo: number; subgrupo: number };

/** Código do "nível" dos produtos sem histórico no banco (vendidos pela primeira vez hoje). */
export const SEM_CADASTRO = -1;
export const TEXTO_SEM_CADASTRO = "Sem cadastro";

/**
 * Código e pai de um produto de hoje no departamento, grupo ou subgrupo. O que o banco não conhece vai para
 * "Sem cadastro" (código -1, pai -1) até a carga da noite.
 */
export function nivelDoProduto(
  produto: ProdutoHoje,
  cadastro: Record<string, NiveisDoProduto>,
  nivel: "departamento" | "grupo" | "subgrupo",
): { codigo: number; pai: number | null } {
  const niveis = cadastro[String(produto.codigo)];
  if (!niveis) return { codigo: SEM_CADASTRO, pai: nivel === "departamento" ? null : SEM_CADASTRO };
  return { codigo: niveis[nivel], pai: nivel === "departamento" ? null : nivel === "grupo" ? niveis.departamento : niveis.grupo };
}
