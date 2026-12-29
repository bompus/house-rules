# house-rules repository guidance

This file adds to your own rules for work on this repository. The checks are
in CONTRIBUTING.md's Setup section; run all of them before landing.

## Landing

The maintainer lands pull requests; contributors' commits keep their author (see CONTRIBUTING.md).

When you land for the maintainer, open a pull request for the record. Once its checks pass and the review of its exact
head is clean, fast-forward `main` to that head and delete the branch, with the maintainer's landing script where there
is one. When that script refuses, fix the cause; do not push around it.

The script here is
`HR_PUSH_LANDED=bompus/house-rules bash skills/hr-pr-followup/scripts/merge-pr.sh bompus/house-rules#<n>`.
After the pull request review gate and the `check` gate pass, it fast-forwards `main` to the
reviewed head with a push, deletes the branch and verifies the landing. When a
private review App reviews these pull requests, export `HR_PRIVATE_REVIEWER` (and
`HR_ADVISORY_CHECKS` for checks that only observe) first: without them the gate
does not know the App and does not wait for it. That
push puts the task's changes straight into `main`, so the core rules' local
review of those changes comes first, before the pull request opens. Do not push to `main` by hand:
a hand-written check-then-push sequence can push past a refusal in a shell that ignores `set -e`.

GitHub's merge buttons and any command that merges through GitHub (`gh pr merge`, the merge API) are off limits, because
they write the account's profile name into the public history.

Commits you write on the maintainer's behalf, on any branch, carry `bompus <bompus@users.noreply.github.com>` as author
and committer, because the push keeps them as they are. Set it per commit with
`git -c user.name=bompus -c user.email=bompus@users.noreply.github.com commit`. To land an outside contributor's pull
request, rebase it onto `main` with that committer identity and push the result to its branch. If you cannot push there,
close the pull request with a comment naming the landing commit.

## Releases

`CHANGELOG.md` says what is different for users since the last release. A change they will notice gets an entry under
`Unreleased` in the same commit, or changes the entry it belongs to. Before the first release, the changelog only lists
what the project does, under `### Added`, and a fix or a speed-up gets no entry.

Write an entry as a short, plain-language, user-facing one-line bullet under `### Added`, `### Changed`, `### Fixed` or
`### Removed`. Omit internal implementation
dumps, file or function inventories, transient benchmark prose and
multi-sentence paragraphs, while keeping breaking changes, upgrade steps and
required user actions clear. Land independently verified changes through the
normal landing path; landing a pull request does not require a tag or release.
Changelog entries describe completed changes. Keep unfinished work in the
task plan rather than the changelog.

Publishing, tagging and announcing wait for the maintainer's go.

Before a release or public announcement, follow the full release procedure in
[`rules/references/release-batching.md`](rules/references/release-batching.md).

When the batch is ready, first run the full public-materials audit and the
changelog audit in that reference against the release candidate, covering every
material it lists. Land every correction on `main` before the tag, the npm publish, the GitHub
release or the announcement. Then prepare one release commit that moves all
`Unreleased` entries into a dated version section. Choose the semantic version for the
combined changes, including any breaking change. Keep `package.json` `version`
equal to the changelog version. Follow [docs/npm-release.md](docs/npm-release.md)
for the npm publication. Once that commit and every included change are
verified on `main`, tag the release commit `v<version>`, push the tag with git so that
local hooks see it, and publish notes containing that version's complete changelog entry:
`gh release create v<version> --verify-tag --title v<version> --notes-file <entry>`.

The installers follow the default branch, so batching tags does not defer
updates for those consumers. Existing tags and release assets stay unchanged.

## Public repository

Write nothing that names a private project, private repository, local path, home directory, customer data or credential.
