"use client";

import Icon from "@mdi/react";
import { mdiChevronDown, mdiDownload, mdiFileDelimitedOutline, mdiFileExcelOutline, mdiFilePdfBox } from "@mdi/js";
import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Spinner } from "@/components/ui/spinner";
import type { FormatoExportacao } from "@/lib/exportar";

const FORMATOS: { formato: FormatoExportacao; rotulo: string; detalhe: string; icone: string }[] = [
  { formato: "pdf", rotulo: "PDF", detalhe: "Para imprimir", icone: mdiFilePdfBox },
  { formato: "xlsx", rotulo: "Excel (.xlsx)", detalhe: "Planilha formatada", icone: mdiFileExcelOutline },
  { formato: "csv", rotulo: "CSV", detalhe: "Texto separado por ponto e vírgula", icone: mdiFileDelimitedOutline },
];

/** Botão "Exportar" com a escolha do formato (PDF, Excel ou CSV). `aoExportar` gera e baixa o arquivo. */
export function ExportarMenu({
  aoExportar,
  desabilitado,
}: {
  aoExportar: (formato: FormatoExportacao) => Promise<void>;
  desabilitado?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const [gerando, setGerando] = useState<FormatoExportacao | null>(null);
  const [erro, setErro] = useState(false);

  const escolher = async (formato: FormatoExportacao) => {
    setGerando(formato);
    setErro(false);
    try {
      await aoExportar(formato);
      setAberto(false);
    } catch (falha) {
      console.error("[exportar]", falha);
      setErro(true);
    } finally {
      setGerando(null);
    }
  };

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger
        disabled={desabilitado}
        className="flex h-9 items-center gap-1.5 rounded-lg border bg-card px-3 text-sm font-medium shadow-xs transition-colors hover:border-primary/60 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50"
      >
        <Icon path={mdiDownload} size={0.75} aria-hidden />
        Exportar
        <Icon path={mdiChevronDown} size={0.7} aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-1.5">
        <ul>
          {FORMATOS.map((item) => (
            <li key={item.formato}>
              <button
                type="button"
                disabled={gerando !== null}
                onClick={() => void escolher(item.formato)}
                className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60"
              >
                {gerando === item.formato ? (
                  <Spinner className="size-5 text-primary" />
                ) : (
                  <Icon path={item.icone} size={0.9} className="text-primary" aria-hidden />
                )}
                <span className="flex flex-col">
                  <span className="text-sm font-medium">{item.rotulo}</span>
                  <span className="text-xs text-muted-foreground">{item.detalhe}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {erro && <p className="px-2 pb-1 pt-1.5 text-xs text-error">Não foi possível gerar o arquivo. Tente de novo.</p>}
      </PopoverContent>
    </Popover>
  );
}
