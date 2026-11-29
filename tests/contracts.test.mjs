import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { compare, toolsFrom } from '../dist/contracts.mjs';

const tool = (inputSchema, outputSchema) => toolsFrom({tools: [{name: 'test', inputSchema, outputSchema}]});
const input = (properties, required = [], additionalProperties = false) =>
  ({type: 'object', properties, required, additionalProperties});
const compareSchemas = (before, after) => compare(tool(before), tool(after));

test('flags new required properties and rejected enum values with stable paths', () => {
  const baseline = input({format: {enum: ['text', 'markdown']}});
  const candidate = input({format: {enum: ['markdown']}, 'new/field': {type: 'string'}}, ['new/field']);
  const diff = compareSchemas(baseline, candidate);
  assert.equal(diff.status, 'breaking');
  assert.deepEqual(diff.changes.map(change => change.path),
    ['/inputSchema/properties/new~1field', '/inputSchema/properties/format']);
});

test('knows the direction of type widening and finite number domains', () => {
  const integers = input({n: {type: 'integer'}});
  const numbers = input({n: {type: 'number'}});
  assert.equal(compareSchemas(integers, numbers).status, 'compatible');
  assert.equal(compareSchemas(numbers, integers).status, 'breaking');
  assert.equal(compareSchemas(input({x: {type: 'boolean'}}), input({x: {enum: [true, false]}})).status, 'compatible');
  assert.equal(compareSchemas(input({x: {enum: [true, 1]}}), input({x: {enum: [1]}})).status, 'breaking');
});

test('compares the intersection of a scalar enum and its declared type', () => {
  const baseline = input({format: {type: 'string', enum: ['text', 'json', false]}});
  const equivalent = input({format: {enum: ['text', 'json']}});
  assert.equal(compareSchemas(baseline, equivalent).status, 'compatible');
  assert.equal(compareSchemas(equivalent, baseline).status, 'compatible');

  const narrowed = compareSchemas(baseline, input({format: {type: 'string', enum: ['json', null]}}));
  assert.equal(narrowed.status, 'breaking');
  assert.deepEqual(narrowed.changes.map(change => change.path), ['/inputSchema/properties/format']);

  const forbidden = input({format: {type: 'integer', enum: ['text', null]}});
  assert.equal(compareSchemas(forbidden, input({format: false})).status, 'compatible');
  assert.equal(compareSchemas(equivalent, forbidden).status, 'breaking');
  assert.equal(compareSchemas(baseline, input({format: {type: 'string', enum: ['json', {}]}})).status, 'review');
});

test('adding a typed optional field can narrow a formerly open input', () => {
  const extraField = {new: {type: 'string'}};
  assert.equal(compareSchemas(input({}, [], true), input(extraField, [], true)).status, 'breaking');
  assert.equal(compareSchemas(input({}), input(extraField)).status, 'compatible');
  assert.equal(compareSchemas(input({}, [], true), input({})).changes[0].path, '/inputSchema/additionalProperties');
});

test('treats changed nested and output schemas as review', () => {
  const pattern = input({query: {type: 'string', pattern: 'a'}});
  const result = compareSchemas(pattern, input({query: {type: 'string', pattern: 'b'}}));
  assert.equal(result.status, 'review');
  assert.equal(compareSchemas(pattern, pattern).status, 'compatible');
  assert.equal(compare(tool(input({}), input({})), tool(input({}), input({new: {type: 'string'}}))).status, 'review');
});

test('requires complete snapshots, unique tool names and declared object inputs', () => {
  assert.throws(() => toolsFrom({tools: [], nextCursor: 'next'}), /incomplete/);
  assert.throws(() => toolsFrom({jsonrpc: '2.0', result: {tools: [], resultType: 'partial'}}), /incomplete/);
  assert.throws(() => toolsFrom({tools: [{name: 'x', inputSchema: {properties: {}}}]}), /object inputSchema/);
  assert.throws(() => toolsFrom({tools: [
    {name: 'x', inputSchema: input({})}, {name: 'x', inputSchema: input({})},
  ]}), /Duplicate tool/);
});

test('released CLI prints a deterministic report and returns the expected CI codes', () => {
  const path = url => fileURLToPath(new URL(url, import.meta.url));
  const cli = path('../dist/cli.mjs');
  const baseline = path('../examples/baseline.json');
  const breaking = spawnSync(process.execPath, [cli, baseline, path('../examples/candidate.json'), '--json'], {encoding: 'utf8'});
  assert.equal(breaking.status, 1, breaking.stderr);
  assert.deepEqual(JSON.parse(breaking.stdout).changes.map(item => item.tool), ['list_notebooks', 'search_notes', 'search_notes']);
  const compatible = spawnSync(process.execPath, [cli, baseline, path('../examples/compatible.json')], {encoding: 'utf8'});
  assert.equal(compatible.status, 0, compatible.stderr);
  assert.match(compatible.stdout, /^COMPATIBLE/);
  const invalid = spawnSync(process.execPath, [cli, baseline, path('../examples/nonexistent.json')], {encoding: 'utf8'});
  assert.equal(invalid.status, 2, invalid.stderr);
});
