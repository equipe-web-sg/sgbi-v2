// Gera `scripts/fixtures/vx-hoje.json`: respostas simuladas das rotas "online" do VX para ver os dados de hoje
// em desenvolvimento (o VX de homologação não tem vendas no dia dele). Só LÊ o banco (`.env.local`).
//
//   node --env-file=.env.local scripts/fixtures/gerar-vx-hoje.mjs
//   VX_HOJE_FIXTURE=scripts/fixtures/vx-hoje.json npm run dev     (só funciona com NODE_ENV=development)
//
// Os números são inventados (uma fração da média diária recente de cada produto): nunca valem como dado real.
import { writeFileSync } from "node:fs";
import mysql from "mysql2/promise";

const FILIAIS = [1, 2, 7];
const DIAS_BASE = 30;
// Fração do dia já vendida na hora da "leitura": hoje está pela metade.
const FRACAO_DO_DIA = 0.55;
const PRODUTOS_POR_FILIAL = 120;

const conexao = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
});

const [[limite]] = await conexao.query(
  "select date_format(max(data), '%Y-%m-%d') as dia from view_analise_gerencial_produtos where totalVenda <> 0",
);
const ultimaCarga = limite.dia;
const [[proximo]] = await conexao.query("select date_format(date_add(?, interval 1 day), '%Y-%m-%d') as dia", [ultimaCarga]);

const rentabilidade = {};
const filiais = [];
for (const filial of FILIAIS) {
  const [linhas] = await conexao.query(
    `select codigo, trim(max(descricao)) as descricao, sum(totalVenda) as venda, sum(totalCusto) as custo
       from view_analise_gerencial_produtos
      where filial = ? and data between date_sub(?, interval ? day) and ?
      group by codigo having venda > 0 order by venda desc limit ?`,
    [filial, ultimaCarga, DIAS_BASE - 1, ultimaCarga, PRODUTOS_POR_FILIAL],
  );
  const itens = linhas.map((linha, indice) => {
    const aleatorio = 0.6 + ((linha.codigo * 7919 + indice * 104729) % 80) / 100; // 0,60 a 1,39, estável
    const venda = (Number(linha.venda) / DIAS_BASE) * FRACAO_DO_DIA * aleatorio;
    const custo = (Number(linha.custo) / Number(linha.venda)) * venda;
    return {
      id: linha.codigo,
      descricao: linha.descricao,
      totalValorVendas: Number(venda.toFixed(2)),
      totalQuantidade: Number(Math.max(venda / 12, 1).toFixed(3)),
      totalValorCusto: Number(custo.toFixed(2)),
      totalValorLucro: Number((venda - custo).toFixed(2)),
    };
  });
  // Um produto sem histórico (vendido pela primeira vez hoje) e um de faturamento, para testar os dois casos.
  if (filial === FILIAIS[0]) {
    itens.push({ id: 9999991, descricao: "PRODUTO NOVO DE TESTE", totalValorVendas: 180, totalQuantidade: 6, totalValorCusto: 120, totalValorLucro: 60 });
    itens.push({
      id: itens[0].id,
      descricao: itens[0].descricao,
      origem: "FATURAMENTO",
      totalValorVendas: 900,
      totalQuantidade: 30,
      totalValorCusto: 700,
      totalValorLucro: 200,
    });
  }
  rentabilidade[String(filial)] = itens;

  const pdv = itens.filter((item) => (item.origem ?? "PDV") === "PDV");
  const venda = pdv.reduce((total, item) => total + item.totalValorVendas, 0);
  const custo = pdv.reduce((total, item) => total + item.totalValorCusto, 0);
  const cupons = Math.max(Math.round(venda / 38), 1);
  filiais.push({
    id: filial,
    descricao: `FILIAL ${filial}`,
    totalValorVendas: Number(venda.toFixed(2)),
    totalQuantidade: cupons,
    totalQuantidadeItens: Math.round(cupons * 6.5),
    totalCusto: Number(custo.toFixed(2)),
  });
}
await conexao.end();

const arquivo = new URL("./vx-hoje.json", import.meta.url);
writeFileSync(
  arquivo,
  JSON.stringify(
    {
      comentario:
        "Dados INVENTADOS para desenvolvimento (gerar-vx-hoje.mjs). `dia` = dia depois da última carga. `falha: true` simula a API fora do ar; `atrasoMs` simula a API lenta.",
      dia: proximo.dia,
      falha: false,
      atrasoMs: 0,
      filiais,
      rentabilidade,
    },
    null,
    1,
  ),
);
console.log(`vx-hoje.json: dia ${proximo.dia}, ${filiais.map((filial) => `filial ${filial.id}: ${filial.totalQuantidade} cupons`).join("; ")}`);
