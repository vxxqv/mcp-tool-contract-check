export type JsonObject = Record<string, unknown>;
export type Tool = {name: string; input: JsonObject; output?: JsonObject};
type Scalar = string | boolean | number | null;
type Kind = 'any' | 'never' | 'string' | 'boolean' | 'null' | 'integer' | 'number';
type Field = {kind: Kind; values?: Scalar[]};
type Input = {fields: Map<string, Field>; required: Set<string>; open: boolean};

export type Change = {
  level: 'breaking' | 'review' | 'compatible';
  tool: string;
  path: string;
  reason: string;
};

export type Report = {
  format: 'mcp-tool-contract-check-v1';
  status: 'compatible' | 'breaking' | 'review';
  baselineTools: number;
  candidateTools: number;
  changes: Change[];
};

const annotations = ['title', 'description', '$comment', 'examples', 'default', 'deprecated', 'readOnly', 'writeOnly'];
const any: Field = {kind: 'any'};
const never: Field = {kind: 'never'};

function isObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function keysAllowed(schema: JsonObject, keys: string[]): boolean {
  return Object.keys(schema).every(key => keys.includes(key) || annotations.includes(key));
}

export function toolsFrom(value: unknown): Map<string, Tool> {
  if (!isObject(value)) throw new Error('Expected an object with a tools list');
  const body = value.jsonrpc === '2.0' ? value.result : value;
  if (!isObject(body) || !Array.isArray(body.tools)) throw new Error('Expected a tools array in the capture');
  if ((body.nextCursor !== undefined && body.nextCursor !== null && body.nextCursor !== '') ||
      (body.resultType !== undefined && body.resultType !== 'complete')) {
    throw new Error('Capture is incomplete. Compare a full tools list with all pages combined.');
  }
  const result = new Map<string, Tool>();
  for (const item of body.tools) {
    if (!isObject(item) || typeof item.name !== 'string' || !/^[A-Za-z0-9_.-]{1,128}$/.test(item.name)) {
      throw new Error('Each tool needs a name of up to 128 letters, digits, periods, underscores or hyphens');
    }
    if (result.has(item.name)) throw new Error('Duplicate tool: ' + item.name);
    if (!isObject(item.inputSchema) || item.inputSchema.type !== 'object') {
      throw new Error(item.name + ' requires an object inputSchema with type "object"');
    }
    if (item.outputSchema !== undefined && !isObject(item.outputSchema)) {
      throw new Error(item.name + ' has an invalid outputSchema');
    }
    result.set(item.name, {name: item.name, input: item.inputSchema, output: item.outputSchema});
  }
  return result;
}

function isScalar(value: unknown): value is Scalar {
  return value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isSafeInteger(value);
}

function accepts(field: Field, value: Scalar): boolean {
  if (field.kind === 'never') return false;
  if (field.values) return field.values.includes(value);
  switch (field.kind) {
    case 'any': return true;
    case 'integer': return typeof value === 'number' && Number.isInteger(value);
    case 'null': return value === null;
    default: return typeof value === field.kind;
  }
}

function parseField(schema: unknown): Field | undefined {
  if (schema === true) return any;
  if (schema === false) return never;
  if (!isObject(schema) || !keysAllowed(schema, ['type', 'enum'])) return undefined;
  const kind = schema.type ?? 'any';
  if (kind !== 'any' && kind !== 'string' && kind !== 'boolean' &&
      kind !== 'null' && kind !== 'integer' && kind !== 'number') return undefined;
  if (schema.type === 'any' || schema.type === null) return undefined;
  const field: Field = {kind};
  if (schema.enum === undefined) return field;
  if (!Array.isArray(schema.enum) || !schema.enum.length || !schema.enum.every(isScalar)) return undefined;
  const values = schema.enum.filter(value => accepts(field, value));
  return values.length ? {kind, values} : never;
}

function flatInput(schema: JsonObject): Input | undefined {
  if (!keysAllowed(schema, ['type', 'properties', 'required', 'additionalProperties'])) return undefined;
  const properties = schema.properties === undefined ? {} : schema.properties;
  const required = schema.required === undefined ? [] : schema.required;
  const extra = schema.additionalProperties === undefined ? true : schema.additionalProperties;
  if (!isObject(properties) || !Array.isArray(required) || typeof extra !== 'boolean') return undefined;
  const fields = new Map<string, Field>();
  for (const [name, shape] of Object.entries(properties)) {
    const field = parseField(shape);
    if (!field) return undefined;
    fields.set(name, field);
  }
  if (!required.every((key): key is string => typeof key === 'string' && fields.has(key) && fields.get(key)!.kind !== 'never')) {
    return undefined;
  }
  return {fields, required: new Set(required), open: extra};
}

function preserves(base: Field, next: Field): boolean {
  if (base.kind === 'never') return true;
  if (base.values) return base.values.every(value => accepts(next, value));
  if (base.kind === 'boolean') return [false, true].every(value => accepts(next, value));
  if (base.kind === 'null') return accepts(next, null);
  if (next.values) return false;
  return next.kind === 'any' || base.kind === next.kind || (base.kind === 'integer' && next.kind === 'number');
}

function sortedJSON(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(sortedJSON).join(',') + ']';
  if (isObject(value)) {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + sortedJSON(value[key])).join(',') + '}';
  }
  return JSON.stringify(value) ?? 'undefined';
}

function pointer(property: string): string {
  return '/inputSchema/properties/' + property.replaceAll('~', '~0').replaceAll('/', '~1');
}

function compareInput(base: Tool, next: Tool): Change[] {
  if (sortedJSON(base.input) === sortedJSON(next.input)) return [];
  const old = flatInput(base.input);
  const candidate = flatInput(next.input);
  if (!old || !candidate) {
    return [{tool: base.name, level: 'review', path: '/inputSchema', reason: 'Changed schema uses constraints outside the supported flat subset.'}];
  }
  const changes: Change[] = [];
  const breaking = (path: string, reason: string) => changes.push({tool: base.name, level: 'breaking', path, reason});
  for (const property of [...candidate.required].sort()) {
    if (!old.required.has(property)) breaking(pointer(property), 'Previously optional or absent property is now required.');
  }
  if (old.open && !candidate.open) {
    breaking('/inputSchema/additionalProperties', 'Previously accepted additional properties are now rejected.');
  }
  const properties = new Set([...old.fields.keys(), ...candidate.fields.keys()]);
  for (const property of [...properties].sort()) {
    const before = old.fields.get(property) ?? (old.open ? any : never);
    const after = candidate.fields.get(property) ?? (candidate.open ? any : never);
    if (!preserves(before, after)) breaking(pointer(property), 'The candidate rejects values accepted by the baseline.');
  }
  return changes;
}

export function compare(base: Map<string, Tool>, next: Map<string, Tool>): Report {
  const changes: Change[] = [];
  for (const name of [...new Set([...base.keys(), ...next.keys()])].sort()) {
    const old = base.get(name);
    const candidate = next.get(name);
    if (!old) {
      changes.push({tool: name, level: 'compatible', path: '/tools', reason: 'Tool added.'});
      continue;
    }
    if (!candidate) {
      changes.push({tool: name, level: 'breaking', path: '/tools', reason: 'Tool removed.'});
      continue;
    }
    changes.push(...compareInput(old, candidate));
    if (sortedJSON(old.output) !== sortedJSON(candidate.output)) {
      changes.push({tool: name, level: 'review', path: '/outputSchema', reason: 'Output contract changed. Check consumers that read the result.'});
    }
  }
  return {
    format: 'mcp-tool-contract-check-v1',
    status: changes.some(change => change.level === 'breaking') ? 'breaking'
      : changes.some(change => change.level === 'review') ? 'review' : 'compatible',
    baselineTools: base.size,
    candidateTools: next.size,
    changes,
  };
}
