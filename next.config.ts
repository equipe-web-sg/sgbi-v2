import { readFileSync } from "node:fs";
import type { NextConfig } from "next";

// Versão do BI (package.json), mostrada no menu do usuário. É a mesma para todos os clientes,
// então pode ir no build (o que muda por cliente continua só em variáveis de ambiente ao rodar).
const { version } = JSON.parse(readFileSync("./package.json", "utf8")) as { version: string };

const nextConfig: NextConfig = {
  // Gera `.next/standalone` (servidor mínimo com só os arquivos usados) para a imagem
  // Docker e para o instalador Windows. Nada de configuração por cliente aqui: a mesma
  // imagem atende todos, e o que muda (banco, API, slug) vem de variáveis de ambiente.
  output: "standalone",
  env: { VERSAO_SGBI: version },
  // O BI não usa o next/image: sem a otimização de imagens, o sharp (cerca de 46 MB de
  // libvips) fica de fora do standalone e a imagem Docker fica menor.
  images: { unoptimized: true },
  outputFileTracingExcludes: { "*": ["node_modules/@img/**", "node_modules/sharp/**"] },
  // `next dev` só aceita localhost por padrão; libera o acesso pela rede
  // interna (ex.: http://172.16.101.153:3000). Não afeta o build de produção.
  allowedDevOrigins: ["172.16.*.*"],
  // O canto inferior esquerdo é da barra lateral.
  devIndicators: { position: "bottom-right" },
  serverExternalPackages: ["mysql2"],
  experimental: {
    optimizePackageImports: ["@mdi/js"],
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
