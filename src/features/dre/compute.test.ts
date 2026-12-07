import { describe, expect, it } from "vitest";
import {
  abrirAte,
  achatar,
  cascata,
  deslocarMes,
  interpretarDescricao,
  itensDeDespesa,
  margens,
  mesesEntre,
  montarArvore,
  periodoDeComparacao,
  resumir,
  ultimoMesComReceita,
} from "./compute";
import type { LinhaDreMes } from "./types";

const linha = (mes: string, codigo: string, descricao: string, valor: number): LinhaDreMes => ({ mes, codigo, descricao, valor });

/** Dois meses de uma DRE pequena, no formato da `view_dre`. */
const LINHAS: LinhaDreMes[] = [
  ...["2026-06", "2026-07"].flatMap((mes, indice) => {
    const fator = indice + 1;
    return [
      linha(mes, "01", "(=) Receita Bruta", 1000 * fator),
      linha(mes, "01001", "(+) Vendas Pdvs", 900 * fator),
      linha(mes, "01002", "(+) Vendas Faturamento", 100 * fator),
      linha(mes, "02", "(=) Deducoes da Receita", 50 * fator),
      linha(mes, "02004", "(-) Devolucao de Vendas", 50 * fator),
      linha(mes, "02004", "(+) Valor Total Desconto Condicional", 0),
      linha(mes, "03", "(=) Receita Liquida", 950 * fator),
      linha(mes, "04", "(=) CMV", 600 * fator),
      linha(mes, "05", "(=) Lucro Bruto", 350 * fator),
      linha(mes, "06", "(=) Outros Recebimentos", 10 * fator),
      linha(mes, "07", "(=) Outras deducoes", 5 * fator),
      linha(mes, "08", "(=) Total Despesas", 200 * fator),
      linha(mes, "08002", "    (=) Despesas OPERACIONAIS", 200 * fator),
      linha(mes, "08002002", "        (=) Despesas PESSOAL E ENCARGOS", 120 * fator),
      linha(mes, "0800200200007", "            SALARIOS", 100 * fator),
      linha(mes, "0800200200159", "            FGTS", 20 * fator),
      linha(mes, "08002003", "        (=) Despesas DESPESAS ADMINISTRATIVAS", 80 * fator),
      linha(mes, "0800200300024", "            ALUGUEIS", 80 * fator),
      linha(mes, "09", "(=) Lucro Liquido", 155 * fator),
    ];
  }),
];

describe("interpretarDescricao", () => {
  it("separa o marcador do texto e tira os espaços", () => {
    expect(interpretarDescricao("    (-) Devolucao de Vendas")).toEqual({ marcador: "-", texto: "Devolucao de Vendas" });
    expect(interpretarDescricao("(=) Receita  Bruta")).toEqual({ marcador: "=", texto: "Receita Bruta" });
  });

  it("item sem marcador fica sem marcador", () => {
    expect(interpretarDescricao("            SALARIOS")).toEqual({ marcador: null, texto: "SALARIOS" });
  });
});

describe("meses e comparação", () => {
  it("desloca meses atravessando o ano", () => {
    expect(deslocarMes("2026-01", -1)).toBe("2025-12");
    expect(deslocarMes("2026-11", 3)).toBe("2027-02");
  });

  it("lista os meses do período, inclusive", () => {
    expect(mesesEntre("2026-11", "2027-01")).toEqual(["2026-11", "2026-12", "2027-01"]);
  });

  it("período anterior tem o mesmo número de meses, logo antes", () => {
    expect(periodoDeComparacao("2026-04", "2026-06", "periodo-anterior")).toEqual({ inicio: "2026-01", fim: "2026-03" });
    expect(periodoDeComparacao("2026-07", "2026-07", "periodo-anterior")).toEqual({ inicio: "2026-06", fim: "2026-06" });
  });

  it("ano anterior volta 12 meses", () => {
    expect(periodoDeComparacao("2026-04", "2026-06", "ano-anterior")).toEqual({ inicio: "2025-04", fim: "2025-06" });
  });
});

describe("montarArvore", () => {
  const arvore = montarArvore(LINHAS, ["2026-07"], ["2026-06"]);

  it("agrupa as linhas principais, os grupos e os itens", () => {
    expect(arvore.map((no) => no.codigo)).toEqual(["01", "02", "03", "04", "05", "06", "07", "08", "09"]);
    const despesas = arvore.find((no) => no.codigo === "08")!;
    expect(despesas.filhos.map((no) => no.descricao)).toEqual(["OPERACIONAIS"]);
    const pessoal = despesas.filhos[0].filhos[0];
    expect(pessoal.descricao).toBe("PESSOAL E ENCARGOS");
    expect(pessoal.filhos.map((no) => no.descricao)).toEqual(["SALARIOS", "FGTS"]);
  });

  it("usa o nome acentuado das linhas principais", () => {
    expect(arvore.find((no) => no.codigo === "02")!.descricao).toBe("Deduções da Receita");
    expect(arvore.find((no) => no.codigo === "03")!.descricao).toBe("Receita Líquida");
  });

  it("traz o valor do período e o da comparação", () => {
    const receita = arvore[0];
    expect(receita.valor).toBe(2000);
    expect(receita.comparacao).toBe(1000);
  });

  it("soma os meses do período", () => {
    const todos = montarArvore(LINHAS, ["2026-06", "2026-07"], null);
    expect(todos[0].valor).toBe(3000);
    expect(todos[0].comparacao).toBeNull();
  });

  it("mantém separadas as duas linhas com o mesmo id_geral (02004)", () => {
    const deducoes = arvore.find((no) => no.codigo === "02")!;
    expect(deducoes.filhos.map((no) => no.descricao)).toEqual(["Devolucao de Vendas", "Valor Total Desconto Condicional"]);
  });

  it("linha que só existe na comparação aparece com valor zero no período", () => {
    const linhas = [...LINHAS, linha("2026-06", "0800200300099", "ENERGIA", 40)];
    const comAdicional = montarArvore(linhas, ["2026-07"], ["2026-06"]);
    const administrativas = comAdicional.find((no) => no.codigo === "08")!.filhos[0].filhos[1];
    const energia = administrativas.filhos.find((no) => no.descricao === "ENERGIA")!;
    expect(energia.valor).toBe(0);
    expect(energia.comparacao).toBe(40);
  });

  it("marca como soma, receita ou custo", () => {
    expect(arvore[0].marcador).toBe("=");
    expect(arvore.find((no) => no.codigo === "01")!.filhos[0].marcador).toBe("+");
    expect(arvore.find((no) => no.codigo === "02")!.filhos[0].marcador).toBe("-");
  });

  it("ignora código de tamanho desconhecido", () => {
    const comLixo = montarArvore([...LINHAS, linha("2026-07", "0899", "Estranho", 5)], ["2026-07"], null);
    expect(JSON.stringify(comLixo)).not.toContain("Estranho");
  });
});

describe("achatar e abrirAte", () => {
  const arvore = montarArvore(LINHAS, ["2026-07"], null);

  it("fechada mostra só as linhas principais", () => {
    expect(achatar(arvore, new Set()).map((no) => no.codigo)).toHaveLength(9);
  });

  it("aberta até os grupos mostra os grupos e esconde os itens", () => {
    const visiveis = achatar(arvore, abrirAte(arvore, 1));
    expect(visiveis.some((no) => no.codigo === "01001")).toBe(true);
    expect(visiveis.some((no) => no.codigo === "0800200200007")).toBe(false);
  });

  it("aberta até os itens mostra tudo", () => {
    expect(achatar(arvore, abrirAte(arvore, 3)).some((no) => no.codigo === "0800200200007")).toBe(true);
  });
});

describe("resumir", () => {
  it("lê as linhas principais dos meses pedidos", () => {
    const resumo = resumir(LINHAS, ["2026-07"])!;
    expect(resumo.receitaBruta).toBe(2000);
    expect(resumo.lucroLiquido).toBe(310);
  });

  it("fecha como a DRE: lucro líquido = bruto + outros recebimentos - outras deduções - despesas", () => {
    const resumo = resumir(LINHAS, ["2026-06", "2026-07"])!;
    expect(resumo.lucroBruto + resumo.outrosRecebimentos - resumo.outrasDeducoes - resumo.despesas).toBe(resumo.lucroLiquido);
  });

  it("mês sem DRE devolve null", () => {
    expect(resumir(LINHAS, ["2025-01"])).toBeNull();
  });
});

describe("margens", () => {
  it("são percentuais da Receita Bruta", () => {
    const resumo = resumir(LINHAS, ["2026-06"])!;
    expect(margens(resumo)).toEqual({ bruta: 35, despesas: 20, liquida: 15.5 });
  });

  it("sem receita, sem margem", () => {
    const vazio = { ...resumir(LINHAS, ["2026-06"])!, receitaBruta: 0 };
    expect(margens(vazio).bruta).toBeNull();
  });
});

describe("itensDeDespesa", () => {
  it("lista os itens com o grupo e o subgrupo", () => {
    const itens = itensDeDespesa(montarArvore(LINHAS, ["2026-07"], ["2026-06"]));
    expect(itens.map((item) => item.descricao)).toEqual(["SALARIOS", "FGTS", "ALUGUEIS"]);
    expect(itens[0]).toMatchObject({ grupo: "OPERACIONAIS", subgrupo: "PESSOAL E ENCARGOS", valor: 200, comparacao: 100 });
  });
});

describe("cascata", () => {
  it("vai da receita bruta ao lucro líquido sem furo", () => {
    const passos = cascata(resumir(LINHAS, ["2026-06"])!);
    expect(passos.map((passo) => passo.id)).toEqual([
      "receita-bruta", "deducoes", "cmv", "lucro-bruto", "outros-recebimentos", "outras-deducoes", "despesas", "lucro-liquido",
    ]);
    for (let indice = 1; indice < passos.length; indice++) {
      const anterior = passos[indice - 1];
      const passo = passos[indice];
      if (passo.tipo !== "total") expect(passo.inicio).toBe(anterior.fim);
    }
    expect(passos.at(-1)!.fim).toBe(155);
  });

  it("atravessa o zero quando há prejuízo", () => {
    const resumo = { ...resumir(LINHAS, ["2026-06"])!, despesas: 400, lucroLiquido: -45 };
    const despesas = cascata(resumo).find((passo) => passo.id === "despesas")!;
    expect(despesas.inicio).toBeGreaterThan(0);
    expect(despesas.fim).toBeLessThan(0);
  });
});

describe("ultimoMesComReceita", () => {
  it("ignora meses sem receita", () => {
    expect(
      ultimoMesComReceita([
        { mes: "2026-07", receitaBruta: 10 },
        { mes: "2026-08", receitaBruta: 20 },
        { mes: "2026-09", receitaBruta: 0 },
      ]),
    ).toBe("2026-08");
  });

  it("sem receita nenhuma, null", () => {
    expect(ultimoMesComReceita([{ mes: "2026-09", receitaBruta: 0 }])).toBeNull();
  });
});
