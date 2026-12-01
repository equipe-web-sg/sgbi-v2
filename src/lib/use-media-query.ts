import { useSyncExternalStore } from "react";

/** `true` enquanto a media query casa (ex.: `(max-width: 639px)`); no servidor e na hidratação é `false`. */
export function useMediaQuery(consulta: string) {
  return useSyncExternalStore(
    (avisar) => {
      const lista = window.matchMedia(consulta);
      lista.addEventListener("change", avisar);
      return () => lista.removeEventListener("change", avisar);
    },
    () => window.matchMedia(consulta).matches,
    () => false,
  );
}
