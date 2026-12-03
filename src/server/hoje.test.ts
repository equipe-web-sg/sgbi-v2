import { beforeEach, describe, expect, it, vi } from "vitest";

const statusDoVx = vi.fn();
const vx = vi.fn();

class VxErroFalso extends Error {
  constructor(readonly status: number) {
    super("falhou");
  }
}

vi.mock("./vx", () => ({ statusDoVx, vx, VxError: VxErroFalso }));

// O resultado fica guardado no módulo: cada teste carrega uma cópia nova.
const carregar = async () => (await import("./hoje")).diaDoVx;

beforeEach(() => {
  vi.resetModules();
  vi.useRealTimers();
  statusDoVx.mockReset();
  vx.mockReset();
  vi.unstubAllEnvs();
});

describe("diaDoVx", () => {
  it("devolve o dia do sistema do VX (não o do relógio)", async () => {
    statusDoVx.mockResolvedValue({ dataSistema: "2026-11-25 14:06:07" });
    expect(await (await carregar())()).toEqual({ dia: "2026-11-25" });
  });

  it("guarda o dia por um minuto, para não chamar o /status a cada tela", async () => {
    vi.useFakeTimers();
    statusDoVx.mockResolvedValue({ dataSistema: "2026-11-25 14:06:07" });
    const diaDoVx = await carregar();
    await diaDoVx();
    await diaDoVx();
    expect(statusDoVx).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(61_000);
    await diaDoVx();
    expect(statusDoVx).toHaveBeenCalledTimes(2);
  });

  it("API fora do ar: sem dia (a tela cai no dia do navegador) e tenta de novo em poucos segundos", async () => {
    vi.useFakeTimers();
    statusDoVx.mockRejectedValue(new VxErroFalso(0));
    const diaDoVx = await carregar();
    expect(await diaDoVx()).toEqual({ dia: null });
    await diaDoVx();
    expect(statusDoVx).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(16_000);
    statusDoVx.mockResolvedValue({ dataSistema: "2026-12-03 08:00:00" });
    expect(await diaDoVx()).toEqual({ dia: "2026-12-03" });
  });

  it("data de sistema ilegível: sem dia", async () => {
    statusDoVx.mockResolvedValue({ dataSistema: "0000-00-00" });
    expect(await (await carregar())()).toEqual({ dia: null });
  });

  it("erro que não é da API do VX segue para a rota (500), sem ser engolido", async () => {
    statusDoVx.mockRejectedValue(new Error("banco caiu"));
    await expect((await carregar())()).rejects.toThrow("banco caiu");
  });
});

describe("somarProdutos e resumirHoje", () => {
  it("soma o mesmo produto de várias filiais e tira os espaços da descrição", async () => {
    const { somarProdutos } = await import("./hoje");
    expect(
      somarProdutos([
        { id: 10, descricao: "ARROZ  ", totalValorVendas: 100, totalQuantidade: 4, totalValorCusto: 70 },
        { id: 10, descricao: "ARROZ", totalValorVendas: 50, totalQuantidade: 2, totalValorCusto: 30 },
        { id: 11, descricao: "FEIJAO", totalValorVendas: 20, totalQuantidade: 1, totalValorCusto: 15 },
      ]),
    ).toEqual([
      { codigo: 10, descricao: "ARROZ", venda: 150, custo: 100, quantidade: 6 },
      { codigo: 11, descricao: "FEIJAO", venda: 20, custo: 15, quantidade: 1 },
    ]);
  });

  it("venda e custo vêm dos produtos (origem); venda PDV, cupons e itens, da rota por filial", async () => {
    const { resumirHoje } = await import("./hoje");
    expect(
      resumirHoje({
        dia: "2026-12-03",
        lidoEm: "2026-12-03T13:00:00.000Z",
        produtos: [{ codigo: 1, descricao: "A", venda: 150, custo: 100, quantidade: 6 }],
        porFilial: [
          { id: 1, totalValorVendas: 90, totalQuantidade: 3, totalQuantidadeItens: 12 },
          { id: 2, totalValorVendas: 60, totalQuantidade: 2 },
        ],
      }),
    ).toEqual({ dia: "2026-12-03", lidoEm: "2026-12-03T13:00:00.000Z", venda: 150, custo: 100, vendaPdv: 150, cupons: 5, itens: 12 });
  });
});

describe("lerHoje (API do VX)", () => {
  const rota = (pagina: number, total: number, id: number) => ({
    dados: [{ id, descricao: `P${id}`, totalValorVendas: 10, totalQuantidade: 1, totalValorCusto: 6 }],
    paginacao: { quantidadePaginas: total, pagina },
  });

  beforeEach(() => {
    statusDoVx.mockResolvedValue({ dataSistema: "2026-12-03 10:00:00" });
  });

  it("lê todas as páginas de cada filial, com a origem do VX, e soma os produtos", async () => {
    vx.mockImplementation(async (caminho: string) => {
      const consulta = new URLSearchParams(caminho.split("?")[1]);
      if (caminho.includes("/filiais?")) {
        // A rota por filial não filtra: devolve também a filial 9, que o servidor descarta.
        return { dados: [{ id: 1, totalValorVendas: 30, totalQuantidade: 2 }, { id: 9, totalValorVendas: 999, totalQuantidade: 99 }] };
      }
      expect(consulta.get("origem")).toBe("PDV");
      expect(consulta.get("filial")).toBe("1");
      return rota(Number(consulta.get("pagina")), 2, Number(consulta.get("pagina")));
    });
    const { lerHoje, resumirHoje } = await import("./hoje");
    const leitura = await lerHoje([1], "pdv");
    expect(leitura.dia).toBe("2026-12-03");
    expect(leitura.produtos.map((produto) => produto.codigo)).toEqual([1, 2]);
    expect(resumirHoje(leitura)).toMatchObject({ venda: 20, custo: 12, vendaPdv: 30, cupons: 2 });
  });

  it("guarda a leitura por 20 s para as telas não repetirem as chamadas ao VX", async () => {
    vi.useFakeTimers();
    vx.mockImplementation(async (caminho: string) => (caminho.includes("/filiais?") ? { dados: [] } : rota(1, 1, 1)));
    const { lerHoje } = await import("./hoje");
    await lerHoje([1], "todos");
    await lerHoje([1], "todos");
    expect(vx).toHaveBeenCalledTimes(2); // uma rota por filial + uma rentabilidade
    vi.advanceTimersByTime(21_000);
    await lerHoje([1], "todos");
    expect(vx).toHaveBeenCalledTimes(4);
  });

  it("falha do VX não fica guardada: a próxima tentativa lê de novo", async () => {
    vx.mockRejectedValueOnce(new VxErroFalso(0));
    vx.mockRejectedValueOnce(new VxErroFalso(0));
    const { lerHoje } = await import("./hoje");
    await expect(lerHoje([1], "todos")).rejects.toBeInstanceOf(VxErroFalso);
    vx.mockImplementation(async (caminho: string) => (caminho.includes("/filiais?") ? { dados: [] } : rota(1, 1, 1)));
    await expect(lerHoje([1], "todos")).resolves.toMatchObject({ dia: "2026-12-03" });
  });

  it("sem o dia do sistema do VX, falha (não inventa o dia)", async () => {
    statusDoVx.mockResolvedValue({});
    const { lerHoje } = await import("./hoje");
    await expect(lerHoje([1], "todos")).rejects.toBeInstanceOf(VxErroFalso);
  });
});

describe("arquivo de teste de desenvolvimento", () => {
  const arquivo = "scripts/fixtures/vx-hoje.json";

  it("com NODE_ENV=development e VX_HOJE_FIXTURE, lê o arquivo no lugar da API, com o dia dele", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VX_HOJE_FIXTURE", arquivo);
    const { diaDoVx, lerHoje, resumirHoje } = await import("./hoje");
    expect((await diaDoVx()).dia).toBe("2026-09-15");
    const leitura = await lerHoje([1, 2], "todos");
    expect(vx).not.toHaveBeenCalled();
    expect(statusDoVx).not.toHaveBeenCalled();
    expect(leitura.produtos.length).toBeGreaterThan(100);
    expect(resumirHoje(leitura).cupons).toBe(240 + 131);
  });

  it("a origem filtra as linhas do arquivo (faturamento só tem o que o arquivo marca)", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VX_HOJE_FIXTURE", arquivo);
    const { lerHoje } = await import("./hoje");
    const faturamento = await lerHoje([1], "faturamento");
    expect(faturamento.produtos).toHaveLength(1);
    expect(faturamento.produtos[0].venda).toBe(900);
  });

  it("fora de desenvolvimento a variável é ignorada: nenhum cliente vê dado inventado", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VX_HOJE_FIXTURE", arquivo);
    statusDoVx.mockResolvedValue({ dataSistema: "2026-12-03 10:00:00" });
    const { diaDoVx } = await import("./hoje");
    expect((await diaDoVx()).dia).toBe("2026-12-03");
  });
});

describe("produtosDeHojeNoPeriodo", () => {
  const periodo = { inicio: "2026-12-01", fim: "2026-12-31" };
  const rota = {
    dados: [{ id: 1, descricao: "P1", totalValorVendas: 10, totalQuantidade: 1, totalValorCusto: 6 }],
    paginacao: { quantidadePaginas: 1 },
  };

  beforeEach(() => {
    statusDoVx.mockResolvedValue({ dataSistema: "2026-12-03 10:00:00" });
    vx.mockImplementation(async (caminho: string) => (caminho.includes("/filiais?") ? { dados: [] } : rota));
  });

  it("sem o dia pedido, ou com o dia fora do período, nem chama o VX", async () => {
    const { produtosDeHojeNoPeriodo } = await import("./hoje");
    expect(await produtosDeHojeNoPeriodo(null, periodo, [1], "todos")).toBeNull();
    expect(await produtosDeHojeNoPeriodo("2026-11-30", periodo, [1], "todos")).toBeNull();
    expect(vx).not.toHaveBeenCalled();
  });

  it("devolve os produtos de hoje quando o VX ainda está no dia pedido", async () => {
    const { produtosDeHojeNoPeriodo } = await import("./hoje");
    expect(await produtosDeHojeNoPeriodo("2026-12-03", periodo, [1], "todos")).toEqual([
      { codigo: 1, descricao: "P1", venda: 10, custo: 6, quantidade: 1 },
    ]);
  });

  it("se o VX já virou o dia, não soma um dia no outro", async () => {
    const { produtosDeHojeNoPeriodo } = await import("./hoje");
    expect(await produtosDeHojeNoPeriodo("2026-12-02", periodo, [1], "todos")).toBeNull();
  });

  it("VX fora do ar: segue só com o banco (null) em vez de falhar a rota", async () => {
    vx.mockRejectedValue(new VxErroFalso(0));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { produtosDeHojeNoPeriodo } = await import("./hoje");
    expect(await produtosDeHojeNoPeriodo("2026-12-03", periodo, [1], "todos")).toBeNull();
  });

  it("erro que não é do VX segue para a rota", async () => {
    vx.mockRejectedValue(new Error("bug"));
    const { produtosDeHojeNoPeriodo } = await import("./hoje");
    await expect(produtosDeHojeNoPeriodo("2026-12-03", periodo, [1], "todos")).rejects.toThrow("bug");
  });
});
