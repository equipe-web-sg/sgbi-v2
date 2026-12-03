import { describe, expect, it } from "vitest";
import type { ProdutoVenda } from "./abc";
import { montarProdutos } from "./abc";
import { SEM_CADASTRO } from "@/lib/hoje";
import { somarHojeNosNiveis, somarHojeNosProdutos } from "./hoje";
import type { NiveisResponse } from "./types";

const cadastro = {
  "10": { departamento: 1, grupo: 11, subgrupo: 111 },
  "20": { departamento: 2, grupo: 22, subgrupo: 222 },
};
const hoje = (codigo: number, venda: number, custo: number) => ({ codigo, descricao: `P${codigo}`, venda, custo, quantidade: 1 });
const nomes = new Map([
  [1, "MERCEARIA"],
  [2, "BEBIDAS"],
  [11, "GRÃOS"],
]);

const base = (nivel: NiveisResponse["nivel"]): NiveisResponse => ({
  nivel,
  linhas: [{ codigo: 1, descricao: "MERCEARIA", pai: nivel === "departamento" ? null : 0, venda: 1000, custo: 700, vendaAnterior: 900, custoAnterior: 600 }],
});

describe("somarHojeNosNiveis", () => {
  it("soma a venda e o custo de hoje na linha do departamento, sem mexer na comparação nem na base", () => {
    const original = base("departamento");
    const resultado = somarHojeNosNiveis(original, [hoje(10, 50, 30), hoje(10, 25, 15)], cadastro, nomes);
    expect(resultado.linhas).toEqual([
      { codigo: 1, descricao: "MERCEARIA", pai: null, venda: 1075, custo: 745, vendaAnterior: 900, custoAnterior: 600 },
    ]);
    expect(original.linhas[0].venda).toBe(1000);
  });

  it("departamento sem linha no período vira linha nova, com o nome do cadastro, e a lista fica ordenada pela venda", () => {
    const resultado = somarHojeNosNiveis(base("departamento"), [hoje(20, 2000, 1500)], cadastro, nomes);
    expect(resultado.linhas.map((linha) => linha.descricao)).toEqual(["BEBIDAS", "MERCEARIA"]);
    expect(resultado.linhas[0]).toMatchObject({ codigo: 2, pai: null, venda: 2000, vendaAnterior: 0 });
  });

  it("grupo e subgrupo: o pai é o nível de cima do produto", () => {
    expect(somarHojeNosNiveis(base("grupo"), [hoje(10, 5, 3)], cadastro, nomes).linhas.find((linha) => linha.codigo === 11)).toMatchObject({
      pai: 1,
      descricao: "GRÃOS",
    });
    expect(somarHojeNosNiveis(base("subgrupo"), [hoje(10, 5, 3)], cadastro, nomes).linhas.find((linha) => linha.codigo === 111)).toMatchObject({
      pai: 11,
      descricao: "Código 111",
    });
  });

  it("produto sem histórico no banco entra em 'Sem cadastro', em todos os níveis", () => {
    for (const nivel of ["departamento", "grupo", "subgrupo"] as const) {
      const linha = somarHojeNosNiveis(base(nivel), [hoje(9999, 180, 120)], cadastro, nomes).linhas.find((outra) => outra.codigo === SEM_CADASTRO);
      expect(linha).toMatchObject({ descricao: "Sem cadastro", venda: 180, custo: 120 });
    }
    expect(somarHojeNosNiveis(base("grupo"), [hoje(9999, 1, 1)], cadastro, nomes).linhas.find((linha) => linha.codigo === SEM_CADASTRO)?.pai).toBe(SEM_CADASTRO);
  });

  it("sem vendas de hoje, a base volta igual", () => {
    expect(somarHojeNosNiveis(base("departamento"), [], cadastro, nomes)).toEqual(base("departamento"));
  });
});

describe("somarHojeNosProdutos", () => {
  const produtos: ProdutoVenda[] = [
    { codigo: 10, descricao: "ARROZ", departamento: "MERCEARIA", venda: 1000, custo: 800 },
    { codigo: 20, descricao: "CERVEJA", departamento: "BEBIDAS", venda: 900, custo: 700 },
  ];

  it("soma hoje ao produto que já vendeu no período", () => {
    const resultado = somarHojeNosProdutos(produtos, [hoje(10, 200, 150)], cadastro, nomes);
    expect(resultado.find((produto) => produto.codigo === 10)).toMatchObject({ venda: 1200, custo: 950 });
    expect(produtos[0].venda).toBe(1000);
  });

  it("produto novo entra com o departamento do cadastro, ou 'Sem cadastro'", () => {
    const resultado = somarHojeNosProdutos(produtos, [hoje(30, 10, 5), hoje(9999, 20, 10)], { ...cadastro, "30": { departamento: 2, grupo: 22, subgrupo: 222 } }, nomes);
    expect(resultado.find((produto) => produto.codigo === 30)?.departamento).toBe("BEBIDAS");
    expect(resultado.find((produto) => produto.codigo === 9999)?.departamento).toBe("Sem cadastro");
  });

  it("a venda de hoje pode mudar a classe do produto na Curva ABC", () => {
    const quatro: ProdutoVenda[] = [
      { codigo: 10, descricao: "A", departamento: "MERCEARIA", venda: 1000, custo: 800 },
      { codigo: 20, descricao: "B", departamento: "BEBIDAS", venda: 500, custo: 400 },
      { codigo: 30, descricao: "C", departamento: "BEBIDAS", venda: 300, custo: 240 },
      { codigo: 40, descricao: "D", departamento: "BEBIDAS", venda: 200, custo: 160 },
    ];
    const naLista = (resposta: ReturnType<typeof montarProdutos>) =>
      resposta.listas["maior-margem"].find((produto) => produto.codigo === 40);
    // Antes: o produto 40 é o último da curva (classe C, fora da lista das classes A e B).
    expect(naLista(montarProdutos(quatro, new Map()))).toBeUndefined();
    // Com a venda de hoje ele passa a ser o maior: classe A.
    const depois = montarProdutos(somarHojeNosProdutos(quatro, [hoje(40, 3000, 2400)], cadastro, nomes), new Map());
    expect(naLista(depois)?.classe).toBe("A");
  });
});
