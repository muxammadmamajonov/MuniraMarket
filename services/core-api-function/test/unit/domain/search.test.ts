import { describe, expect, it } from 'vitest';
import { escapeLike, searchCondition } from '../../../src/domain/search.ts';

function build(query: string) {
  const params: string[] = [];
  const sql = searchCondition(query, ['p.name_uz', 'p.sku'], (value) => {
    params.push(value);
    return `$${String(params.length)}`;
  });
  return { sql, params };
}

describe('searchCondition', () => {
  it('needs every word, in any order, each in some column', () => {
    const { sql, params } = build('  nutella   pechenye ');
    expect(sql.split(' AND ')).toHaveLength(2);
    expect(params).toContain('%nutella%');
    expect(params).toContain('%pechenye%');
  });

  it('also compares the Uzbek name without apostrophes and in Latin letters', () => {
    expect(build('гўшт').params).toContain('%gosht%');
    expect(build("go'sht").params).toContain('%gosht%');
  });

  it('refers to every parameter it adds, even for a word of apostrophes only', () => {
    for (const query of ["''", 'гўшт', "a ' b"]) {
      const { sql, params } = build(query);
      params.forEach((_, i) => expect(sql, query).toContain(`$${String(i + 1)}`));
    }
  });

  it('looks at no more than 8 words', () => {
    expect(build('a b c d e f g h i j').sql.split(' AND ')).toHaveLength(8);
  });

  it('matches %, _ and backslash literally', () => {
    expect(escapeLike('50%_a\\b')).toBe('50\\%\\_a\\\\b');
  });
});
