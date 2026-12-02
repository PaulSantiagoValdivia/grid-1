# VEW-99: colour by a fact in the person's own colours

## Outcome

A person who asks `grid_view` to colour a floor by a fact (a lot's status, a department) can say
which colour each value is drawn in: available green, reserved amber, sold red. The drawing and
its key use those colours, in the words the person gave the values, so a reserved lot is no longer
drawn in a green that reads as open. A value they leave out keeps Grid's own colour, and the answer
says which.

## Design

- `packages/cli/src/mcp/colourMap.ts`: the `colours` argument (value to colour, a name or hex code),
  its reading, and the line the answer gives about it. Values match in any letter case.
- `readTools.ts`: registration of `colours` on `grid_view` for a plan, and `paintOf` taking the map
  in place of the automatic colour of a value it names. A value with a colour of the person's is
  always in the key, even past the automatic palette.
- `colours` without a fact in `colour` is refused with how to say it.
- Decision: the palette is passed per call, not stored in the plan, because a stored palette needs
  a new convention in the plan schema. The same `colours` argument gives the same drawing on every redraw.

## Done

- `packages/cli/src/mcp/__tests__/colourBy.test.ts`: values drawn and keyed in the colours given,
  a value left out keeps its own, a hex code works, a bad colour and `colours` alone are refused.
- Typecheck, lint, build; own-words, tolerances and contract tests.
