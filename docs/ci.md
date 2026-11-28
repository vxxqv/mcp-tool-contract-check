# Run the contract check in CI

Commit a scrubbed baseline tool manifest in a consumer or server repository.
Have the build export the candidate manifest using the same settings.
The checker only reads these two files.

```sh
node cli.mjs fixtures/tools-baseline.json build/tools-candidate.json --json --fail-on-review > mcp-contract.json
```

Exit 0 means the CLI found no breaking constraint in its supported subset.
Exit 1 indicates a breaking change or, with `--fail-on-review`, a review finding.
Exit 2 indicates an invalid capture, an unreadable file or a CLI argument error.
Retain the JSON report to see the affected tools and field paths.
