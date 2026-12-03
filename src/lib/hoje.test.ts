import { describe, expect, it } from "vitest";
import {
  avisoDaTela,
  balaoDeHoje,
  comPontoDeHoje,
  estadoDoIndicador,
  hojeLocal,
  hojePrecisaDaApi,
  horaLocal,
  lerDataSistema,
  metaComHoje,
  periodoContemHoje,
  telaSomaHoje,
  type ContextoHoje,
  type EntradaHoje,
  type LeituraHoje,
  type ResumoHoje,
} from "./hoje";

const contexto = (leitura: LeituraHoje, parcial: Partial<ContextoHoje> = {}): ContextoHoje => ({
  hoje: "2026-12-03",
  periodo: { inicio: "2026-12-01", fim: "2026-12-31" },
  dataMaxima: "2026-12-02",
  leitura,
  ...parcial,
});

const OK: LeituraHoje = { situacao: "ok", lidoEm: "10:42" };

describe("lerDataSistema", () => {
  it("lê o formato do /status do VX (data e hora)", () => {
    expect(lerDataSistema("2026-11-25 14:06:07")).toBe("2026-11-25");
  });

  it("aceita DD/MM/AAAA, AAAAMMDD e ISO só com a data", () => {
    expect(lerDataSistema("06/10/2026")).toBe("2026-10-06");
    expect(lerDataSistema("20261006")).toBe("2026-10-06");
    expect(lerDataSistema("2026-10-06")).toBe("2026-10-06");
  });

  it("vazio, texto solto ou data que não existe voltam null", () => {
    expect(lerDataSistema("")).toBeNull();
    expect(lerDataSistema(undefined)).toBeNull();
    expect(lerDataSistema("ontem")).toBeNull();
    expect(lerDataSistema("2026-02-31")).toBeNull();
    expect(lerDataSistema("31/02/2026")).toBeNull();
    expect(lerDataSistema("0000-00-00")).toBeNull();
  });
});

describe("hojeLocal e horaLocal", () => {
  it("usam o relógio local, com zero à esquerda", () => {
    const instante = new Date(2026, 0, 5, 9, 7, 30);
    expect(hojeLocal(instante)).toBe("2026-01-05");
    expect(horaLocal(instante)).toBe("09:07");
  });
});

describe("hojePrecisaDaApi", () => {
  it("precisa quando o período tem hoje e o banco ainda não tem o dia", () => {
    expect(hojePrecisaDaApi(contexto(OK))).toBe(true);
    expect(hojePrecisaDaApi(contexto(OK, { dataMaxima: null }))).toBe(true);
  });

  it("não precisa quando o período não tem hoje", () => {
    const passado = { inicio: "2026-11-01", fim: "2026-11-30" };
    expect(periodoContemHoje(passado, "2026-12-03")).toBe(false);
    expect(hojePrecisaDaApi(contexto(OK, { periodo: passado }))).toBe(false);
  });

  it("não precisa quando a carga da noite já trouxe o dia (sem contar duas vezes)", () => {
    expect(hojePrecisaDaApi(contexto(OK, { dataMaxima: "2026-12-03" }))).toBe(false);
    expect(hojePrecisaDaApi(contexto(OK, { dataMaxima: "2026-12-04" }))).toBe(false);
  });

  it("o período de um dia só (hoje) conta", () => {
    expect(periodoContemHoje({ inicio: "2026-12-03", fim: "2026-12-03" }, "2026-12-03")).toBe(true);
  });
});

describe("estadoDoIndicador", () => {
  it("card que soma hoje: um estado para cada situação da leitura", () => {
    expect(estadoDoIndicador("inclui", contexto(OK))).toBe("inclui");
    expect(estadoDoIndicador("parcial", contexto(OK))).toBe("inclui");
    expect(estadoDoIndicador("inclui", contexto({ situacao: "carregando" }))).toBe("carregando");
    expect(estadoDoIndicador("inclui", contexto({ situacao: "falhou", tentativaEm: "10:45" }))).toBe("indisponivel");
    expect(estadoDoIndicador("inclui", contexto({ situacao: "inativa" }))).toBeNull();
  });

  it("card que fica só com o banco é sempre 'não inclui', qualquer que seja a leitura", () => {
    expect(estadoDoIndicador("nao", contexto(OK))).toBe("nao-inclui");
    expect(estadoDoIndicador("nao", contexto({ situacao: "falhou", tentativaEm: "10:45" }))).toBe("nao-inclui");
  });

  it("sem ícone quando o período não tem hoje ou o banco já tem o dia", () => {
    expect(estadoDoIndicador("inclui", contexto(OK, { periodo: { inicio: "2026-11-01", fim: "2026-11-30" } }))).toBeNull();
    expect(estadoDoIndicador("nao", contexto(OK, { dataMaxima: "2026-12-03" }))).toBeNull();
  });
});

describe("telaSomaHoje", () => {
  it("é falso só quando todos os cards ficam no banco", () => {
    const nao: EntradaHoje = { tipo: "nao" };
    expect(telaSomaHoje({ primeiro: nao, segundo: nao })).toBe(false);
    expect(telaSomaHoje({ primeiro: nao, segundo: { tipo: "parcial" } })).toBe(true);
    expect(telaSomaHoje({ card: { tipo: "inclui" } })).toBe(true);
  });
});

describe("balaoDeHoje", () => {
  it("inclui: data, hora da leitura, até quando vai o banco e a frequência", () => {
    const balao = balaoDeHoje("inclui", contexto(OK), { nota: "Só o PDV." });
    expect(balao.titulo).toBe("Inclui os dados de hoje (03/12/2026)");
    const texto = balao.linhas.join("\n");
    expect(texto).toContain("às 10:42");
    expect(texto).toContain("até 02/12/2026");
    expect(texto).toContain("a cada 5 minutos");
    expect(balao.linhas[1]).toBe("Só o PDV.");
  });

  it("inclui: com a leitura, mostra a parte de hoje (venda e cupons)", () => {
    const resumo = { dia: "2026-12-03", lidoEm: "", venda: 12345.67, custo: 9000, vendaPdv: 12000, cupons: 240, itens: 1500 };
    const linhas = balaoDeHoje("inclui", contexto(OK, { resumo })).linhas.join("\n");
    expect(linhas).toContain("Parte de hoje: R$");
    expect(linhas).toContain("12.345,67");
    expect(linhas).toContain("240 cupons");
  });

  it("indisponível: hora da tentativa e até quando vão os valores", () => {
    const balao = balaoDeHoje("indisponivel", contexto({ situacao: "falhou", tentativaEm: "10:45" }));
    expect(balao.titulo).toBe("Sem os dados de hoje");
    expect(balao.linhas[0]).toContain("(10:45)");
    expect(balao.linhas[0]).toContain("até 02/12/2026");
  });

  it("não inclui: mostra o motivo do card, ou o padrão sem nota", () => {
    expect(balaoDeHoje("nao-inclui", contexto(OK), { nota: "A compra só chega na carga da noite." }).linhas[0]).toBe(
      "A compra só chega na carga da noite.",
    );
    expect(balaoDeHoje("nao-inclui", contexto(OK)).linhas[0]).toBe("Este card usa só os dados do banco.");
    expect(balaoDeHoje("nao-inclui", contexto(OK), { escopo: "tela" }).linhas[0]).toBe("Esta tela usa só os dados do banco.");
  });

  it("sem dataMaxima, não inventa data", () => {
    const balao = balaoDeHoje("nao-inclui", contexto(OK, { dataMaxima: null }));
    expect(balao.linhas[1]).toBe("Os valores vão até a última carga do banco.");
  });
});

describe("avisoDaTela", () => {
  const soma = { card: { tipo: "inclui" } as EntradaHoje };
  const nada = { card: { tipo: "nao" } as EntradaHoje };

  it("tela que soma hoje: 'hoje até hh:mm' com a leitura feita", () => {
    const aviso = avisoDaTela(soma, contexto(OK));
    expect(aviso?.estado).toBe("inclui");
    expect(aviso?.resumo).toBe("hoje até 10:42");
  });

  it("tela em que nada soma (Fluxo de Caixa): só o cabeçalho avisa, com a nota da tela", () => {
    const aviso = avisoDaTela(nada, contexto(OK), "Contas só chegam na carga da noite.");
    expect(aviso?.estado).toBe("nao-inclui");
    expect(aviso?.resumo).toBe("hoje não incluído");
    expect(aviso?.balao.linhas[0]).toBe("Contas só chegam na carga da noite.");
  });

  it("sem aviso quando o período não tem hoje", () => {
    expect(avisoDaTela(soma, contexto(OK, { periodo: { inicio: "2026-11-01", fim: "2026-11-30" } }))).toBeNull();
  });
});

describe("comPontoDeHoje", () => {
  const serie = { atual: [{ data: "2026-12-01", venda: 10 }], anterior: [{ data: "2026-11-01", venda: 8 }] };

  it("põe hoje no fim do período atual e não toca na comparação", () => {
    const resultado = comPontoDeHoje(serie, { data: "2026-12-03", venda: 5 });
    expect(resultado?.atual).toEqual([
      { data: "2026-12-01", venda: 10 },
      { data: "2026-12-03", venda: 5 },
    ]);
    expect(resultado?.anterior).toBe(serie.anterior);
  });

  it("se o banco já tem o dia, vale o de hoje (sem contar duas vezes)", () => {
    const resultado = comPontoDeHoje({ atual: [{ data: "2026-12-03", venda: 99 }], anterior: [] }, { data: "2026-12-03", venda: 5 });
    expect(resultado?.atual).toEqual([{ data: "2026-12-03", venda: 5 }]);
  });

  it("sem série (ainda carregando) ou sem hoje, devolve como veio", () => {
    expect(comPontoDeHoje(undefined, { data: "2026-12-03", venda: 5 })).toBeUndefined();
    expect(comPontoDeHoje(serie, null)).toBe(serie);
    expect(comPontoDeHoje(serie, undefined)).toBe(serie);
  });
});

describe("metaComHoje", () => {
  const meta = { mes: "2026-12", metaMes: 1000, realizadoMes: 400 };
  const hoje: ResumoHoje = { dia: "2026-12-03", lidoEm: "", venda: 50, custo: 30, vendaPdv: 50, cupons: 2, itens: 5 };
  const periodo = { inicio: "2026-12-01", fim: "2026-12-31" };

  it("soma a venda de hoje ao realizado do mês", () => {
    expect(metaComHoje(meta, hoje, periodo)).toEqual({ ...meta, realizadoMes: 450 });
  });

  it("hoje fora do mês da meta, ou depois do fim do período, não entra", () => {
    expect(metaComHoje({ ...meta, mes: "2027-01" }, hoje, { inicio: "2026-12-01", fim: "2027-01-31" })).toEqual({ ...meta, mes: "2027-01" });
    expect(metaComHoje(meta, hoje, { inicio: "2026-12-01", fim: "2026-12-02" })).toBe(meta);
  });

  it("sem meta ou sem hoje, devolve como veio", () => {
    expect(metaComHoje(undefined, hoje, periodo)).toBeUndefined();
    expect(metaComHoje(meta, undefined, periodo)).toBe(meta);
  });
});
