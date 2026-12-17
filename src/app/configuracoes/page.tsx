import type { Metadata } from "next";
import { Suspense } from "react";
import { PortaoDaTela } from "@/components/acesso/portao-da-tela";
import { AppShell } from "@/components/app-shell";
import { Configuracoes } from "@/features/configuracoes/components/configuracoes";

export const metadata: Metadata = { title: "Configurações · SGBI" };

export default function ConfiguracoesPage() {
  return (
    <AppShell>
      <main className="flex-1 p-3">
        {/* TanStack Query reads the current time; Suspense keeps it out of the prerender. */}
        <Suspense>
          <PortaoDaTela tela="configuracoes">
            <Configuracoes />
          </PortaoDaTela>
        </Suspense>
      </main>
    </AppShell>
  );
}
