import { describe, expect, it } from 'vitest';
import { productSearch, searchWords } from '../../../src/domain/search.ts';

function build(query: string) {
  const params: string[] = [];
  const search = productSearch(query, { scope: 'p.is_active', codes: ['p.sku'] }, (value) => {
    params.push(value);
    return `$${String(params.length)}`;
  });
  return { sql: `${search.ctes} ${search.join} ${search.rank}`, params };
}

describe('searchWords', () => {
  it.each([
    ['  nutella   Pechenye ', [['nutella'], ['pechenye']]],
    ['гўшт', [['гўшт', 'gosht']]],
    ["go'sht", [['gosht']]],
    ['мёд', [['мед', 'myod']]],
    ['cola 1.5l', [['cola'], ['1,5'], ['l']]],
    ['500g', [['500'], ['g']]],
    ['coca - (cola),', [['coca'], ['cola']]],
    ['50%', [['50%']]],
    ['a_b', [['a_b']]],
    ['%', [['%']]],
    ["''", []],
  ])('%j', (query, words) => {
    expect(searchWords(query)).toEqual(words);
  });

  it('looks at no more than 8 words', () => {
    expect(searchWords('a b c d e f g h i j')).toHaveLength(8);
  });
});

describe('productSearch', () => {
  it('refers to every parameter it adds', () => {
    for (const query of ["''", 'гўшт', "a ' b", '%', 'cola 1.5l']) {
      const { sql, params } = build(query);
      params.forEach((_, i) => expect(sql, query).toContain(`$${String(i + 1)}`));
    }
  });

  it('matches signs literally', () => {
    const { params } = build('50%_a\\b');
    expect(params).toContain('%50\\%\\_a\\\\b%');
  });
});
