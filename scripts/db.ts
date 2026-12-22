// Lệnh quản trị dữ liệu cho máy chủ Node/VPS. Xem docs/BACKUP.md.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { dirname } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { nodeDeps } from '../server/deps.ts';
import { migrate, seed } from '../src/services/system.ts';
import { backupService } from '../src/services/backup.ts';
import { usersRepo, sessionsRepo } from '../src/repositories/users.ts';
import { hashPassword, passwordProblem } from '../src/core/password.ts';
import { newId } from '../src/core/util.ts';

const [cmd, ...args] = process.argv.slice(2);
const flag = (n: string) => args.includes(`--${n}`);
const file = args.find((a) => !a.startsWith('--'));
const deps = nodeDeps();
const now = () => new Date().toISOString();
async function prompt(q: string, env: string): Promise<string> {
  if (process.env[env]) return process.env[env]!;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const a = await rl.question(q);
  rl.close();
  return a.trim();
}
const need = () => { if (!file) { console.error('Thiếu tên file.'); process.exit(1); } return file; };

switch (cmd) {
  case 'migrate': console.log('Đã chạy:', (await migrate(deps)).join(', ') || 'không có gì mới'); break;
  case 'backup': {
    await migrate(deps);
    const sql = flag('sql'), users = flag('users');
    const out = file ?? `backups/handi-${now().slice(0, 16).replace(/[:T]/g, '-')}.${sql ? 'sql' : 'json'}`;
    mkdirSync(dirname(out), { recursive: true });
    const b = backupService(deps);
    writeFileSync(out, sql ? await b.exportSql(users) : JSON.stringify(await b.exportJson(users)), { mode: 0o600 });
    console.log(`Đã ghi ${out}`);
    break;
  }
  case 'restore': console.log('Đã phục hồi:', await backupService(deps).restore(JSON.parse(readFileSync(need(), 'utf8')), null)); break;
  case 'import': {
    // Nhập file SQL (từ CMS hoặc `wrangler d1 export`) vào SQLite. Chạy trong transaction.
    const db = new DatabaseSync(process.env.DATABASE_PATH || './data/handi.sqlite');
    db.exec('PRAGMA foreign_keys=OFF; BEGIN');
    try { db.exec(readFileSync(need(), 'utf8').replace(/^\s*(BEGIN TRANSACTION|COMMIT|PRAGMA defer_foreign_keys\s*=\s*\w+);\s*$/gim, '')); db.exec('COMMIT'); }
    catch (e) { db.exec('ROLLBACK'); throw e; }
    db.close();
    await migrate(deps);
    console.log('Đã nhập', file);
    break;
  }
  case 'create-admin': case 'reset-password': {
    await migrate(deps);
    await seed(deps, null);
    const users = usersRepo(deps.db!);
    const email = (await prompt('Email: ', 'ADMIN_EMAIL')).toLowerCase();
    const old = await users.byEmail(email);
    if (cmd === 'reset-password' && !old) { console.error('Không có tài khoản này.'); process.exit(1); }
    if (cmd === 'create-admin' && old) { console.error('Email đã tồn tại, hãy dùng admin:reset.'); process.exit(1); }
    const name = old?.name ?? (await prompt('Họ tên: ', 'ADMIN_NAME'));
    const pw = await prompt('Mật khẩu (tối thiểu 12 ký tự): ', 'ADMIN_PASSWORD');
    const bad = passwordProblem(pw, email);
    if (bad) { console.error(bad); process.exit(1); }
    const password_hash = await hashPassword(pw, deps.config.passwordRounds);
    if (old) { await users.update({ ...old, password_hash, status: 'active', must_change_password: 0, updated_at: now() }); await sessionsRepo(deps.db!).removeForUser(old.id); }
    else await users.insert({ id: newId(), email, name, role: 'admin', status: 'active', password_hash, must_change_password: 0, created_at: now(), updated_at: now(), last_login_at: null });
    console.log('Xong. Đăng nhập tại /admin/');
    break;
  }
  default: console.log('Lệnh: migrate | backup [file] [--sql] [--users] | restore <file.json> | import <file.sql> | create-admin | reset-password'); process.exit(cmd ? 1 : 0);
}
