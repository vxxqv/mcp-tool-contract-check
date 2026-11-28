# MCP Tool Contract Check

[![CI](https://github.com/vxxqv/mcp-tool-contract-check/actions/workflows/ci.yml/badge.svg)](https://github.com/vxxqv/mcp-tool-contract-check/actions/workflows/ci.yml)

**Check whether yesterday's MCP clients can still use today's tool list.** Compare two saved `tools/list` snapshots in CI. Catch removed tools, newly required arguments and narrowed accepted values, without connecting to a server.

## Try the example

Download and extract the [latest release](https://github.com/vxxqv/mcp-tool-contract-check/releases/latest). With Node 22 or newer, run this from the extracted directory.

```sh
node cli.mjs examples/baseline.json examples/candidate.json
```

```text
BREAKING · 2 baseline tools, 1 candidate tools
BREAKING list_notebooks "/tools": Tool removed.
BREAKING search_notes "/inputSchema/properties/workspace": Previously optional or absent property is now required.
BREAKING search_notes "/inputSchema/properties/format": The candidate rejects values accepted by the baseline.
```

Compare against `examples/compatible.json` to see the same interface extended
without rejecting existing inputs. Add `--json` for machine-readable output
or `--fail-on-review` to require review of changed output or complex schemas.

### Build from source

```sh
npm ci
npm test
node dist/cli.mjs examples/baseline.json examples/compatible.json
```

[Supported contracts](docs/format.md) · [CI integration](docs/ci.md) · [Changelog](CHANGELOG.md) · [MIT license](LICENSE)

If your tool list needs a schema shape that the current checker marks for review, share a minimal example in [Issues](https://github.com/vxxqv/mcp-tool-contract-check/issues).
