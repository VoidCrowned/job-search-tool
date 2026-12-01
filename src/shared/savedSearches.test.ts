import { describe, expect, it } from 'vitest';
import { MAX_SAVED_SEARCHES, mergeSavedSearches, normaliseQuery, parseSavedSearches, searchLabel } from './savedSearches.ts';

const s = (query: string, savedAt = '2026-12-01T10:00:00Z') => ({ query, savedAt });

describe('saved searches', () => {
  it('normalises a query: fixed order, no page, defaults left out', () => {
    expect(normaliseQuery('?wo=Hamburg&page=3&was=Pflege&zeitarbeit=false&umkreis=50&arbeitszeit=tz')).toBe(
      'was=Pflege&wo=Hamburg&umkreis=50&arbeitszeit=tz',
    );
    expect(normaliseQuery('umkreis=50')).toBeUndefined();
    expect(normaliseQuery('')).toBeUndefined();
  });

  it('labels a search with what and where', () => {
    expect(searchLabel('was=Pflege&wo=Hamburg&umkreis=50')).toBe('Pflege, Hamburg');
    expect(searchLabel('wo=Köln')).toBe('Köln');
    expect(searchLabel('arbeitgeber=ACME')).toBe('ACME');
  });

  it('drops broken, empty and duplicate entries and keeps at most MAX_SAVED_SEARCHES', () => {
    expect(parseSavedSearches('nope')).toEqual([]);
    expect(parseSavedSearches([s('was=Pflege'), s('page=2&was=Pflege'), { query: 42 }, s('umkreis=10'), s('wo=Köln', 'never')])).toEqual([
      s('was=Pflege'),
      s('wo=K%C3%B6ln', ''),
    ]);
    const many = Array.from({ length: MAX_SAVED_SEARCHES + 5 }, (_, i) => s(`was=Job${i}`));
    expect(parseSavedSearches(many)).toHaveLength(MAX_SAVED_SEARCHES);
  });

  it('merges imported searches after the existing ones, without duplicates', () => {
    expect(mergeSavedSearches([s('was=A')], [s('was=B'), s('was=A', '2026-01-01T00:00:00Z')])).toEqual([s('was=A'), s('was=B')]);
  });
});
