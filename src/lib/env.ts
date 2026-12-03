import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variável de ambiente ausente: ${name}`);
  return value;
}

/**
 * Tudo é lido só quando usado (getters), nunca ao importar: o `next build` da
 * imagem Docker não tem `.env` nem banco e importa estes módulos ao coletar as
 * rotas. Quem precisa de uma variável falha na hora de usá-la.
 */
export const env = {
  get apiView() {
    return required("API_VIEW");
  },
  /**
   * Segredo que assina o cookie de sessão (D45). Lido só quando usado, para o
   * build sem `.env` continuar funcionando.
   */
  get jwtSecret() {
    const valor = required("JWT_SECRET");
    if (valor.length < 32) throw new Error("JWT_SECRET deve ter pelo menos 32 caracteres.");
    return valor;
  },
  /**
   * Opcional: força a plataforma (`vx`, `cloud` ou `fivewin`) no lugar da que o
   * login do VX informa, para testar em homologação o que cada uma mostra (D46).
   */
  get plataforma(): string | undefined {
    return process.env.PLATAFORMA?.trim() || undefined;
  },
  /**
   * Só em desenvolvimento: caminho de um JSON com as respostas das rotas "online" do VX, no lugar da API
   * (`scripts/fixtures/vx-hoje.json`, `docs/dados-do-dia.md`). Ignorado fora de `development`.
   */
  get vxHojeFixture(): string | undefined {
    return process.env.VX_HOJE_FIXTURE?.trim() || undefined;
  },
  /** Identifica a instalação quando há mais de um SGBI no mesmo endereço (cookie próprio). */
  get clientSlug() {
    return (process.env.CLIENT_SLUG ?? "").trim().replace(/^\/+|\/+$/g, "");
  },
  get db() {
    return {
      host: required("DB_HOST"),
      port: Number(process.env.DB_PORT ?? 3306),
      user: required("DB_USER"),
      password: required("DB_PASSWORD"),
      database: required("DB_DATABASE"),
    };
  },
};
