# Releasing

Pushing a `vX.Y.Z` tag publishes the package to npm
([`.github/workflows/release.yml`](.github/workflows/release.yml)), if all checks pass and the tag
matches `package.json`. A version with a dash, such as `v0.4.0-rc.0`, is published under the npm tag
`next`, so `npm install jspsych-ado` keeps installing the last full release.

## One-time setup

On npmjs.com, open the package's settings and add a trusted publisher: GitHub Actions, organization
`jspsych`, repository `jspsych-ado`, workflow `release.yml`, allowed to run `npm publish`. No token is
needed. Do this at most two days before the first release, because an unused configuration
[expires](https://docs.npmjs.com/trusted-publishers).

## Cut a release

1. `npm version X.Y.Z --no-git-tag-version` changes `package.json`; skip it if the version is already there.
   Write the same version in the README's addresses, `src/preload.js` and
   `demos/delay_discounting_tutorial/index.html`: a test fails until they agree.
2. In [`CHANGELOG.md`](CHANGELOG.md), put the version and today's date in the heading, take out the sentences about
   what is on npm or on the website already, and add the version's link at the end of the file.
3. Run `npm run check`, commit, and `git tag vX.Y.Z`.
4. `git push origin main && git push origin vX.Y.Z`, then watch **Actions**. If a check fails, nothing is published.
   Pushed together, the tag would start a release even if `main` is refused. The website changes when npm has the new
   version, because its examples load it from there. If that takes more than an hour, run the failed job again.
5. `gh release create vX.Y.Z --verify-tag`, with the version's text from the changelog.

Before 1.0, a new minor version may contain breaking changes; a new patch version does not. It gives saved runs the same
questions (a test compares them), and leaves `core/stanli/` as it is, because with esbuild or Rollup people copied it.
