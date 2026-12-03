import { describe, expect, it } from "vitest";
import { SEM_CADASTRO } from "@/lib/hoje";
import { somarHojeNosNiveisMetas } from "./hoje";
import type { LinhaMetaNivel, NiveisMetasResponse } from "./types";

const cadastro = {
  "10": { departamento: 1, grupo: 11, subgrupo: 111 },
  "20": { departamento: 2, grupo: 22, subgrupo: 222 },
};
const hoje = (codigo: number, venda: number, custo: number) => ({ codigo, descricao: `P${codigo}`, venda, custo, quantidade: 1 });
const nomes = new Map([
  [1, "MERCEARIA"],
  [2, "BEBIDAS"],
]);

const linha = (parcial: Partial<LinhaMetaNivel>): LinhaMetaNivel => ({
  codigo: 1,
  descricao: "MERCEARIA",
  pai: null,
  meta: 3000,
  metaEsperada: 400,
  metaLucro: 900,
  venda: 400,
  custo: 280,
  vendaAnterior: 380,
  vendaRitmo: 400,
  ...parcial,
});
const base = (nivel: NiveisMetasResponse["nivel"] = "departamento"): NiveisMetasResponse => ({ nivel, linhas: [linha({})] });

describe("somarHojeNosNiveisMetas", () => {
  it("hoje entra em venda e custo; a meta, a meta esperada e a venda do ritmo não mudam", () => {
    const original = base();
    const resultado = somarHojeNosNiveisMetas(original, [hoje(10, 60, 40)], cadastro, nomes, null);
    expect(resultado.linhas[0]).toMatchObject({ venda: 460, custo: 320, vendaRitmo: 400, meta: 3000, metaEsperada: 400, vendaAnterior: 380 });
    expect(original.linhas[0].venda).toBe(400);
  });

  it("departamento que só vendeu hoje vira linha sem meta, com o nome do cadastro", () => {
    const resultado = somarHojeNosNiveisMetas(base(), [hoje(20, 90, 60)], cadastro, nomes, null);
    expect(resultado.linhas.find((outra) => outra.codigo === 2)).toMatchObject({
      descricao: "BEBIDAS",
      meta: null,
      metaEsperada: null,
      venda: 90,
      vendaRitmo: 0,
    });
  });

  it("com o filtro Departamento, só entram os produtos desse departamento (o sem cadastro fica de fora)", () => {
    const resultado = somarHojeNosNiveisMetas(base(), [hoje(10, 60, 40), hoje(20, 90, 60), hoje(9999, 5, 3)], cadastro, nomes, 1);
    expect(resultado.linhas).toHaveLength(1);
    expect(resultado.linhas[0].venda).toBe(460);
  });

  it("produto sem histórico entra em 'Sem cadastro'", () => {
    const resultado = somarHojeNosNiveisMetas(base("grupo"), [hoje(9999, 180, 120)], cadastro, nomes, null);
    expect(resultado.linhas.find((outra) => outra.codigo === SEM_CADASTRO)).toMatchObject({ descricao: "Sem cadastro", pai: SEM_CADASTRO, venda: 180 });
  });

  it("grupo: o pai é o departamento do produto", () => {
    const resultado = somarHojeNosNiveisMetas({ nivel: "grupo", linhas: [] }, [hoje(10, 10, 5)], cadastro, new Map(), null);
    expect(resultado.linhas[0]).toMatchObject({ codigo: 11, pai: 1, descricao: "Código 11 (sem cadastro)" });
  });

  it("a ordem é por meta e depois por venda", () => {
    const resultado = somarHojeNosNiveisMetas(base(), [hoje(20, 5000, 1)], cadastro, nomes, null);
    expect(resultado.linhas.map((outra) => outra.codigo)).toEqual([1, 2]);
  });
});
