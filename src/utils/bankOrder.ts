import { QuestionBank } from '../types/exam';

export interface BankOrderConceptNode {
  concept: string;
  lessons: string[];
}

export interface BankOrderUnitNode {
  unit: string;
  concepts: BankOrderConceptNode[];
}

export type BankOrderManifest = BankOrderUnitNode[];

/**
 * Captures the exact JS/JSON key order of Units -> Concepts -> Lessons as ordered arrays,
 * because PostgreSQL JSONB re-sorts object keys by length then alphabetically.
 */
export function buildBankOrderManifest(bank: QuestionBank): BankOrderManifest {
  if (!bank || typeof bank !== 'object') return [];
  return Object.keys(bank).map((unit) => {
    const conceptsObj = bank[unit] || {};
    return {
      unit,
      concepts: Object.keys(conceptsObj).map((concept) => ({
        concept,
        lessons: Object.keys(conceptsObj[concept] || {}),
      })),
    };
  });
}

function naturalCurriculumCompare(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

/**
 * Reconstructs a QuestionBank object preserving exact key order from `manifest`
 * (or natural curriculum numeric order for legacy rows saved before manifests existed).
 */
export function applyBankOrder(
  bank: QuestionBank,
  manifest?: BankOrderManifest | null
): QuestionBank {
  if (!bank || typeof bank !== 'object') return {};

  const out: QuestionBank = {};
  const manifestList = Array.isArray(manifest) ? manifest : [];
  const manifestUnitMap = new Map<string, BankOrderUnitNode>();
  manifestList.forEach((node) => {
    if (node && typeof node.unit === 'string') {
      manifestUnitMap.set(node.unit, node);
    }
  });

  const existingUnits = Object.keys(bank);
  const orderedUnits: string[] = [];

  if (manifestList.length > 0) {
    manifestList.forEach((node) => {
      if (node.unit in bank && !orderedUnits.includes(node.unit)) {
        orderedUnits.push(node.unit);
      }
    });
    existingUnits
      .filter((u) => !orderedUnits.includes(u))
      .sort(naturalCurriculumCompare)
      .forEach((u) => orderedUnits.push(u));
  } else {
    existingUnits.sort(naturalCurriculumCompare).forEach((u) => orderedUnits.push(u));
  }

  for (const unit of orderedUnits) {
    const rawConcepts = bank[unit] || {};
    const unitNode = manifestUnitMap.get(unit);
    const conceptManifestList = Array.isArray(unitNode?.concepts) ? unitNode.concepts : [];
    const conceptMap = new Map<string, string[]>();
    conceptManifestList.forEach((cn) => {
      if (cn && typeof cn.concept === 'string') {
        conceptMap.set(cn.concept, Array.isArray(cn.lessons) ? cn.lessons : []);
      }
    });

    const existingConcepts = Object.keys(rawConcepts);
    const orderedConcepts: string[] = [];

    if (conceptManifestList.length > 0) {
      conceptManifestList.forEach((cn) => {
        if (cn.concept in rawConcepts && !orderedConcepts.includes(cn.concept)) {
          orderedConcepts.push(cn.concept);
        }
      });
      existingConcepts
        .filter((c) => !orderedConcepts.includes(c))
        .sort(naturalCurriculumCompare)
        .forEach((c) => orderedConcepts.push(c));
    } else {
      existingConcepts.sort(naturalCurriculumCompare).forEach((c) => orderedConcepts.push(c));
    }

    out[unit] = {};
    for (const concept of orderedConcepts) {
      const rawLessons = rawConcepts[concept] || {};
      const lessonManifestList = conceptMap.get(concept) || [];
      const existingLessons = Object.keys(rawLessons);
      const orderedLessons: string[] = [];

      if (lessonManifestList.length > 0) {
        lessonManifestList.forEach((l) => {
          if (l in rawLessons && !orderedLessons.includes(l)) {
            orderedLessons.push(l);
          }
        });
        existingLessons
          .filter((l) => !orderedLessons.includes(l))
          .sort(naturalCurriculumCompare)
          .forEach((l) => orderedLessons.push(l));
      } else {
        existingLessons.sort(naturalCurriculumCompare).forEach((l) => orderedLessons.push(l));
      }

      out[unit][concept] = {};
      for (const lesson of orderedLessons) {
        out[unit][concept][lesson] = Array.isArray(rawLessons[lesson]) ? rawLessons[lesson] : [];
      }
    }
  }

  return out;
}
