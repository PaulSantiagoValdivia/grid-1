# 2026-12-01: colour by a fact in your own colours (VEW-99)

## For people

- A plan picture coloured by a fact (a lot's status, a department) can use the colours you choose for each value, such as available green, reserved amber and sold red, and the key says so in your words (VEW-99).

## For agents

- `grid_view` kind plan takes `colours`, an object from each value of the fact named in `colour` to a colour (a name or a hex code). The picture and its key use them; a value left out keeps Grid's own colour and the answer names it. `colours` without `colour` set to a fact is refused. No new code in the record.
