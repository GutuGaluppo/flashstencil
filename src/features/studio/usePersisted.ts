import { useEffect, useState } from "react";

/** Estado que sobrevive ao recarregar a página. Tudo fica no aparelho, nada vai para servidor. */
export function usePersisted<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(`flashstencil:${key}`);
      return raw ? ({ ...initial, ...JSON.parse(raw) } as T) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(`flashstencil:${key}`, JSON.stringify(value));
    } catch {
      // Armazenamento cheio ou bloqueado: o app segue funcionando sem lembrar.
    }
  }, [key, value]);
  return [value, setValue] as const;
}
