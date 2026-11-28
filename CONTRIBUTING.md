# Contributing

Use Node.js 22 or newer and npm. Run `npm ci && npm test` from the repository root before
submitting a change. If you are reporting a bug, check open issues first and
attach two saved tool lists with irrelevant metadata removed.

For a behavior change, include a test that fails on the baseline and passes with
your change. If you change an input shape, CLI flag or exit code, update the
[format guide](docs/format.md) and example. Add a short description of how you
verified the change in your pull request.
