/**
 * Everyday words for food categories whose official names do not use them, so a first-time user can type
 * "biscuit" or "ketchup" in the category field and find the number. Only matches the official names cover.
 */
export const CATEGORY_WORDS: Record<string, string[]> = {
  '13.6': ['supplement', 'multivitamin', 'capsule', 'tablet', 'gummy', 'herbal extract', 'probiotic'],
  '13.5': ['sports nutrition', 'diabetic food', 'protein supplement for athletes'],
  '7.2.1': ['biscuit', 'cookie'],
  '12.6.2': ['ketchup', 'tomato sauce', 'chilli sauce'],
  '12.6.1': ['mayonnaise'],
  '15.1': ['chips', 'namkeen', 'bhujia'],
  '14.1.4.1': ['soft drink', 'cola', 'soda'],
  '6.2.1': ['atta', 'maida', 'besan'],
  '4.1.2.3': ['fruit pickle', 'achaar'],
  '4.2.2.3': ['vegetable pickle', 'achaar'],
};

export const withWords = (no: string, label: string) => (CATEGORY_WORDS[no] ? `${label} (e.g. ${CATEGORY_WORDS[no].join(', ')})` : label);
