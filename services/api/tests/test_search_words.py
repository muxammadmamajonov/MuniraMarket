"""Splitting a search query into words (the SQL side is in ``test_catalog_integration``)."""

import pytest

from app.repositories.catalog import MAX_SEARCH_WORDS, search_words


@pytest.mark.parametrize(
    ("query", "words"),
    [
        ("  Olma  ", [["olma"]]),
        ("olma, nok!", [["olma"], ["nok"]]),
        ("яблоко", [["яблоко", "yabloko"]]),
        ("O\u02bbzbek", [["ozbek"]]),
        ("1.5l", [["1,5"], ["l"]]),
        ("0,5", [["0,5"]]),
        ("500g", [["500"], ["g"]]),
        ("a_b", [["a_b"]]),
        ("%%", [["%%"]]),
        ("   ", []),
    ],
)
def test_search_words(query: str, words: list[list[str]]) -> None:
    assert search_words(query) == words


def test_only_the_first_words_count() -> None:
    assert len(search_words("a " * 20)) == MAX_SEARCH_WORDS
