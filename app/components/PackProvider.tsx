'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ingestSideload, loadPacks, type LoadedPack, type PackProblem } from '@/lib/engine/loader';
import {
  clearOverrides,
  removeOverride,
  saveOverride,
  type OverrideMap,
  readOverrides,
} from '@/lib/engine/overrides';
import { readSettings, writeSettings, resetSettings, type AppSettings } from '@/lib/engine/settings';
import type { ContentPack, GameDef } from '@/lib/engine/types';

interface PackContextValue {
  packs: LoadedPack[];
  problems: PackProblem[];
  runtimeAvailable: boolean;
  loading: boolean;

  /** Games this machine should show — respects settings.hiddenGameIds. */
  games: GameDef[];
  /** Everything loaded, including hidden games. The admin page needs these. */
  allGames: GameDef[];

  findGame(id: string): GameDef | null;
  packFor(gameId: string): LoadedPack | null;
  packVersionFor(gameId: string): string;

  settings: AppSettings;
  updateSettings(next: Partial<AppSettings>): void;
  restoreDefaultSettings(): void;

  overrides: OverrideMap;
  isModified: boolean;
  savePack(pack: ContentPack): { ok: boolean; errors: string[]; warnings: string[] };
  revertPack(packId: string): void;
  revertAll(): void;

  sideload(raw: unknown): { errors: string[]; warnings: string[] };
  reload(): void;
}

const PackContext = createContext<PackContextValue | null>(null);

export function PackProvider({ children }: { children: React.ReactNode }) {
  const [packs, setPacks] = useState<LoadedPack[]>([]);
  const [problems, setProblems] = useState<PackProblem[]>([]);
  const [runtimeAvailable, setRuntimeAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [overrides, setOverrides] = useState<OverrideMap>({});
  const [settings, setSettings] = useState<AppSettings>(() => readSettings());
  const [nonce, setNonce] = useState(0);

  // Settings are read again on mount: the initial state ran during the static
  // export where there is no localStorage, so the first client value would
  // otherwise be the defaults forever.
  useEffect(() => {
    setSettings(readSettings());
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    loadPacks()
      .then((result) => {
        if (cancelled) return;
        setPacks(result.packs);
        setProblems(result.problems);
        setRuntimeAvailable(result.runtimeAvailable);
        setOverrides(readOverrides());
      })
      .catch((e) => {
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
  }, [nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  const value = useMemo<PackContextValue>(() => {
    const allGames = packs.map((p) => p.pack.game);
    const games = allGames.filter((g) => !settings.hiddenGameIds.includes(g.id));
    const packFor = (gameId: string) => packs.find((p) => p.pack.game.id === gameId) ?? null;

    return {
      packs,
      problems,
      runtimeAvailable,
      loading,
      games,
      allGames,
      findGame: (id) => allGames.find((g) => g.id === id) ?? null,
      packFor,
      packVersionFor: (gameId) => packFor(gameId)?.pack.pack.version ?? '0.0.0',

      settings,
      updateSettings: (next) => setSettings(writeSettings(next)),
      restoreDefaultSettings: () => setSettings(resetSettings()),

      overrides,
      isModified: Object.keys(overrides).length > 0,

      savePack: (pack) => {
        const shipped = packFor(pack.game.id);
        // Record the version this edit was based on so diagnostics can flag an
        // edit that predates a newer deploy.
        const basedOn = shipped?.basedOnVersion ?? shipped?.pack.pack.version ?? '0.0.0';
        const result = saveOverride(pack, basedOn);
        if (result.ok) reload();
        return result;
      },

      revertPack: (packId) => {
        removeOverride(packId);
        reload();
      },

      revertAll: () => {
        clearOverrides();
        reload();
      },

      sideload: (raw) => {
        const result = ingestSideload(raw, packs);
        setPacks(result.packs);
        return { errors: result.errors, warnings: result.warnings };
      },

      reload,
    };
  }, [packs, problems, runtimeAvailable, loading, overrides, settings, reload]);

  return <PackContext.Provider value={value}>{children}</PackContext.Provider>;
}

export function usePacks(): PackContextValue {
  const ctx = useContext(PackContext);
  if (!ctx) throw new Error('usePacks must be used inside PackProvider');
  return ctx;
}
