import { describe, expect, it } from 'vitest';
import { listedNames, outerBrackets } from '../workbook';

describe('names listed in brackets', () => {
  it('respects nested brackets', () => {
    expect(outerBrackets('Copper oxide (copper (II) oxide, cupric oxide, black copper oxide)')).toEqual([
      'copper (II) oxide, cupric oxide, black copper oxide',
    ]);
  });
  it('splits lists into names and drops fragments', () => {
    expect(listedNames('docosahexaenoic acid - eicosapentaenoic acid - alpha - linolenic acid')).toEqual([
      'docosahexaenoic acid',
      'eicosapentaenoic acid',
      'linolenic acid',
    ]);
    expect(listedNames('Panax ginseng C.A. Meyer, Araliaceae')).toEqual([]);
    expect(listedNames('natural mixed, including from algal sources')).toEqual([]);
    expect(listedNames('2-methyl 3-phytyl-1, 1,4-napthoquinone')).toEqual([]);
    expect(listedNames('chocolate')).toEqual([]);
  });
});
