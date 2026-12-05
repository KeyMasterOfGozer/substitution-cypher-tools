import Dexie, { type EntityTable } from 'dexie';

/** A downloaded word-list file, kept so it's only downloaded once. */
export interface CachedWordList {
  /** Dictionary id from the manifest. */
  id: string;
  /** Manifest version of the file; a different version means re-download. */
  version: string;
  text: string;
  savedAt: number;
}

/** The app's IndexedDB database. Usable from the page and from workers. */
export const db = new Dexie('substitution-cypher-tools') as Dexie & {
  wordLists: EntityTable<CachedWordList, 'id'>;
};

db.version(1).stores({
  wordLists: 'id',
});
