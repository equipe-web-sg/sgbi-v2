// Exportação de uma tabela em CSV, Excel (.xlsx) e PDF, para impressão. Excel e PDF carregam as bibliotecas
// (`exceljs`, `jspdf`) só no clique, para não pesar a tela.

import { baixarBlob, baixarCsv } from "./csv";
import { formatDecimal, formatMoeda, formatVariacao } from "./format";

export type FormatoExportacao = "csv" | "xlsx" | "pdf";

export type TipoColuna = "texto" | "moeda" | "percentual" | "variacao";

export type ColunaExportavel = { titulo: string; tipo: TipoColuna };

export type LinhaExportavel = {
  celulas: (string | number | null)[];
  /** Recuo da primeira coluna (linhas filhas de uma árvore). */
  nivel?: number;
  /** Linha de total ou de resultado: em negrito. */
  destaque?: boolean;
  /** "(+)" em verde ou "(-)" em vermelho antes da descrição, como na tela (no CSV, só o sinal). */
  marcador?: "+" | "-";
};

/** Cores dos marcadores, as mesmas dos tokens `success` e `error` do tema claro (o arquivo é impresso em fundo branco). */
const COR_MARCADOR = { "+": { argb: "FF2E7D32", rgb: [46, 125, 50] as [number, number, number] }, "-": { argb: "FFD32F2F", rgb: [211, 47, 47] as [number, number, number] } } as const;

export type TabelaExportavel = {
  /** Nome do arquivo, sem extensão. */
  nome: string;
  titulo: string;
  /** Linhas abaixo do título: período, filiais, comparação... */
  detalhes: string[];
  colunas: ColunaExportavel[];
  linhas: LinhaExportavel[];
};

const recuo = (linha: LinhaExportavel) => "  ".repeat(linha.nivel ?? 0);

function textoDaCelula(coluna: ColunaExportavel, valor: string | number | null): string {
  if (valor == null) return "";
  if (typeof valor === "string") return valor;
  if (coluna.tipo === "moeda") return formatMoeda(valor).replace(/\s/g, " ");
  if (coluna.tipo === "variacao") return formatVariacao(valor);
  return `${formatDecimal(valor)}%`;
}

function exportarCsv(tabela: TabelaExportavel) {
  baixarCsv(
    `${tabela.nome}.csv`,
    tabela.colunas.map((coluna) => coluna.titulo),
    tabela.linhas.map((linha) =>
      linha.celulas.map((valor, indice) =>
        indice === 0 && typeof valor === "string" ? `${recuo(linha)}${linha.marcador ? `(${linha.marcador}) ` : ""}${valor}` : valor,
      ),
    ),
  );
}

async function exportarXlsx(tabela: TabelaExportavel) {
  const { Workbook } = await import("exceljs");
  const livro = new Workbook();
  livro.creator = "SGBI";
  const planilha = livro.addWorksheet(tabela.titulo.slice(0, 31).replace(/[\\/?*[\]:]/g, "-"), {
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  const fonte = { name: "Arial", size: 10 };

  planilha.addRow([tabela.titulo]).font = { ...fonte, size: 14, bold: true };
  for (const detalhe of tabela.detalhes) planilha.addRow([detalhe]).font = { ...fonte, color: { argb: "FF666666" } };
  planilha.addRow([]);

  const cabecalho = planilha.addRow(tabela.colunas.map((coluna) => coluna.titulo));
  cabecalho.font = { ...fonte, bold: true, color: { argb: "FFFFFFFF" } };
  cabecalho.eachCell((celula, numero) => {
    celula.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4B8CFF" } };
    celula.alignment = { horizontal: numero === 1 ? "left" : "right", vertical: "middle" };
  });
  // Cabeçalho (e título) fixos ao rolar.
  planilha.views = [{ state: "frozen", ySplit: cabecalho.number }];

  const formatos: Record<TipoColuna, string> = {
    texto: "@",
    moeda: '"R$" #,##0.00;[Red]-"R$" #,##0.00',
    percentual: '0.00"%";[Red]-0.00"%"',
    variacao: '+0.00"%";[Red]-0.00"%";0.00"%"',
  };
  for (const linha of tabela.linhas) {
    const adicionada = planilha.addRow(linha.celulas);
    // Marcador colorido antes da descrição (texto formatado na célula).
    if (linha.marcador && typeof linha.celulas[0] === "string") {
      const negrito = !!linha.destaque;
      adicionada.getCell(1).value = {
        richText: [
          { text: `(${linha.marcador}) `, font: { ...fonte, bold: negrito, color: { argb: COR_MARCADOR[linha.marcador].argb } } },
          { text: linha.celulas[0], font: { ...fonte, bold: negrito } },
        ],
      };
    }
    adicionada.font = { ...fonte, bold: !!linha.destaque };
    adicionada.eachCell({ includeEmpty: true }, (celula, numero) => {
      const coluna = tabela.colunas[numero - 1];
      if (!coluna) return;
      celula.numFmt = formatos[coluna.tipo];
      celula.alignment =
        numero === 1 ? { horizontal: "left", indent: linha.nivel ?? 0 } : { horizontal: "right" };
    });
  }
  planilha.columns.forEach((coluna, indice) => {
    coluna.width = indice === 0 ? 48 : 18;
  });

  const bytes = await livro.xlsx.writeBuffer();
  baixarBlob(`${tabela.nome}.xlsx`, new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
}

async function exportarPdf(tabela: TabelaExportavel) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const documento = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const margem = 32;

  documento.setFont("helvetica", "bold").setFontSize(14).text(tabela.titulo, margem, 36);
  documento.setFont("helvetica", "normal").setFontSize(9).setTextColor(100);
  tabela.detalhes.forEach((detalhe, indice) => documento.text(detalhe, margem, 52 + indice * 12));
  const topo = 52 + tabela.detalhes.length * 12 + 8;

  autoTable(documento, {
    startY: topo,
    margin: { left: margem, right: margem, bottom: 36 },
    head: [tabela.colunas.map((coluna) => coluna.titulo)],
    body: tabela.linhas.map((linha) => linha.celulas.map((valor, indice) => textoDaCelula(tabela.colunas[indice], valor))),
    styles: { font: "helvetica", fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [75, 140, 255], textColor: 255, halign: "right" },
    columnStyles: Object.fromEntries(tabela.colunas.map((_, indice) => [indice, { halign: indice === 0 ? "left" : "right" }])),
    didParseCell: (dados) => {
      if (dados.section === "head") {
        if (dados.column.index === 0) dados.cell.styles.halign = "left";
        return;
      }
      const linha = tabela.linhas[dados.row.index];
      if (linha.destaque) dados.cell.styles.fontStyle = "bold";
      if (dados.column.index === 0) {
        // Com marcador, abre espaço à esquerda para desenhá-lo colorido (`didDrawCell`).
        const largura = linha.marcador ? documento.setFontSize(8).getTextWidth("(+) ") : 0;
        dados.cell.styles.cellPadding = { top: 3, bottom: 3, right: 3, left: 3 + (linha.nivel ?? 0) * 10 + largura };
      }
    },
    didDrawCell: (dados) => {
      if (dados.section !== "body" || dados.column.index !== 0) return;
      const linha = tabela.linhas[dados.row.index];
      if (!linha.marcador) return;
      const largura = documento.setFontSize(8).getTextWidth("(+) ");
      documento.setFont("helvetica", linha.destaque ? "bold" : "normal").setTextColor(...COR_MARCADOR[linha.marcador].rgb);
      // Mesma linha de base do texto da célula; Helvetica não tem o sinal de menos "−", então "(-)".
      documento.text(`(${linha.marcador})`, dados.cell.x + dados.cell.padding("left") - largura, dados.cell.y + dados.cell.height / 2, { baseline: "middle" });
      documento.setTextColor(0);
    },
    // Rodapé com a página, em todas as páginas.
    didDrawPage: () => {
      const largura = documento.internal.pageSize.getWidth();
      const altura = documento.internal.pageSize.getHeight();
      documento.setFontSize(8).setTextColor(120);
      documento.text(`SGBI · gerado em ${new Date().toLocaleString("pt-BR")}`, margem, altura - 16);
      documento.text(`Página ${documento.getNumberOfPages()}`, largura - margem, altura - 16, { align: "right" });
    },
  });

  baixarBlob(`${tabela.nome}.pdf`, documento.output("blob"));
}

/** Gera o arquivo no formato escolhido e dispara o download. */
export async function exportarTabela(formato: FormatoExportacao, tabela: TabelaExportavel): Promise<void> {
  if (formato === "csv") return exportarCsv(tabela);
  if (formato === "xlsx") return exportarXlsx(tabela);
  return exportarPdf(tabela);
}
