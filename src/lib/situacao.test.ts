import { describe, expect, it } from "vitest";
import { classificar, criterios, erroDosLimites, lerParametros, numeroDigitado, PARAMETROS_PADRAO } from "./situacao";

describe("classificar", () => {
  it.each([
    [100, "bom"],
    [99.99, "atencao"],
    [95, "atencao"],
    [94.99, "critico"],
  ])("corte mínimo: %s → %s", (valor, esperado) => {
    expect(classificar(valor, { bom: 100, atencao: 95 }, "minimo")).toBe(esperado);
  });

  it.each([
    [-3, "bom"],
    [2, "bom"],
    [2.01, "atencao"],
    [6, "atencao"],
    [6.01, "critico"],
  ])("corte máximo: %s → %s", (valor, esperado) => {
    expect(classificar(valor, { bom: 2, atencao: 6 }, "maximo")).toBe(esperado);
  });
});

describe("erroDosLimites", () => {
  it("aceita os padrões", () => {
    expect(erroDosLimites("compraSobreVenda", PARAMETROS_PADRAO.compraSobreVenda)).toBeNull();
    expect(erroDosLimites("atingimentoMeta", PARAMETROS_PADRAO.atingimentoMeta)).toBeNull();
    expect(erroDosLimites("margem", PARAMETROS_PADRAO.margem)).toBeNull();
  });

  it("exige os cortes na ordem, sem empate (os três níveis precisam existir)", () => {
    expect(erroDosLimites("margem", { bom: 2, atencao: 2 })).not.toBeNull();
    expect(erroDosLimites("compraSobreVenda", { bom: 6, atencao: 2 })).not.toBeNull();
    expect(erroDosLimites("atingimentoMeta", { bom: 95, atencao: 100 })).not.toBeNull();
  });

  it("recusa vazio, negativo e fora da faixa", () => {
    expect(erroDosLimites("margem", { bom: null, atencao: 2 })).not.toBeNull();
    expect(erroDosLimites("margem", { bom: -1, atencao: 2 })).not.toBeNull();
    expect(erroDosLimites("margem", { bom: 1, atencao: 1001 })).not.toBeNull();
    expect(erroDosLimites("margem", { bom: Number.NaN, atencao: 2 })).not.toBeNull();
  });
});

describe("lerParametros", () => {
  it("devolve só os campos conhecidos, com 2 casas", () => {
    expect(
      lerParametros({ ...PARAMETROS_PADRAO, margem: { bom: 0.456, atencao: 3, extra: 1 }, outro: true }),
    ).toEqual({ parametros: { ...PARAMETROS_PADRAO, margem: { bom: 0.46, atencao: 3 } } });
  });

  it("valida a ordem depois de arredondar", () => {
    expect(lerParametros({ ...PARAMETROS_PADRAO, margem: { bom: 2.001, atencao: 2.004 } })).toHaveProperty("erro");
  });

  it.each([null, "texto", {}, { compraSobreVenda: { bom: 2, atencao: 6 } }, { ...PARAMETROS_PADRAO, margem: { bom: "1", atencao: 2 } }])(
    "recusa %j",
    (entrada) => {
      expect(lerParametros(entrada)).toHaveProperty("erro");
    },
  );
});

describe("numeroDigitado", () => {
  it.each([
    ["1.000", 1000],
    ["2.500", 2500],
    ["0.500", 0.5],
    ["1234.5,6", null],
  ])("ponto de milhar: %s → %s", (texto, esperado) => {
    expect(numeroDigitado(texto)).toBe(esperado);
  });

  it.each([
    ["2", 2],
    ["0,5", 0.5],
    ["0.5", 0.5],
    [" 97,25 ", 97.25],
    ["1.000,5", 1000.5],
    ["", null],
    ["abc", null],
    ["-1", null],
    ["2,", null],
  ])("%j → %s", (texto, esperado) => {
    expect(numeroDigitado(texto)).toBe(esperado);
  });
});

describe("criterios", () => {
  it("escreve os cortes em vigor em cada frase", () => {
    expect(criterios("atingimentoMeta", { bom: 98, atencao: 90 })).toEqual({
      bom: "o realizado é 98,00% ou mais da meta esperada até a data.",
      atencao: "o realizado vai de 90,00% até menos de 98,00% da meta esperada até a data.",
      critico: "o realizado está abaixo de 90,00% da meta esperada até a data.",
    });
  });
});
