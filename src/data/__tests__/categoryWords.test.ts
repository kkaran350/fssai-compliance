import { describe, expect, it } from 'vitest';
import { CATEGORY_WORDS } from '../categoryWords';
import { FOOD_CATEGORIES } from '../../compliance/foodCategories';
import { GLOSSARY } from '../glossary';

describe('help for first-time users', () => {
  it('only adds everyday words to categories that exist', () => {
    const known = new Set([...FOOD_CATEGORIES.map((c) => c.no), '13.5', '13.6']);
    expect(Object.keys(CATEGORY_WORDS).filter((no) => !known.has(no))).toEqual([]);
  });
  it('explains every glossary word in at least one sentence', () => {
    for (const g of Object.values(GLOSSARY)) expect(g.text.length).toBeGreaterThan(40);
  });
});
