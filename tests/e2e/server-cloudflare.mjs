import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const dir = mkdtempSync(join(tmpdir(), 'handi-e2e-cf-'));
const vars = { CMS_TOKEN: 'e2e-bootstrap-token-000', SITE_URL: 'http://localhost:8098', MEDIA_PUBLIC_URL: '/media' };
const p = spawn('npx', ['wrangler', 'dev', '--config', 'dist/server/wrangler.json', '--local', '--port', '8098', '--persist-to', dir, ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])], { stdio: 'inherit' });
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { p.kill(s); process.exit(0); });
p.on('exit', (c) => process.exit(c ?? 0));
