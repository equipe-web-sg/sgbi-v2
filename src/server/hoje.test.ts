import { beforeEach, describe, expect, it, vi } from "vitest";

const statusDoVx = vi.fn();

class VxErroFalso extends Error {
  constructor(readonly status: number) {
    super("falhou");
  }
}

vi.mock("./vx", () => ({ statusDoVx, VxError: VxErroFalso }));

// O resultado fica guardado no módulo: cada teste carrega uma cópia nova.
const carregar = async () => (await import("./hoje")).diaDoVx;

beforeEach(() => {
  vi.resetModules();
  vi.useRealTimers();
  statusDoVx.mockReset();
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
