"use client";

import Icon from "@mdi/react";
import { mdiCalendarMinus, mdiCalendarToday } from "@mdi/js";
import { Tooltip, LinhasTooltip } from "@/components/ui/tooltip";
import { avisoDaTela, balaoDeHoje, estadoDoIndicador, telaSomaHoje, type Balao, type EstadoHoje } from "@/lib/hoje";
import { ContextoCardHoje, useContextoHoje } from "./contexto";
import { use } from "react";

const APARENCIA: Record<EstadoHoje, { icone: string; classe: string }> = {
  inclui: { icone: mdiCalendarToday, classe: "text-hoje" },
  carregando: { icone: mdiCalendarToday, classe: "animate-pulse text-hoje motion-reduce:animate-none" },
  indisponivel: { icone: mdiCalendarMinus, classe: "text-warning" },
  "nao-inclui": { icone: mdiCalendarToday, classe: "text-muted-foreground" },
  "nao-ativo": { icone: mdiCalendarToday, classe: "text-muted-foreground" },
};

/** Ícone de calendário na cor de hoje (ou cinza/laranja, conforme o estado) com o balão explicativo. */
export function IndicadorHoje({
  estado,
  balao,
  rotulo,
  className = "",
}: {
  estado: EstadoHoje;
  balao: Balao;
  /** Texto ao lado do ícone (cabeçalho da tela). */
  rotulo?: string;
  className?: string;
}) {
  const { icone, classe } = APARENCIA[estado];
  const descricao = [balao.titulo, ...balao.linhas].join(" ");
  return (
    <Tooltip conteudo={<LinhasTooltip linhas={[balao.titulo, ...balao.linhas]} />}>
      <span
        tabIndex={0}
        role="img"
        aria-label={descricao}
        className={`inline-flex shrink-0 items-center gap-1 rounded-sm align-middle outline-none focus-visible:outline-2 focus-visible:outline-ring ${classe} ${className}`}
      >
        <Icon path={icone} size={0.7} />
        {rotulo && <span className="text-xs font-medium">{rotulo}</span>}
      </span>
    </Tooltip>
  );
}

/**
 * Ícone do card (ou KPI) em que está: lê a chave do card e a declaração dele na tela. Sem ícone quando o
 * período não tem hoje, quando o banco já tem o dia, quando o card não está declarado ou quando nenhum card
 * da tela soma hoje (nesse caso só o cabeçalho avisa).
 */
export function IndicadorDoCard({ className = "" }: { className?: string }) {
  const contexto = useContextoHoje();
  const chave = use(ContextoCardHoje);
  if (!contexto || !chave) return null;
  const entrada = contexto.declaracoes[chave];
  if (!entrada || !telaSomaHoje(contexto.declaracoes)) return null;
  const estado = estadoDoIndicador(entrada.tipo, contexto);
  if (!estado) return null;
  return <IndicadorHoje estado={estado} balao={balaoDeHoje(estado, contexto, { nota: entrada.nota })} className={className} />;
}

/** Fim do subtítulo da tela ("Dados até 25/11/2026 · hoje até 10:42"): o mesmo ícone, para a tela inteira. */
export function AvisoDeHoje() {
  const contexto = useContextoHoje();
  if (!contexto) return null;
  const aviso = avisoDaTela(contexto.declaracoes, contexto, contexto.notaDaTela);
  if (!aviso) return null;
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden>·</span>
      <IndicadorHoje estado={aviso.estado} balao={aviso.balao} rotulo={aviso.resumo} />
    </span>
  );
}
