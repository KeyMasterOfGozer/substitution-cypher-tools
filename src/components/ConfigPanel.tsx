import { useState } from 'react';
import { selectedChoice, useDictionary } from '../state/dictionary.ts';
import { useGame } from '../state/game.ts';
import { DictionaryPanel } from './DictionaryPanel.tsx';
import { GameSetting } from './GamePanel.tsx';

/** The current settings in a few words, for when the section is closed. */
function Summary() {
  const name = useDictionary((s) => selectedChoice(s)?.name);
  const state = useDictionary((s) => s.status.state);
  const failed = useDictionary((s) => s.manifestError !== null || s.status.state === 'error');
  const gameMode = useGame((s) => s.enabled);
  return (
    <span className="text-xs text-slate-500 dark:text-slate-400">
      {failed ? (
        <span className="text-rose-700 dark:text-rose-300">Couldn’t load the dictionary</span>
      ) : (
        <>
          {name ?? 'No dictionary'}
          {state === 'loading' && ' (loading…)'}
        </>
      )}
      {' · '}Game mode {gameMode ? 'on' : 'off'}
    </span>
  );
}

/** Settings for the whole workspace. Starts open until a dictionary has been chosen. */
export function ConfigPanel() {
  const [open, setOpen] = useState(() => useDictionary.getState().selectedId === null);
  return (
    <details open={open} onToggle={(e) => e.target === e.currentTarget && setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer select-none">
        <h2 className="mr-2 inline text-sm font-semibold">Configuration</h2>
        <Summary />
      </summary>
      <div className="mt-4 space-y-4">
        <DictionaryPanel />
        <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
          <GameSetting />
        </div>
      </div>
    </details>
  );
}
