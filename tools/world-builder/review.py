"""Apply explicit reviewer decisions and export a City edits overlay."""

from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Literal

from frontage import Suggestion

Decision = Literal['accepted', 'rejected']
ReviewStatus = Literal['pending', 'accepted', 'rejected']


@dataclass(frozen=True)
class ReviewedSuggestion:
    suggestion: Suggestion
    status: ReviewStatus


def review_suggestions(
    suggestions: Iterable[Suggestion], decisions: Mapping[str, Decision],
) -> tuple[ReviewedSuggestion, ...]:
    """Return review rows. Missing decisions leave the corresponding proposals pending."""
    ordered = tuple(suggestions)
    ids = {suggestion.id for suggestion in ordered}
    if len(ids) != len(ordered):
        raise ValueError('duplicate suggestion ids')
    unknown = decisions.keys() - ids
    if unknown:
        raise ValueError(f'unknown suggestion ids: {sorted(unknown)}')
    if any(decision not in ('accepted', 'rejected') for decision in decisions.values()):
        raise ValueError('decisions must be accepted or rejected')
    return tuple(
        ReviewedSuggestion(suggestion, decisions.get(suggestion.id, 'pending'))
        for suggestion in ordered
    )


def export_accepted(
    suggestions: Iterable[Suggestion],
    decisions: Mapping[str, Decision],
    *,
    taken_edit_ids: Iterable[str] = (),
    world_hash: str | None = None,
) -> dict:
    """Build a standalone v1 City edit document. Reserve ids before merging overlays."""
    review = review_suggestions(suggestions, decisions)
    taken = set(taken_edit_ids)
    added = []
    number = 1
    accepted = sorted(
        (row.suggestion for row in review if row.status == 'accepted'),
        key=lambda suggestion: suggestion.id,
    )
    for suggestion in accepted:
        while f'edit/{number}' in taken:
            number += 1
        added.append(suggestion.added_row(f'edit/{number}'))
        number += 1
    document = {'format': 'bell-okhtyrka.edits', 'version': 1}
    if world_hash is not None:
        document['base'] = {'worldHash': world_hash}
    document.update(buildings=[], added=added, fences=[], trees=[])
    return document
