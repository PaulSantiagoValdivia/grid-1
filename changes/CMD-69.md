# 2026-11-30: a room given another use with the rooms and doors that serve only it (CMD-69)

## For people

- A room can be made something else in one change, with the rooms that serve it: "make the two
  studios one lounge" knocks the second studio into the first, and the ensuites are kept, given
  a use of their own or knocked in too. A door that came with a room knocked in, into a room the
  lounge already has a door to, is taken out, and so are the fixtures of a room knocked in of
  another use; each is named. The answer gives the beds, the bathrooms, the beds per bathroom
  and the floor per bed before and after (CMD-69).

## For agents

- `grid_rename_room` takes `with` (rooms knocked in first, in order, as `grid_merge_rooms`
  knocks one in), `ensuites` (`keep`, the default, or `merge`), `ensuite_use`, `doors` (`one`,
  the default, or `keep`) and `type` (the room's type fact). Any change of use now names the
  rooms that serve only the room (a room used as a bathroom, toilet, store or utility room whose
  every door opens into it or a room knocked in), and answers with a line of the beds,
  bathrooms, beds per bathroom and net floor per bed before and after, and `converted`:
  `merged`, `ensuites` (`rooms`, `became`), `doorsRemoved`, `fixturesRemoved` and `figures`
  (`before`, `after`). With rooms knocked in, `items` defaults to taking out the fixtures of a
  room knocked in of another use; `keep` keeps them. A rename with no new use and none of the new
  arguments answers as before. Refused, with nothing written: the room in its own `with`,
  `ensuite_use` with `ensuites merge`, and `ensuites merge` or `ensuite_use` where no room serves
  only it. No new code in the record.
