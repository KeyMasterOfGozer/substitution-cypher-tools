import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { BUILT_IN_VARIANTS, normalizeRule, readVariants, shortHash, type Variant } from '../core/substitutions.ts';
import type { DictionaryInfo } from '../core/wordlist.ts';
import { baseSource, fetchManifest, loadDictionary, type LoadProgress, type LoadResult } from '../dictionary/client.ts';
import type { DictionarySpec } from '../dictionary/protocol.ts';
import { usePuzzle } from './store.ts';

export type DictionaryStatus =
  | { state: 'idle' }
  | { state: 'loading'; progress: LoadProgress }
  | { state: 'ready'; result: LoadResult }
  | { state: 'error'; message: string };

/** Something that can be selected: a base word list, or a variant of one. */
export interface DictionaryChoice {
  id: string;
  name: string;
  base: DictionaryInfo;
  /** Present for substitution variants. */
  variant?: Variant;
}

interface DictionaryState {
  /** Base word lists listed in the manifest; null until it has loaded. */
  available: DictionaryInfo[] | null;
  manifestError: string | null;
  /** Variants the user made. Saved in the browser. */
  custom: Variant[];
  /** The chosen base list or variant id, or null for none. Saved in the browser. */
  selectedId: string | null;
  status: DictionaryStatus;

  /** Loads the manifest, then the saved selection (if any). Safe to call more than once. */
  init: () => Promise<void>;
  /**
   * Chooses a dictionary (or none) and loads it. The user's own choices also
   * add the dictionary's letters (such as Þ) to the workspace alphabet.
   */
  select: (id: string | null, options?: { addLetters?: boolean }) => Promise<void>;
  /** Adds or replaces a custom variant; reloads it if it's the selected one. */
  saveVariant: (variant: Variant) => void;
  /** Deletes a custom variant; if it was selected, its base list is selected instead. */
  deleteVariant: (id: string) => void;
}

/** Every selectable dictionary: base lists, then built-in variants, then custom ones. */
export function dictionaryChoices(available: readonly DictionaryInfo[] | null, custom: readonly Variant[]) {
  if (!available) return [];
  const byId = new Map(available.map((d) => [d.id, d]));
  const choices: DictionaryChoice[] = available.map((d) => ({ id: d.id, name: d.name, base: d }));
  for (const variant of [...BUILT_IN_VARIANTS, ...custom]) {
    const base = byId.get(variant.baseId);
    if (base) choices.push({ id: variant.id, name: variant.name, base, variant });
  }
  return choices;
}

/** The worker request for a choice; its key changes whenever the base or the rules change. */
export function specFor(choice: DictionaryChoice): DictionarySpec {
  const rules = (choice.variant?.rules ?? []).map(normalizeRule).filter((r) => r.from !== '');
  const revision = rules.length ? `+${shortHash(JSON.stringify(rules))}` : '';
  return { ...baseSource(choice.base), key: `${choice.base.id}@${choice.base.version}${revision}`, rules };
}

export function selectedChoice(state: Pick<DictionaryState, 'available' | 'custom' | 'selectedId'>) {
  return dictionaryChoices(state.available, state.custom).find((c) => c.id === state.selectedId) ?? null;
}

let initStarted = false;
/** Guards against an older load finishing after a newer selection. */
let loadToken = 0;

export const useDictionary = create<DictionaryState>()(
  persist(
    (set, get) => ({
      available: null,
      manifestError: null,
      custom: [],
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

      select: async (id, options) => {
        const token = ++loadToken;
        const choice = id ? dictionaryChoices(get().available, get().custom).find((c) => c.id === id) : undefined;
        if (!choice) {
          set({ selectedId: null, status: { state: 'idle' } });
          return;
        }
        set({ selectedId: choice.id, status: { state: 'loading', progress: { phase: 'cache' } } });
        try {
          const result = await loadDictionary(specFor(choice), (progress) => {
            if (token === loadToken) set({ status: { state: 'loading', progress } });
          });
          if (token !== loadToken) return;
          set({ status: { state: 'ready', result } });
          if (options?.addLetters) usePuzzle.getState().addToAlphabet(result.letters.join(''));
        } catch (error) {
          if (token === loadToken) {
            set({ status: { state: 'error', message: error instanceof Error ? error.message : String(error) } });
          }
        }
      },

      saveVariant: (variant) => {
        const clean: Variant = {
          id: variant.id,
          name: variant.name.trim(),
          baseId: variant.baseId,
          rules: variant.rules.map(normalizeRule),
        };
        const custom = get().custom;
        const exists = custom.some((v) => v.id === clean.id);
        set({ custom: exists ? custom.map((v) => (v.id === clean.id ? clean : v)) : [...custom, clean] });
        if (get().selectedId === clean.id) void get().select(clean.id, { addLetters: true });
      },

      deleteVariant: (id) => {
        const variant = get().custom.find((v) => v.id === id);
        if (!variant) return;
        set({ custom: get().custom.filter((v) => v.id !== id) });
        if (get().selectedId === id) void get().select(variant.baseId);
      },
    }),
    {
      name: 'substitution-cypher-tools:dictionary',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ selectedId: state.selectedId, custom: state.custom }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as { selectedId?: unknown; custom?: unknown };
        return {
          ...current,
          selectedId: typeof saved.selectedId === 'string' ? saved.selectedId : null,
          custom: readVariants(saved.custom),
        };
      },
    },
  ),
);

/** A new id for a custom variant. */
export const newVariantId = () => `custom-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
