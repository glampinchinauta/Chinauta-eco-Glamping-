import { startTransition, useEffect, useState } from 'react';

/**
 * Arma una página larga por partes: primero lo que se ve al abrir y, enseguida, el resto en segundo plano.
 * Así el celular responde de una vez en lugar de quedarse pegado armando todo al tiempo.
 */
export function useStages(total: number): number {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (stage >= total) return;
    const id = window.setTimeout(() => startTransition(() => setStage(stage + 1)), stage === 0 ? 120 : 40);
    return () => window.clearTimeout(id);
  }, [stage, total]);
  return stage;
}
