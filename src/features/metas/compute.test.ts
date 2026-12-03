import { describe, expect, it } from "vitest";
import { curvaCumprimento, projecao, resumirMeta, somaRealizado, statusMargem, statusMeta } from "./compute";

const periodoDe = (inicio: string, fim: string) => ({ inicio, fim });

describe("somaRealizado", () => {
  const dias = [
    { data: "2026-11-01", venda: 100, custo: 60 },
    { data: "2026-11-02", venda: 200, custo: 120 },
    { data: "2026-11-10", venda: 999, custo: 1 },
  ];

  it("soma venda e custo só dos dias dentro do período (pontas inclusas)", () => {
    expect(somaRealizado(dias, periodoDe("2026-11-01", "2026-11-02"))).toEqual({ venda: 300, custo: 180 });
  });

  it("null quando não há nenhum dia com carga no período ou o período é null", () => {
    expect(somaRealizado(dias, periodoDe("2026-12-01", "2026-12-05"))).toBeNull();
    expect(somaRealizado(dias, null)).toBeNull();
  });

  it("dia com venda zero conta como carga (não é null)", () => {
    expect(somaRealizado([{ data: "2026-11-01", venda: 0, custo: 0 }], periodoDe("2026-11-01", "2026-11-01"))).toEqual({
      venda: 0,
      custo: 0,
    });
  });
});

describe("statusMeta (acima ≥ 100% do ritmo, no ritmo ≥ 95%)", () => {
  const decorrido = periodoDe("2026-11-01", "2026-11-10");

  it.each([
    [100, "acima"],
    [120, "acima"],
    [99.99, "no-ritmo"],
    [95, "no-ritmo"],
    [94.99, "abaixo"],
    [0, "abaixo"],
  ])("realizado %s sobre meta esperada 100 → %s", (realizado, esperado) => {
    expect(statusMeta(realizado, 100, decorrido)).toBe(esperado);
  });

  it("período que ainda não começou fica aguardando, antes de qualquer outra regra", () => {
    expect(statusMeta(50, 100, null)).toBe("aguardando");
    expect(statusMeta(50, null, null)).toBe("aguardando");
  });

  it("sem meta esperada (null ou 0) é sem-meta", () => {
    expect(statusMeta(50, null, decorrido)).toBe("sem-meta");
    expect(statusMeta(50, 0, decorrido)).toBe("sem-meta");
  });
});

describe("projecao", () => {
  const periodo = periodoDe("2026-11-01", "2026-11-30");
  const decorrido = periodoDe("2026-11-01", "2026-11-10");

  it("com meta, mantém o ritmo sobre a curva da meta", () => {
    // Realizou 90 de 100 esperados; meta do mês 300 → projeta 270.
    expect(projecao(90, 300, 100, periodo, decorrido)).toBeCloseTo(270);
  });

  it("sem meta, usa a média diária × dias do período", () => {
    // 100 em 10 dias → 10/dia × 30 dias.
    expect(projecao(100, null, null, periodo, decorrido)).toBeCloseTo(300);
  });

  it("meta cadastrada mas sem meta esperada também cai na média diária", () => {
    expect(projecao(100, 500, null, periodo, decorrido)).toBeCloseTo(300);
  });

  it("período não iniciado não tem projeção", () => {
    expect(projecao(0, 300, 0, periodo, null)).toBeNull();
  });
});

describe("statusMargem (ok até 0,5 p.p. abaixo da meta, atenção até 2 p.p.)", () => {
  it.each([
    [30, 30, "ok"],
    [35, 30, "ok"],
    [29.5, 30, "ok"],
    [29.49, 30, "atencao"],
    [28, 30, "atencao"],
    [27.99, 30, "critico"],
  ])("margem %s contra meta %s → %s", (margem, meta, esperado) => {
    expect(statusMargem(margem, meta)).toBe(esperado);
  });

  it("sem margem ou sem meta de margem é sem-meta", () => {
    expect(statusMargem(null, 30)).toBe("sem-meta");
    expect(statusMargem(30, null)).toBe("sem-meta");
  });
});

describe("resumirMeta", () => {
  const periodo = periodoDe("2026-11-01", "2026-11-30");
  const decorrido = periodoDe("2026-11-01", "2026-11-10");

  it("calcula atingimento, diferença, projeção, margem e status", () => {
    const resultado = resumirMeta({
      meta: { meta: 1000, metaLucro: 300 },
      metaEsperada: 400,
      venda: 400,
      custo: 300,
      periodo,
      decorrido,
    });
    expect(resultado.atingimento).toBe(40);
    expect(resultado.diferenca).toBe(-600);
    expect(resultado.projecao).toBeCloseTo(1000);
    expect(resultado.projecaoSobreMeta).toBeCloseTo(100);
    expect(resultado.status).toBe("acima");
    expect(resultado.margem).toBe(25);
    expect(resultado.metaMargem).toBe(30);
    expect(resultado.diferencaMargem).toBe(-5);
    expect(resultado.statusMargem).toBe("critico");
  });

  it("sem meta cadastrada: atingimento, diferença e margem da meta ficam null", () => {
    const resultado = resumirMeta({ meta: null, metaEsperada: null, venda: 100, custo: 50, periodo, decorrido });
    expect(resultado.meta).toBeNull();
    expect(resultado.atingimento).toBeNull();
    expect(resultado.diferenca).toBeNull();
    expect(resultado.projecaoSobreMeta).toBeNull();
    expect(resultado.status).toBe("sem-meta");
    expect(resultado.statusMargem).toBe("sem-meta");
    expect(resultado.projecao).toBeCloseTo(300); // média diária
  });

  it("meta com valor zero é tratada como sem meta", () => {
    const resultado = resumirMeta({ meta: { meta: 0, metaLucro: 0 }, metaEsperada: 0, venda: 10, custo: 5, periodo, decorrido });
    expect(resultado.meta).toBeNull();
    expect(resultado.atingimento).toBeNull();
  });

  it("período que não começou: sem projeção e sem margem, status aguardando", () => {
    const resultado = resumirMeta({
      meta: { meta: 1000, metaLucro: 300 },
      metaEsperada: null,
      venda: 0,
      custo: 0,
      periodo,
      decorrido: null,
    });
    expect(resultado.status).toBe("aguardando");
    expect(resultado.projecao).toBeNull();
    expect(resultado.margem).toBeNull();
  });
});

describe("curvaCumprimento", () => {
  const mes = periodoDe("2026-11-01", "2026-11-05");
  const metas = ["01", "02", "03", "04", "05"].map((dia) => ({ data: `2026-11-${dia}`, meta: 100, metaLucro: 30 }));
  const realizados = [
    { data: "2026-11-01", venda: 100, custo: 70 },
    { data: "2026-11-02", venda: 50, custo: 35 },
    { data: "2026-11-04", venda: 9999, custo: 0 }, // depois da referência: não conta
  ];

  it("meta acumulada no mês inteiro; realizado acumulado só até a referência", () => {
    const curva = curvaCumprimento(mes, "2026-11-02", metas, realizados);
    expect(curva.map((pontoCumprimento) => pontoCumprimento.meta)).toEqual([100, 200, 300, 400, 500]);
    expect(curva.map((pontoCumprimento) => pontoCumprimento.realizado)).toEqual([100, 150, null, null, null]);
  });

  it("projeção começa na referência (sem buraco) e segue o ritmo da meta", () => {
    const curva = curvaCumprimento(mes, "2026-11-02", metas, realizados);
    // Ritmo: 150 realizados de 200 esperados = 75%.
    expect(curva.map((pontoCumprimento) => pontoCumprimento.projecao)).toEqual([null, 150, 225, 300, 375]);
  });

  it("sem meta, a meta fica null e a projeção usa a média diária", () => {
    const curva = curvaCumprimento(mes, "2026-11-02", [], realizados);
    expect(curva.every((pontoCumprimento) => pontoCumprimento.meta === null)).toBe(true);
    // Média: 150 em 2 dias = 75/dia.
    expect(curva.map((pontoCumprimento) => pontoCumprimento.projecao)).toEqual([null, 150, 225, 300, 375]);
  });

  it("referência antes do mês: sem realizado e sem projeção", () => {
    const curva = curvaCumprimento(mes, "2026-10-31", metas, realizados);
    expect(curva.every((pontoCumprimento) => pontoCumprimento.realizado === null && pontoCumprimento.projecao === null)).toBe(true);
    expect(curva[4].meta).toBe(500);
  });

  it("referência no último dia: projeção termina igual ao realizado", () => {
    const curva = curvaCumprimento(mes, "2026-11-05", metas, realizados);
    expect(curva[4].projecao).toBe(curva[4].realizado);
  });
});

describe("resumirMeta com hoje (D56): o ritmo conta só os dias fechados", () => {
  const periodo = periodoDe("2026-11-01", "2026-11-30");
  const decorrido = periodoDe("2026-11-01", "2026-11-05");
  const ateOntem = periodoDe("2026-11-01", "2026-11-04");
  const meta = { meta: 3000, metaLucro: 900 };
  // Meta de 100 por dia: até ontem esperados 400.
  const entrada = { meta, metaEsperada: 400, venda: 460, custo: 300, periodo, decorrido };

  it("realizado, atingimento e diferença incluem hoje; situação e projeção usam só os dias fechados", () => {
    // Realizado total 460, dos quais 60 de hoje (parcial): até ontem foram 400.
    const resumo = resumirMeta({ ...entrada, ritmo: { venda: 400, decorrido: ateOntem } });
    expect(resumo.realizado).toBe(460);
    expect(resumo.atingimento).toBeCloseTo((460 / 3000) * 100, 5);
    expect(resumo.diferenca).toBe(460 - 3000);
    expect(resumo.realizadoRitmo).toBe(400);
    expect(resumo.ritmoSemHoje).toBe(true);
    expect(resumo.status).toBe("acima");
    expect(resumo.projecao).toBeCloseTo((400 / 400) * 3000, 5);
  });

  it("sem esta regra, hoje pela metade contra a meta do dia inteiro apareceria 'Abaixo'", () => {
    // Misturando: realizado 460 contra o esperado até hoje (500) daria 92% = abaixo.
    expect(resumirMeta({ ...entrada, metaEsperada: 500 }).status).toBe("abaixo");
    // Com o ritmo nos dias fechados, a mesma loja está no ritmo.
    expect(resumirMeta({ ...entrada, ritmo: { venda: 400, decorrido: ateOntem } }).status).toBe("acima");
  });

  it("só hoje no período (aba Dia): situação e projeção aguardam; o realizado de hoje aparece", () => {
    const resumo = resumirMeta({
      meta: { meta: 100, metaLucro: 30 },
      metaEsperada: 0,
      venda: 60,
      custo: 40,
      periodo: periodoDe("2026-11-05", "2026-11-05"),
      decorrido: periodoDe("2026-11-05", "2026-11-05"),
      ritmo: { venda: 0, decorrido: null },
    });
    expect(resumo.status).toBe("aguardando");
    expect(resumo.projecao).toBeNull();
    expect(resumo.realizado).toBe(60);
    expect(resumo.atingimento).toBeCloseTo(60, 5);
    expect(resumo.ritmoSemHoje).toBe(true);
  });

  it("sem o parâmetro ritmo (sem hoje), tudo continua como antes", () => {
    const resumo = resumirMeta({ ...entrada, venda: 400 });
    expect(resumo.ritmoSemHoje).toBe(false);
    expect(resumo.realizadoRitmo).toBe(400);
    expect(resumo.status).toBe("acima");
  });
});

describe("curvaCumprimento com hoje: realizado até hoje, projeção a partir de ontem", () => {
  const mes = periodoDe("2026-11-01", "2026-11-10");
  const metas = Array.from({ length: 10 }, (_, indice) => ({ data: `2026-11-${String(indice + 1).padStart(2, "0")}`, meta: 100, metaLucro: 30 }));
  const realizados = [
    { data: "2026-11-01", venda: 100, custo: 70 },
    { data: "2026-11-02", venda: 100, custo: 70 },
    { data: "2026-11-03", venda: 60, custo: 40 }, // hoje, pela metade
  ];

  it("a linha do realizado vai até hoje e a projeção parte do acumulado de ontem, no ritmo dos dias fechados", () => {
    const pontos = curvaCumprimento(mes, "2026-11-03", metas, realizados, "2026-11-02");
    expect(pontos[2].realizado).toBe(260);
    expect(pontos[3].realizado).toBeNull();
    // Ritmo até ontem: 200 realizado ÷ 200 esperado = 1; a projeção de 04/11 é 200 + 2 × 100.
    expect(pontos[1].projecao).toBe(200);
    expect(pontos[3].projecao).toBe(400);
    expect(pontos[9].projecao).toBe(1000);
  });

  it("sem referência do ritmo, a referência é a de sempre", () => {
    const sem = curvaCumprimento(mes, "2026-11-03", metas, realizados);
    expect(sem[2].projecao).toBe(260);
  });
});
