'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { ingestSideload, loadPacks, type LoadedPack, type PackProblem } from '@/lib/engine/loader';
import type { GameDef } from '@/lib/engine/types';

interface PackContextValue {
  packs: LoadedPack[];
  problems: PackProblem[];
  runtimeAvailable: boolean;
  loading: boolean;
  games: GameDef[];
  findGame(id: string): GameDef | null;
  packVersionFor(gameId: string): string;
  sideload(raw: unknown): { errors: string[]; warnings: string[] };
}

const PackContext = createContext<PackContextValue | null>(null);

export function PackProvider({ children }: { children: React.ReactNode }) {
  const [packs, setPacks] = useState<LoadedPack[]>([]);
  const [problems, setProblems] = useState<PackProblem[]>([]);
  const [runtimeAvailable, setRuntimeAvailable] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    loadPacks()
      .then((result) => {
        if (cancelled) return;
        setPacks(result.packs);
        setProblems(result.problems);
        setRuntimeAvailable(result.runtimeAvailable);
      })
      .catch((e) => {
        // The loader already swallows per-pack failures; reaching here means
        // something unexpected. Surface it rather than hanging on a spinner.
        if (!cancelled) {
          setProblems([{ origin: 'loader', errors: [String(e)], warnings: [] }]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo<PackContextValue>(() => {
    const games = packs.map((p) => p.pack.game);
    return {
      packs,
      problems,
      runtimeAvailable,
      loading,
      games,
      findGame: (id) => games.find((g) => g.id === id) ?? null,
      packVersionFor: (gameId) =>
        packs.find((p) => p.pack.game.id === gameId)?.pack.pack.version ?? '0.0.0',
      sideload: (raw) => {
        const result = ingestSideload(raw, packs);
        setPacks(result.packs);
        return { errors: result.errors, warnings: result.warnings };
      },
    };
  }, [packs, problems, runtimeAvailable, loading]);

  return <PackContext.Provider value={value}>{children}</PackContext.Provider>;
}

export function usePacks(): PackContextValue {
  const ctx = useContext(PackContext);
  if (!ctx) throw new Error('usePacks must be used inside PackProvider');
  return ctx;
}
