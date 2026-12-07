import { describe, expect, it } from "vitest";
import { montarArvore, achatar, abrirAte, itensDeDespesa } from "./compute";
import { nomeDoArquivo, rotuloDoPeriodo, tabelaDaDre, tabelaDeDespesas, type ContextoExportacao } from "./exportacao";
import type { LinhaDreMes } from "./types";

const linha = (mes: string, codigo: string, descricao: string, valor: number): LinhaDreMes => ({ mes, codigo, descricao, valor });
const LINHAS = [
  linha("2026-06", "01", "(=) Receita Bruta", 1000),
  linha("2026-07", "01", "(=) Receita Bruta", 1100),
  linha("2026-06", "08", "(=) Total Despesas", 100),
  linha("2026-07", "08", "(=) Total Despesas", 150),
  linha("2026-06", "08002", "(=) Despesas OPERACIONAIS", 100),
  linha("2026-07", "08002", "(=) Despesas OPERACIONAIS", 150),
  linha("2026-06", "0800200200007", "SALARIOS", 100),
  linha("2026-07", "0800200200007", "SALARIOS", 150),
];
const contexto: ContextoExportacao = {
  periodo: "jul/2026",
  comparacao: "jun/2026",
  filiais: "Todas as filiais",
  receitaBruta: { atual: 1100, comparacao: 1000 },
  inicio: "2026-07",
  fim: "2026-07",
};

describe("rótulos", () => {
  it("período de um mês ou de vários", () => {
    expect(rotuloDoPeriodo("2026-07", "2026-07")).toBe("jul/2026");
    expect(rotuloDoPeriodo("2026-01", "2026-07")).toBe("jan/2026 a jul/2026");
  });

  it("nome de arquivo", () => {
    expect(nomeDoArquivo("dre", "2026-07", "2026-07")).toBe("dre-2026-07");
    expect(nomeDoArquivo("dre", "2026-01", "2026-07")).toBe("dre-2026-01-a-2026-07");
  });
});

describe("tabelaDaDre", () => {
  const arvore = montarArvore(LINHAS, ["2026-07"], ["2026-06"]);

  it("exporta só as linhas visíveis, com recuo pelo nível", () => {
    const tabela = tabelaDaDre(achatar(arvore, abrirAte(arvore, 3)), contexto);
    expect(tabela.linhas.map((item) => [item.celulas[0], item.nivel])).toEqual([
      ["Receita Bruta", 0],
      ["Despesas", 0],
      ["OPERACIONAIS", 1],
      ["SALARIOS", 2],
    ]);
  });

  it("leva o (+) e o (-) das linhas de baixo, e não das linhas principais", () => {
    const linhasComMarcador = [
      ...LINHAS,
      linha("2026-07", "01001", "(+) Vendas Pdvs", 900),
      linha("2026-07", "02", "(=) Deducoes da Receita", 5),
      linha("2026-07", "02004", "(-) Devolucao de Vendas", 5),
    ];
    const visiveis = achatar(montarArvore(linhasComMarcador, ["2026-07"], null), abrirAte(montarArvore(linhasComMarcador, ["2026-07"], null), 1));
    const marcadores = tabelaDaDre(visiveis, contexto).linhas.map((item) => [item.celulas[0], item.marcador]);
    expect(marcadores).toContainEqual(["Vendas Pdvs", "+"]);
    expect(marcadores).toContainEqual(["Devolucao de Vendas", "-"]);
    expect(marcadores).toContainEqual(["Receita Bruta", undefined]);
  });

  it("calcula o percentual da receita e a variação", () => {
    const despesas = tabelaDaDre(achatar(arvore, new Set()), contexto).linhas[1].celulas;
    expect(despesas[1]).toBe(150);
    expect(despesas[2]).toBeCloseTo(13.636, 2);
    expect(despesas[3]).toBe(100);
    expect(despesas[4]).toBe(10);
    expect(despesas[5]).toBe(50);
    expect(despesas[6]).toBe(50);
  });
});

describe("tabelaDeDespesas", () => {
  it("junta grupo e subgrupo", () => {
    const itens = itensDeDespesa(montarArvore(LINHAS, ["2026-07"], ["2026-06"]));
    const tabela = tabelaDeDespesas(itens, contexto);
    expect(tabela.linhas[0].celulas[0]).toBe("SALARIOS");
    expect(tabela.linhas[0].celulas[1]).toBe("OPERACIONAIS");
  });
});
