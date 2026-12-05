import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { DictionaryInfo } from '../core/wordlist.ts';
import { fetchManifest, loadDictionary, type LoadProgress, type LoadResult } from '../dictionary/client.ts';

export type DictionaryStatus =
  | { state: 'idle' }
  | { state: 'loading'; progress: LoadProgress }
  | { state: 'ready'; result: LoadResult }
  | { state: 'error'; message: string };

interface DictionaryState {
  /** Dictionaries listed in the manifest; null until it has loaded. */
  available: DictionaryInfo[] | null;
  manifestError: string | null;
  /** The chosen dictionary's id, or null for none. Saved in the browser. */
  selectedId: string | null;
  status: DictionaryStatus;

  /** Loads the manifest, then the saved selection (if any). Safe to call more than once. */
  init: () => Promise<void>;
  /** Chooses a dictionary (or none) and loads it. */
  select: (id: string | null) => Promise<void>;
}

let initStarted = false;
/** Guards against an older load finishing after a newer selection. */
let loadToken = 0;

export const useDictionary = create<DictionaryState>()(
  persist(
    (set, get) => ({
      available: null,
      manifestError: null,
      selectedId: null,
      status: { state: 'idle' },

      init: async () => {
        if (initStarted) return;
        initStarted = true;
        try {
          const manifest = await fetchManifest();
          set({ available: manifest.dictionaries, manifestError: null });
        } catch (error) {
          set({ manifestError: error instanceof Error ? error.message : String(error) });
          return;
        }
        const { selectedId } = get();
        if (selectedId) await get().select(selectedId);
      },

      select: async (id) => {
        const token = ++loadToken;
        const info = id ? get().available?.find((d) => d.id === id) : undefined;
        if (!info) {
          set({ selectedId: null, status: { state: 'idle' } });
          return;
        }
        set({ selectedId: id, status: { state: 'loading', progress: { phase: 'cache' } } });
        try {
          const result = await loadDictionary(info, (progress) => {
            if (token === loadToken) set({ status: { state: 'loading', progress } });
          });
          if (token === loadToken) set({ status: { state: 'ready', result } });
        } catch (error) {
          if (token === loadToken) {
            set({ status: { state: 'error', message: error instanceof Error ? error.message : String(error) } });
          }
        }
      },
    }),
    {
      name: 'substitution-cypher-tools:dictionary',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ selectedId: state.selectedId }),
      merge: (persisted, current) => {
        const id = (persisted as { selectedId?: unknown } | null)?.selectedId;
        return { ...current, selectedId: typeof id === 'string' ? id : null };
      },
    },
  ),
);
