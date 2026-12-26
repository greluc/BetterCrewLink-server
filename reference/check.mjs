import { readFileSync } from 'node:fs';
import process from 'node:process';
import { checkReport, profile, readInputs } from './inputs.mjs';

const reference = readInputs();
const [report] = process.argv.slice(2);
if (report) checkReport(JSON.parse(readFileSync(report, 'utf8')), reference);
console.log(report ? 'Verified report' : 'Verified inputs', reference.cases.length, profile(reference));
