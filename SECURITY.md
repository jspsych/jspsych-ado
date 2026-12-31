# Security Policy

## Supported versions

`jspsych-ado` is pre-1.0; security fixes land on `main` and in the latest published release.

## Reporting a vulnerability

Please **do not** open a public issue for a security vulnerability.

Instead, report it privately via GitHub's [private vulnerability reporting](https://github.com/jspsych/jspsych-ado/security/advisories/new) (the **Security → Report a vulnerability** tab on this repository). We will acknowledge your report and work with you on a fix and coordinated disclosure.

For non-sensitive bugs, use the [issue tracker](https://github.com/jspsych/jspsych-ado/issues).

## Scope notes

This library runs in the participant's browser; there is no server component. It ships a copy of
[stanli](https://github.com/seantalts/stanli) in `core/stanli/`: a Stan compiler in JavaScript and a sampler in
WebAssembly. `node scripts/stanli.mjs` checks that the copy is a published release plus the patch in that folder.
