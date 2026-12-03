import { describe, expect, it } from "vitest";
import {
  avisoDaTela,
  balaoDeHoje,
  estadoDoIndicador,
  hojeLocal,
  hojePrecisaDaApi,
  horaLocal,
  lerDataSistema,
  periodoContemHoje,
  telaSomaHoje,
  type ContextoHoje,
  type EntradaHoje,
  type LeituraHoje,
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
    expect(estadoDoIndicador("inclui", contexto({ situacao: "inativa" }))).toBe("nao-ativo");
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

  it("não ativo avisa que a leitura do VX ainda não existe", () => {
    expect(balaoDeHoje("nao-ativo", contexto({ situacao: "inativa" })).titulo).toBe("Ainda não inclui os dados de hoje");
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
