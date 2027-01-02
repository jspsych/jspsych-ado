# Security Policy

## Supported versions

`jspsych-ado` is pre-1.0; security fixes land on `main` and in the latest published release.

## Reporting a vulnerability

Please **do not** open a public issue for a security vulnerability. Report it privately, as
[jsPsych's security policy](https://github.com/jspsych/jsPsych/blob/main/SECURITY.md#reporting-a-vulnerability) describes,
and say that it is about `jspsych-ado`.

For non-sensitive bugs, use the [issue tracker](https://github.com/jspsych/jspsych-ado/issues).

## Scope notes

This library runs in the participant's browser; there is no server component. It ships a copy of
[stanli](https://github.com/seantalts/stanli) in `core/stanli/`: a Stan compiler in JavaScript and a sampler in
WebAssembly. `node scripts/stanli.mjs` checks that the copy is a published release plus the patch in that folder.
