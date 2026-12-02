# Figure packs

Read this when an agent or a consultant has read access or small-home figures in a document
(door widths, corridor widths, turning space, a step at a door, ceiling heights, exit doors) and
wants them set against a plan, or needs to know what "not yet checked" means in an answer.

- [What a pack is](#what-a-pack-is)
- [The file](#the-file)
- [What a figure can be set against](#what-a-figure-can-be-set-against)
- [Checked, not yet checked, disputed](#checked-not-yet-checked-disputed)
- [Where a pack runs](#where-a-pack-runs)
- [What the answer says](#what-the-answer-says)
- [Grid's samples](#grids-samples)

## What a pack is

A figure pack is a plain file of figures read in one document, kept beside the plan in
`figure-packs/<pack>.json`, for every plan in that folder. Each figure is a number, the measure
it is set against, and where it was read: the document, its edition and the clause number.
Nothing else of the document goes in it: no sentence, table or picture of it. What a figure
applies to is said in the person's own words.

An agent that read a document writes the figures it found as `ai-found`. They are set against
the plan straight away, each said as "a figure from <document edition, clause>, not yet
checked". A consultant then checks the ones they rely on against the document, once, in the
pack, and every plan in the folder says who checked it. Grid writes nothing to a pack: it is the
person's file, like the [firm's standards](firm-standards.md), and they keep it in git with the
project.

A pack is not the firm's own standards: a firm's figure is its own and cites nothing, a pack's
figure is a document's and cites it. Neither is a code check in `grid_check`: a pack's figures
are measured and listed, never made findings.

## The file

```json
{
  "version": "1",
  "title": "Access figures for the Example Street flats",
  "kind": "access",
  "document": "Example Access Guide",
  "edition": "2025",
  "publisher": "Example Standards Office",
  "places": ["US"],
  "figures": [
    { "id": "door", "measure": "door_clear_width", "value": 800, "unit": "mm", "clause": "4.2",
      "appliesTo": "Every door on the way in", "readOn": "2026-12-01", "foundBy": "AI research",
      "status": "ai-found", "verifiedBy": [] },
    { "id": "corridor", "measure": "corridor_width", "value": 1.2, "unit": "m", "clause": "5.1",
      "readOn": "2026-12-01", "foundBy": "AI research",
      "status": "checked-once", "verifiedBy": [{ "by": "R. Okafor", "on": "2026-12-02" }] }
  ]
}
```

The document above is invented, as every name and figure on this page is.

| Field | What it holds |
|---|---|
| `version` | `"1"` |
| `title` | The pack's name, in the person's words |
| `kind` | `access`, or `small-home` for figures that hold only where a local authority adopted the document |
| `document`, `edition`, `publisher` | The document the figures were read in, its edition, and who publishes it (optional) |
| `places` | The countries the document is for, by name or code on Grid's list (`US`, `Spain`) |
| `adoptedIn` | The areas that adopted the document, in the person's words (`Example County`). A `small-home` pack must name at least one |
| `buildings` | The kinds of building it is for (`home`, `flats`, … as `building` in the plan); every kind when left out |
| `figures` | At most 200 |

Each figure:

| Field | What it holds |
|---|---|
| `id` | Its own short name in the pack |
| `measure` | What it is set against: one of the measures below |
| `value`, `unit` | The figure, in `m` or `mm` |
| `clause` | The clause number in that edition |
| `appliesTo` | Who or what it is about, in the person's own words (optional) |
| `uses` | For a measure about rooms: the room uses it is for (`bedroom`, `living`, …); every room when left out (a corridor width: the corridors) |
| `readOn`, `foundBy` | The day it was read, and who read it: a person, or "AI research" |
| `status`, `verifiedBy` | How far it is checked, below |

A file Grid cannot read is named in the answer with the first place it is wrong, and never
repeats its text; the other packs are read all the same. Grid reads the first 20 files by name.

## What a figure can be set against

Each is measured by the measure Grid already has for it, so a pack's figure and every other
answer read the same number.

| `measure` | Least or most | What is measured |
|---|---|---|
| `door_clear_width` | least | Each door and doorless opening's clear width past its open leaf, as `grid_measure what=access` gives it |
| `entrance_door_clear_width` | least | The same, for the entrance doors `what=access` names |
| `exit_door_clear_width` | least | The same, for every door out of the building on any floor: to outside, or into an outdoor space that leads there |
| `exit_door_height` | least | The height of each of those doors' openings, as the plan states it |
| `door_step` | most | Each door and doorless opening's sill above its floor |
| `corridor_width` | least | Each corridor at its narrowest from end to end, as `what=access` gives it |
| `turning_circle` | least | The widest circle each room's free floor holds, clear of its fixtures |
| `ceiling_height` | least | Each room's height, as `grid_measure what=room` gives it; a room whose height Grid cannot tell is named |

A number is short of a least when it is under it, and of a most when over it, by more than the
joint tolerance, as the access numbers are.

## Checked, not yet checked, disputed

The statuses are the ones Grid's own figures carry ([packages/rules](../packages/rules/README.md#what-a-figure-records)):

| `status` | Said as | `verifiedBy` |
|---|---|---|
| `ai-found` | "a figure from …, not yet checked" | empty |
| `human-entered` | "a figure from …, not yet checked" | empty |
| `checked-once` | "a figure from …, checked by <name> on <day>" | one named person |
| `checked-twice` | the same, naming both | two different people |
| `disputed` | "a figure from …, disputed", and never set against the plan | any |

To check a figure, a person opens the document at the clause and confirms three things: the
clause is there in that edition, the figure is the one stated, and the measure means what the
pack says. Then they add themselves and the day to `verifiedBy` and set `status` to
`checked-once`. A pack that gives a checked status with nobody listed, `checked-twice` by one
person, an unchecked status with someone listed, or an AI in `verifiedBy` is refused and says
why. An AI never checks a figure.

## Where a pack runs

- **The place.** A pack runs only on a plan whose `site.country` is one of its `places`. A plan
  that states no place gets no pack, as it gets no code figure, and the answer says why.
- **Where adopted.** A pack with `adoptedIn` runs only where the plan's address
  (`site.address`, `grid_set_plan address`) names one of those areas, as whole words. Grid never
  looks an address up: an address that names none, or no address, and the pack does not run, and
  the answer names the areas it holds in. Every line of a pack that runs says the area.
- **The building.** A pack with `buildings` runs only on a plan of one of those kinds, or one that
  states none.

## What the answer says

`grid_measure what=figures` (`grid measure figures` on the command line) reads every pack beside
the plan and answers, under the general-guidance label:

```text
Figures from packs, set against the plan as numbers, and not a finding about any part or the plan.
Pack "access", "Access figures for the Example Street flats": Example Access Guide 2025, for the United States.
  door clear width at least 0.80 m, a figure from Example Access Guide 2025, clause 4.2, not yet checked: 7 doors and doorless openings measured, 1 under it: door "door-bath" 0.65 m.
  corridor width at least 1.20 m, a figure from Example Access Guide 2025, clause 5.1, checked by R. Okafor on 2026-12-02: 1 corridor measured, none under it.
1 figure is not yet checked and 1 is checked by a named person. Rely only on a checked one; a consultant checks a figure once, in its pack, for every plan in the folder.
```

Each figure lists the parts short of it, ten at most in the text; the data holds every part
measured. The data (`answer`) gives each pack (`pack`, `file`, `document`, `edition`, `places`,
`adoptedIn`, `runs`, `why`, `area`) and each figure (`measure`, `bound`, `value`, `clause`,
`citation`, `status`, `checked`, `verifiedBy`, `label`, `applied`, `measured`, `short`, `parts`
with `kind`, `id`, `floor`, `measured` and `short`), the files it could not read (`problems`) and
the counts (`unchecked`, `checked`, `samples`, `disputed`). No line says a part or the plan meets
a rule.

## Grid's samples

Grid holds two sample packs, `sample-access` and `sample-small-home`, to show what a pack does
and to start one from. Their figures are invented, round numbers Grid chose, read in no
document: they cite none, are never checked, and every line says so ("an invented sample
figure … from no document and never to be relied on"). `grid_measure what=figures
name=sample-access` sets one against the plan instead of the packs beside it. The access sample
runs anywhere; the small-home sample is adopted only in an invented `Sampleton`, so it runs only
where the plan's address names it. No figure from any code or standard is kept in Grid.
