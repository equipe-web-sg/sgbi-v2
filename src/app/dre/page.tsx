import type { Metadata } from "next";
import { Suspense } from "react";
import { PortaoDaTela } from "@/components/acesso/portao-da-tela";
import { AppShell } from "@/components/app-shell";
import { Dre } from "@/features/dre/components/dre";

export const metadata: Metadata = { title: "DRE · SGBI" };

export default function DrePage() {
  return (
    <AppShell>
      <main className="flex-1 p-3">
        {/* TanStack Query reads the current time; Suspense keeps it out of the prerender. */}
        <Suspense>
          <PortaoDaTela tela="dre">
            <Dre />
          </PortaoDaTela>
        </Suspense>
      </main>
    </AppShell>
  );
}
