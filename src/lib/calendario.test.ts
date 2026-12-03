import { describe, expect, it } from "vitest";
import { atalhosDePeriodo, diasSemCarga, motivoDoDia, opcoesDeMes, periodoDaUltimaCarga, type DadosCalendario } from "./calendario";

const dados = (parcial: Partial<DadosCalendario> = {}): DadosCalendario => ({
  dataMinima: "2026-08-26",
  dataMaxima: "2026-11-25",
  diasSemCarga: new Set(["2026-09-15"]),
  hoje: "2026-12-03",
  leitura: "inativa",
  ...parcial,
});

describe("diasSemCarga", () => {
  it("lista os dias entre a primeira e a última carga sem venda", () => {
    expect(diasSemCarga(["2026-09-01", "2026-09-03"], "2026-09-01", "2026-09-04")).toEqual(["2026-09-02", "2026-09-04"]);
  });

  it("sem dias faltando ou sem limites, lista vazia", () => {
    expect(diasSemCarga(["2026-09-01", "2026-09-02"], "2026-09-01", "2026-09-02")).toEqual([]);
    expect(diasSemCarga([], null, "2026-09-02")).toEqual([]);
    expect(diasSemCarga([], "2026-09-03", "2026-09-02")).toEqual([]);
  });
});

describe("motivoDoDia", () => {
  it("dia com dados não tem balão", () => {
    expect(motivoDoDia("2026-10-10", dados())).toBeNull();
    expect(motivoDoDia("2026-11-25", dados())).toBeNull();
  });

  it("antes do primeiro dia carregado", () => {
    expect(motivoDoDia("2026-08-25", dados())).toEqual({
      tipo: "sem-dados",
      texto: "Sem dados: os dados começam em 26/08/2026.",
    });
  });

  it("dia sem carga no meio do histórico", () => {
    expect(motivoDoDia("2026-09-15", dados())).toEqual({ tipo: "sem-dados", texto: "Sem dados: dia sem carga do headquarter." });
  });

  it("depois do último dia carregado e antes de hoje: a carga ainda não chegou", () => {
    expect(motivoDoDia("2026-11-26", dados())?.texto).toBe("Sem dados: a carga deste dia ainda não chegou.");
    expect(motivoDoDia("2026-12-02", dados())?.tipo).toBe("sem-dados");
  });

  it("dia futuro", () => {
    expect(motivoDoDia("2026-12-04", dados())).toEqual({ tipo: "sem-dados", texto: "Dia futuro: sem dados." });
  });

  it("hoje: o texto depende da leitura do VX", () => {
    expect(motivoDoDia("2026-12-03", dados({ leitura: "ok" }))?.texto).toContain("em tempo real");
    expect(motivoDoDia("2026-12-03", dados({ leitura: "falhou" }))?.texto).toContain("sem os dados do VX");
    expect(motivoDoDia("2026-12-03", dados({ leitura: "carregando" }))?.texto).toContain("buscando");
    expect(motivoDoDia("2026-12-03", dados({ leitura: "inativa" }))?.tipo).toBe("hoje");
  });

  it("hoje já carregado pelo headquarter", () => {
    expect(motivoDoDia("2026-12-03", dados({ dataMaxima: "2026-12-03" }))?.texto).toBe("Hoje: dia já carregado pelo headquarter.");
  });

  it("sem limites conhecidos, só hoje e o futuro têm balão", () => {
    const vazio = dados({ dataMinima: null, dataMaxima: null });
    expect(motivoDoDia("2020-01-01", vazio)).toBeNull();
    expect(motivoDoDia("2026-12-03", vazio)?.tipo).toBe("hoje");
    expect(motivoDoDia("2026-12-10", vazio)?.tipo).toBe("sem-dados");
  });
});

describe("atalhosDePeriodo", () => {
  const por = (hoje: string, dataMaxima: string | null = "2026-11-25") =>
    Object.fromEntries(atalhosDePeriodo(hoje, dataMaxima).map((atalho) => [atalho.id, atalho.intervalo]));

  it("parte do dia de hoje", () => {
    const atalhos = por("2026-12-03");
    expect(atalhos.hoje).toEqual({ inicio: "2026-12-03", fim: "2026-12-03" });
    expect(atalhos.ontem).toEqual({ inicio: "2026-12-02", fim: "2026-12-02" });
    expect(atalhos["7-dias"]).toEqual({ inicio: "2026-11-27", fim: "2026-12-03" });
    expect(atalhos["30-dias"]).toEqual({ inicio: "2026-11-04", fim: "2026-12-03" });
  });

  it("'Mês atual' é o mês inteiro (igual ao período padrão) e 'Mês anterior' o mês fechado", () => {
    const atalhos = por("2026-12-03");
    expect(atalhos["mes-atual"]).toEqual({ inicio: "2026-12-01", fim: "2026-12-31" });
    expect(atalhos["mes-anterior"]).toEqual({ inicio: "2026-11-01", fim: "2026-11-30" });
  });

  it("'Mês da última carga' vai do dia 1 do mês da última carga até ela, e some sem carga", () => {
    expect(por("2026-12-03")["ultima-carga"]).toEqual({ inicio: "2026-11-01", fim: "2026-11-25" });
    expect(por("2026-12-03", null)["ultima-carga"]).toBeUndefined();
  });

  it("virada de mês e de ano", () => {
    expect(por("2027-01-01").ontem).toEqual({ inicio: "2026-12-31", fim: "2026-12-31" });
    expect(por("2027-01-15")["mes-anterior"]).toEqual({ inicio: "2026-12-01", fim: "2026-12-31" });
    expect(por("2026-03-10")["mes-anterior"]).toEqual({ inicio: "2026-02-01", fim: "2026-02-28" });
  });
});

describe("periodoDaUltimaCarga", () => {
  it("é o mês da última carga, até ela (período inicial das telas)", () => {
    expect(periodoDaUltimaCarga("2026-09-14")).toEqual({ inicio: "2026-09-01", fim: "2026-09-14" });
    expect(periodoDaUltimaCarga("2026-10-01")).toEqual({ inicio: "2026-10-01", fim: "2026-10-01" });
  });

  it("sem carga, nada", () => {
    expect(periodoDaUltimaCarga(null)).toBeNull();
  });
});

describe("opcoesDeMes", () => {
  it("vai do mês atual ao primeiro mês carregado, do mais novo para o mais antigo", () => {
    const meses = opcoesDeMes(dados(), []).map((opcao) => opcao.mes);
    expect(meses[0]).toBe("2026-12");
    expect(meses.at(-1)).toBe("2026-08");
    expect(meses).toHaveLength(5);
  });

  it("marca o mês atual e os meses sem nenhum dia com venda", () => {
    const opcoes = Object.fromEntries(opcoesDeMes(dados(), []).map((opcao) => [opcao.mes, opcao]));
    expect(opcoes["2026-12"]).toMatchObject({ atual: true, semDados: true });
    expect(opcoes["2026-11"]).toMatchObject({ atual: false, semDados: false });
    expect(opcoes["2026-09"].semDados).toBe(false);
  });

  it("mês em que todos os dias carregados estão sem carga é 'sem dados'", () => {
    const todos = new Set(Array.from({ length: 30 }, (_, indice) => `2026-09-${String(indice + 1).padStart(2, "0")}`));
    expect(opcoesDeMes(dados({ diasSemCarga: todos }), []).find((opcao) => opcao.mes === "2026-09")?.semDados).toBe(true);
  });

  it("inclui meses extras (com meta, o escolhido), mesmo anteriores à primeira carga", () => {
    const opcoes = opcoesDeMes(dados(), ["2025-04"]);
    expect(opcoes.at(-1)).toMatchObject({ mes: "2025-04", semDados: true });
  });

  it("o mês de hoje já carregado não é 'sem dados'", () => {
    const opcao = opcoesDeMes(dados({ dataMaxima: "2026-12-03" }), []).find((item) => item.atual);
    expect(opcao?.semDados).toBe(false);
  });
});
