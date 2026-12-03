import { describe, expect, it } from "vitest";
import { HOJE, LAYOUT_PADRAO } from "./layout";

describe("HOJE (painel-executivo)", () => {
  it("todo card e KPI do layout padrão declara o que faz com os dados de hoje", () => {
    const cards = LAYOUT_PADRAO.itens.filter((item) => !(item.id in LAYOUT_PADRAO.blocos)).map((item) => item.id);
    const kpis = Object.entries(LAYOUT_PADRAO.blocos).flatMap(([bloco, itens]) => itens.map((item) => `${bloco}:${item.id}`));
    expect(cards.length + kpis.length).toBeGreaterThan(0);
    for (const chave of [...cards, ...kpis]) expect(HOJE[chave], `falta "${chave}" em HOJE`).toBeDefined();
  });

  it("não declara card que não existe", () => {
    const cards = LAYOUT_PADRAO.itens.map((item) => item.id);
    const kpis = Object.entries(LAYOUT_PADRAO.blocos).flatMap(([bloco, itens]) => itens.map((item) => `${bloco}:${item.id}`));
    const conhecidos = new Set([...cards, ...kpis]);
    // KPIs fora do padrão (ocultos até haver fonte) podem continuar declarados.
    for (const chave of Object.keys(HOJE)) if (!chave.startsWith("kpis:")) expect(conhecidos.has(chave), chave).toBe(true);
  });
});
