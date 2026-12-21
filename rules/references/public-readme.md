## Public README

This standard covers the README of a public repository. A repository's own
guidance wins where it differs.

Open in this order:

1. One plain sentence that says what the project is. Leave out terms the reader
   has not met yet.
2. One working example or demo: a command with its output, a short code sample or a
   screenshot. Run it before publishing it.
3. "Good fit" and "Not a fit", each a short list. Name real reasons to choose
   something else, such as an unsupported platform, a missing feature or a simpler
   tool that is enough.

Keep the README near 1,200 words. Move long reference catalogs and setup matrices
into `docs/` and link to them. When a check compares a catalog with the source, point
it at the new location in the same change.

Name the links at the top after what the reader wants to do, such as "Install" or
"Choose a plugin", not after the files they open. Keep the Development section to a
few lines that point to `CONTRIBUTING.md`, which holds the build, test and check
commands.

Show at most one benchmark chart and one compact table. State the date, the versions
measured and how each tool was called. For units, the order of competitors and how to
state a loss, follow § Writing and its procedure.

Use a light and a dark banner of the same size and layout, with alt text that says
what the banner says. A package registry may not resolve a relative path in a
`<source srcset>`, so use an absolute URL there when the README is also published to
one, and check the rendered page.

End with the sections that apply: Sponsoring, Security, Code of Conduct and
Third-Party. Leave out a section with nothing behind it.

A new repository puts its main guide in `docs/guide.md` and its bug report form in
`.github/ISSUE_TEMPLATE/bug.yml`. An existing repository keeps its paths and file
names, so links from other sites still work. When a README section moves, keep its
heading with a link to the new location where others may link to it.
