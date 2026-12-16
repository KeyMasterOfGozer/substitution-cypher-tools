import { describe, expect, it } from 'vitest';
import { parseCiphertext } from '../src/core/cipher.ts';
import { buildPatternIndex, matchWord, shapeOfWord } from '../src/core/patterns.ts';
import {
  applyRule,
  applyRules,
  applyRulesAll,
  suggestExceptions,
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
    expect(matchWord(index, shapeOf('XY'), { X: 'Þ' }, 10)).toMatchObject({ count: 1, top: ['ÞE'] });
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

const thorn = (except?: string[], keepBoth?: boolean) => ({ from: 'th', to: 'þ', except, keepBoth });

describe('exceptions', () => {
  it('leave a "from" alone inside an exception (word or part of a word)', () => {
    expect(applyRule('lighthouse', thorn(['lighthouse']))).toBe('lighthouse');
    expect(applyRule('lighthouses', thorn(['thouse']))).toBe('lighthouses');
    expect(applyRule('outhouse', thorn(['thouse']))).toBe('outhouse');
    expect(applyRule('the', thorn(['thouse']))).toBe('þe');
  });

  it('only protect the occurrence they cover', () => {
    expect(applyRule('thoughthouse', thorn(['thouse']))).toBe('þoughthouse');
  });

  it('can be ignored to replace everything', () => {
    expect(applyRule('lighthouse', thorn(['lighthouse']), false)).toBe('lighþouse');
  });

  it('are normalized and must contain the rule’s "from"', () => {
    expect(normalizeRule({ from: 'TH', to: 'Þ', except: [' LightHouse ', 'lighthouse', ''], keepBoth: true })).toEqual({
      from: 'th',
      to: 'þ',
      except: ['lighthouse'],
      keepBoth: true,
    });
    expect(normalizeRule({ from: 'th', to: 'þ', except: [], keepBoth: true })).toEqual({ from: 'th', to: 'þ' });
    expect(ruleProblems([thorn(['house'])])[0]!.message).toMatch(/must contain “th”/);
  });

  it('show up in the description', () => {
    expect(describeRules([thorn(['a-th', 'b-th'], true)])).toBe('th → þ (2 exceptions, both kept)');
  });
});

describe('keep both', () => {
  it('gives an excepted word both spellings, the exception first', () => {
    expect(applyRulesAll('lighthouse', [thorn(['lighthouse'], true)])).toEqual(['lighthouse', 'lighþouse']);
    expect(applyRulesAll('the', [thorn(['lighthouse'], true)])).toEqual(['þe']);
  });

  it('adds both spellings to the list with the full count', () => {
    const result = transformWordList(list('the 10\nlighthouse 4'), [thorn(['lighthouse'], true)]);
    expect(result.list).toEqual({ words: ['þe', 'lighthouse', 'lighþouse'], counts: [10, 4, 4] });
    expect(result.excepted).toBe(1);
    expect(result.extraSpellings).toBe(1);
    expect(result.merged).toBe(0);
  });

  it('without keep both, only the exception spelling is kept', () => {
    const result = transformWordList(list('the 10\nlighthouse 4'), [thorn(['lighthouse'])]);
    expect(result.list.words).toEqual(['þe', 'lighthouse']);
    expect(result.excepted).toBe(1);
    expect(result.extraSpellings).toBe(0);
  });
});

describe('suggestExceptions', () => {
  const words = list(
    ['the 900', 'light 500', 'house 400', 'fat 300', 'her 290', 'pot 200', 'hole 150', 'father 120',
     'lighthouse 50', 'pothole 20', 'other 10', 'courthouse 5', 'court 100'].join('\n'),
  );

  it('finds words that split inside "th" into two common words', () => {
    const { likely, possible } = suggestExceptions(words, thorn());
    expect(likely.map((s) => s.word)).toEqual(['lighthouse', 'courthouse']);
    expect(likely[0]!.parts).toEqual(['light', 'house']);
    expect(possible.map((s) => s.word)).toEqual(['father', 'pothole']);
  });

  it('respects the common-word cut-off and skips words already excepted', () => {
    // Only the 8 most common words count, so "court" doesn't; lighthouse is already excepted.
    const result = suggestExceptions(words, thorn(['lighthouse']), { commonWords: 8 });
    expect(result.likely).toEqual([]);
    expect(result.possible.map((s) => s.word)).toEqual(['father', 'pothole']);
  });
});
