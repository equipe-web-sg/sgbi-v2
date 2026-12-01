"use client";

import { useLayoutEffect, useState } from "react";

/**
 * Telas `xl` ou maiores: grade de 12 colunas e edição. Abaixo, cards empilhados.
 * `null` até medir a tela (antes da primeira pintura): quem usa não desenha a grade nesse intervalo, senão
 * o celular montava a grade de 12 colunas e os cards "encolhiam" até o empilhado.
 */
export function useTelaLarga() {
  const [larga, setLarga] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const mq = window.matchMedia("(min-width: 1280px)");
    const atualizar = () => setLarga(mq.matches);
    atualizar();
    mq.addEventListener("change", atualizar);
    return () => mq.removeEventListener("change", atualizar);
  }, []);
  return larga;
}
