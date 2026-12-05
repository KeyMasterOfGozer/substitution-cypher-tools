import { describe, expect, it } from 'vitest';
import { parseCiphertext } from '../src/core/cipher.ts';
import { buildPatternIndex, matchWord, shapeOfWord } from '../src/core/patterns.ts';
import {
  applyRules,
  describeRules,
  normalizeRule,
  readVariants,
  ruleProblems,
  shortHash,
  transformWordList,
} from '../src/core/substitutions.ts';
import { parseWordList, serializeWordList } from '../src/core/wordlist.ts';

const list = (text: string) => parseWordList(text);

describe('normalizeRule', () => {
  it('lowercases and trims both sides', () => {
    expect(normalizeRule({ from: ' TH ', to: 'Þ' })).toEqual({ from: 'th', to: 'þ' });
  });
});

describe('ruleProblems', () => {
  it('accepts letter rules, including empty replacements', () => {
    expect(ruleProblems([{ from: 'th', to: 'þ' }, { from: 'gh', to: '' }])).toEqual([]);
  });

  it('rejects an empty "from"', () => {
    expect(ruleProblems([{ from: ' ', to: 'x' }])).toEqual([{ index: 0, message: 'Say what to replace.' }]);
  });

  it('rejects symbols that would break the word list', () => {
    expect(ruleProblems([{ from: 'th', to: '3' }]).map((p) => p.index)).toEqual([0]);
    expect(ruleProblems([{ from: 't h', to: 'x' }]).map((p) => p.index)).toEqual([0]);
  });

  it('flags rules that change nothing', () => {
    expect(ruleProblems([{ from: 'TH', to: 'th' }])).toHaveLength(1);
  });
});

describe('applyRules', () => {
  it('replaces every occurrence, rules in order', () => {
    expect(applyRules('thinking', [{ from: 'th', to: 'þ' }, { from: 'ng', to: 'ŋ' }])).toBe('þinkiŋ');
  });

  it('lets later rules see earlier results', () => {
    expect(applyRules('ab', [{ from: 'a', to: 'b' }, { from: 'bb', to: 'c' }])).toBe('c');
  });
});

describe('transformWordList', () => {
  it('merges words that become the same, adding counts, and re-sorts', () => {
    const result = transformWordList(list('fone 10\nphone 8\nfish 9\nphish 1'), [{ from: 'ph', to: 'f' }]);
    expect(result.list).toEqual({ words: ['fone', 'fish'], counts: [18, 10] });
    expect(result.changed).toBe(2);
    expect(result.merged).toBe(2);
    expect(result.examples).toEqual([
      { before: 'phone', after: 'fone' },
      { before: 'phish', after: 'fish' },
    ]);
  });

  it('keeps the base order for equal counts', () => {
    expect(transformWordList(list('b 1\na 1'), [{ from: 'x', to: 'y' }]).list.words).toEqual(['b', 'a']);
  });

  it('drops words that become empty', () => {
    const result = transformWordList(list('the 5\nh 2'), [{ from: 'h', to: '' }]);
    expect(result.list.words).toEqual(['te']);
    expect(result.dropped).toBe(1);
  });

  it('normalizes rules typed in uppercase', () => {
    expect(transformWordList(list('the 1'), [{ from: 'TH', to: 'Þ' }]).list.words).toEqual(['þe']);
  });

  it('feeds the pattern index: Þ matches, TH no longer does', () => {
    const { list: thorn } = transformWordList(list('the 100\nand 90\nsee 5'), [{ from: 'th', to: 'þ' }]);
    const index = buildPatternIndex(thorn.words);
    const shapeOf = (text: string) => shapeOfWord(parseCiphertext(text).lines[0]!.words[0]!.cells)!;
    expect(matchWord(index, shapeOf('XY'), { X: 'Þ' }, 10)).toEqual({ count: 1, top: ['ÞE'] });
    expect(matchWord(index, shapeOf('XYZ'), { X: 'T', Y: 'H' }, 10).count).toBe(0);
  });
});

describe('serializeWordList', () => {
  it('round-trips through parseWordList', () => {
    const original = list('þe 5\nwiþ 3');
    expect(parseWordList(serializeWordList(original))).toEqual(original);
  });
});

describe('describeRules', () => {
  it('lists the rules', () => {
    expect(describeRules([{ from: 'th', to: 'þ' }, { from: 'gh', to: '' }])).toBe('th → þ, gh → (nothing)');
  });
});

describe('shortHash', () => {
  it('is stable and tells different texts apart', () => {
    expect(shortHash('th>þ')).toBe(shortHash('th>þ'));
    expect(shortHash('th>þ')).not.toBe(shortHash('ng>ŋ'));
  });
});

describe('readVariants', () => {
  it('keeps valid variants and skips malformed ones', () => {
    const saved = [
      { id: 'a', name: 'A', baseId: 'en', rules: [{ from: 'th', to: 'þ' }, { from: 1 }] },
      { id: 'b', name: 'B' },
      'junk',
    ];
    expect(readVariants(saved)).toEqual([{ id: 'a', name: 'A', baseId: 'en', rules: [{ from: 'th', to: 'þ' }] }]);
    expect(readVariants(null)).toEqual([]);
  });
});
