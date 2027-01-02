# Releasing

Pushing a `vX.Y.Z` tag publishes the package to npm
([`.github/workflows/release.yml`](.github/workflows/release.yml)), if all checks pass and the tag
matches `package.json`. A version with a dash, such as `v0.4.0-rc.0`, is published under the npm tag
`next`, so `npm install jspsych-ado` keeps installing the last full release.

## Who can publish

Everybody with write access to this repository, by pushing a tag: since 0.5.1, `release.yml` is the package's
[trusted publisher](https://docs.npmjs.com/trusted-publishers) on npm, and no token is needed.

It has to be set up again if the repository or `release.yml` gets another name, or the repository another owner:

1. Correct `repository.url` in `package.json`, because npm compares it with the repository.
2. An owner of the npm package (`npm owner ls jspsych-ado`) opens its settings on npmjs.com, deletes the trusted
   publisher, and adds GitHub Actions with the new names. The old ones are organization `jspsych`, repository
   `jspsych-ado`, and workflow `release.yml`. Allow `npm publish`.
3. Release within two days, because a trusted publisher that was never used expires.

Without it, a release stops with `ENEEDAUTH` and publishes nothing. Set it up and run the failed job again.

## Cut a release

1. `npm version X.Y.Z --no-git-tag-version` changes `package.json`; skip it if the version is already there.
   Write the same version in the README's addresses, `src/preload.js` and
   `demos/delay_discounting_tutorial/index.html`: a test fails until they agree.
2. In [`CHANGELOG.md`](CHANGELOG.md), put the version and today's date in the heading, take out the sentences about
   what is on npm or on the website already, and add the version's link at the end of the file.
3. Run `npm run check`, commit, and `git tag vX.Y.Z`.
4. `git push origin main && git push origin vX.Y.Z`, then watch **Actions**. Pushed together, the tag would start a
   release even if `main` is refused. If a check fails, nothing is published: delete the tag with
   `git push --delete origin vX.Y.Z` and `git tag -d vX.Y.Z`, correct the mistake, and go on with step 3. The website
   changes when npm has the new version, because its examples load it from there. If that takes more than an hour, run
   the failed job again.
5. `gh release create vX.Y.Z --verify-tag`, with the version's text from the changelog. Join the lines of each
   paragraph first, because GitHub shows every line break.

Before 1.0, a new minor version may contain breaking changes; a new patch version does not. It gives saved runs the same
questions (a test compares them), and leaves `core/stanli/` as it is, because with esbuild or Rollup people copied it.
