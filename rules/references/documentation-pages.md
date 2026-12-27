## Documentation pages

This standard covers the pages in a project's `docs/` that readers use. Plans, research and decision
records kept there are not such pages, and the README has its own standard, the `public-readme`
modifier. A repository's own guidance wins where it differs.

**Pages.** `docs/README.md` is the overview: it lists every page, grouped by what the reader wants
to do, in reading order. The groups are, in this order: start here, use it, set it up further,
compare and decide. A project needs at least:

- a first-steps page that ends with something the reader has seen work;
- a troubleshooting page, with the exact message or symptom as each heading;
- a reference for settings, commands or the API.

Give each page one topic. A page that covers several becomes one page per topic; the old file stays,
with its old headings linking to the new places. A small project keeps all of this in its README.

**A page.** One `#` title, then one sentence that says what the page is for. Put the common case
first and the exceptions after it. A step shows its command and what the reader should see. Write
plain Markdown with relative links, so that GitHub, an editor and a site generator all show it. A site
also serves each page as Markdown, for coding agents.

**Tables.** Use one to compare or look up; explain in text.

- Five columns at most, or eight when all of them are numbers. With more, split by topic, or turn
  the table so that the products are the rows.
- One value in a cell, short enough for one line. Put the unit in the heading when all values share
  it.
- Say which way is better with an arrow (↑ higher, ↓ lower), also in a table of many measurements.
  It goes in the heading, or in the row's name when each row is a measurement.
- One plain number in each cell of a measurement. A range, a bound such as "< 1 ms" or a second unit
  cannot be ranked; put ranges in a table of their own.
- A sentence longer than a line belongs in a table of two or three columns, or in text.

For the order of competitors and their names, follow § Writing and its procedure.

**Charts.** One chart answers one question, which its title states. The project has one color,
everything else is gray, and red is only for failure. Label each bar with its value. Leave out a
chart that repeats the table beside it. Keep a chart short enough to see whole on a laptop screen.
Ship a dark and a light version with the same alt text, which says what the chart shows, not that it
is a chart. Units and scales follow § Writing.

**Figures.** Every figure has a source in the repository and a date. A figure that stands in two
places is checked by a script, or stands in one.

**Before it lands.** Follow every link, and run every command that the change touches. When the
project shows its docs as a site, look at the page there at 390 pixels and at 1280 or wider, in dark
and light: the page itself never scrolls sideways, a wide table scrolls inside its own frame, and no
word breaks in a narrow column.
