#!/usr/bin/env node
// Checks your site before you deploy: demo text left behind, missing alt text or image files, share image, heavy images.
//   npm run check        exits with an error only for problems that hurt accessibility or break images
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { check } from './lib/check.mjs';
import { project } from './lib/util.mjs';

const dir = project();
const { errors, warnings } = check(JSON.parse(readFileSync(join(dir, 'site.config.json'), 'utf8')), dir);
for (const e of errors) console.log(`✗ ${e}`);
for (const w of warnings) console.log(`! ${w}`);
if (!errors.length && !warnings.length) console.log('✓ Nothing to fix.');
else console.log(`\n${errors.length} to fix, ${warnings.length} to look at.`);
process.exit(errors.length ? 1 : 0);
