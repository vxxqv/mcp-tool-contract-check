import {readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {compare, toolsFrom} from './contracts.mjs';

const help = 'Usage: node cli.mjs BASELINE.json CANDIDATE.json [--json] [--fail-on-review]';

function read(path: string) {
  try {
    return toolsFrom(JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')));
  } catch (cause) {
    throw new Error(path + ': ' + (cause instanceof Error ? cause.message : String(cause)));
  }
}

function main(args: string[]): number {
  const {values, positionals} = parseArgs({args, allowPositionals: true, options: {
    help: {type: 'boolean', short: 'h'},
    json: {type: 'boolean'},
    'fail-on-review': {type: 'boolean'},
  }});
  if (values.help) {
    console.log(help);
    return 0;
  }
  if (positionals.length !== 2) throw new Error(help);
  const report = compare(read(positionals[0]), read(positionals[1]));
  if (values.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(report.status.toUpperCase() + ' · ' + report.baselineTools + ' baseline tools, ' + report.candidateTools + ' candidate tools');
    for (const change of report.changes) {
      console.log(change.level.toUpperCase() + ' ' + change.tool + ' ' + JSON.stringify(change.path) + ': ' + change.reason);
    }
  }
  return report.status === 'breaking' || (values['fail-on-review'] && report.status === 'review') ? 1 : 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (cause) {
  console.error(cause instanceof Error ? cause.message : String(cause));
  process.exitCode = 2;
}
