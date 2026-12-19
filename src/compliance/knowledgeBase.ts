import regulations from './data/regulations.json';
import synonyms from './data/synonyms.json';
import { normalize } from './text';
import { RegulationDatabase, RegulationEntry } from './types';

/** Merge the team-maintained synonyms into the generated regulation entries. */
export function withSynonyms(db: RegulationDatabase, extra: Record<string, unknown>): RegulationDatabase {
  return {
    ...db,
    entries: db.entries.map((e) => {
      const names = extra[e.id];
      if (!Array.isArray(names)) return e;
      const aliases = new Set(e.aliases);
      for (const n of names) aliases.add(normalize(String(n)));
      return { ...e, aliases: [...aliases] };
    }),
  };
}

export const REGULATION_DB: RegulationDatabase = withSynonyms(
  regulations as unknown as RegulationDatabase,
  synonyms as Record<string, unknown>,
);

export function allEntries(db: RegulationDatabase = REGULATION_DB): RegulationEntry[] {
  return db.entries;
}

/** Schedule I forms permitted for one nutrient, e.g. all "Vitamin B12 - ..." rows. */
export function formsForNutrient(nutrientLabel: string, db: RegulationDatabase = REGULATION_DB): RegulationEntry[] {
  return db.entries.filter((e) => e.schedule === 'I' && e.nutrient === nutrientLabel);
}

/** Prepare a database built from an uploaded workbook: same synonyms as the built-in one. */
export function prepareDatabase(db: RegulationDatabase): RegulationDatabase {
  return withSynonyms(db, synonyms as Record<string, unknown>);
}
