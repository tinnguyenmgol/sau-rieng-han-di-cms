import type { Database, User } from '../core/types.ts';

export interface SessionRow { id_hash: string; user_id: string; csrf_token: string; created_at: string; last_seen_at: string; expires_at: string; ip: string | null; user_agent: string | null }

export const usersRepo = (db: Database) => ({
  count: async () => (await db.query<{ n: number }>('SELECT COUNT(*) n FROM users'))[0]!.n,
  list: () => db.query<User>('SELECT * FROM users ORDER BY created_at'),
  byId: async (id: string) => (await db.query<User>('SELECT * FROM users WHERE id=?', [id]))[0],
  byEmail: async (email: string) => (await db.query<User>('SELECT * FROM users WHERE email=?', [email]))[0],
  activeAdmins: async () => (await db.query<{ n: number }>("SELECT COUNT(*) n FROM users WHERE role='admin' AND status='active'"))[0]!.n,
  /** onlyIfEmpty: chèn nguyên tử, chỉ thành công khi chưa có tài khoản nào (chống đua khi khởi tạo). */
  insert: (u: User, onlyIfEmpty = false) => db.run(
    `INSERT INTO users(id,email,name,role,status,password_hash,must_change_password,created_at,updated_at,last_login_at)
     SELECT ?,?,?,?,?,?,?,?,?,? ${onlyIfEmpty ? 'WHERE NOT EXISTS (SELECT 1 FROM users)' : ''}`,
    [u.id, u.email, u.name, u.role, u.status, u.password_hash, u.must_change_password, u.created_at, u.updated_at, u.last_login_at]),
  update: (u: User) => db.run('UPDATE users SET email=?,name=?,role=?,status=?,password_hash=?,must_change_password=?,updated_at=?,last_login_at=? WHERE id=?',
    [u.email, u.name, u.role, u.status, u.password_hash, u.must_change_password, u.updated_at, u.last_login_at, u.id]),
  /** Hạ quyền/khóa admin nhưng từ chối nếu đó là admin đang hoạt động cuối cùng. */
  demoteGuarded: (id: string, role: string, status: string, now: string) => db.run(
    `UPDATE users SET role=?,status=?,updated_at=? WHERE id=? AND EXISTS (SELECT 1 FROM users o WHERE o.id<>? AND o.role='admin' AND o.status='active')`, [role, status, now, id, id]),
});

export const sessionsRepo = (db: Database) => ({
  insert: (s: SessionRow) => db.run('INSERT INTO sessions(id_hash,user_id,csrf_token,created_at,last_seen_at,expires_at,ip,user_agent) VALUES(?,?,?,?,?,?,?,?)',
    [s.id_hash, s.user_id, s.csrf_token, s.created_at, s.last_seen_at, s.expires_at, s.ip, s.user_agent]),
  get: async (h: string) => (await db.query<SessionRow>('SELECT * FROM sessions WHERE id_hash=?', [h]))[0],
  forUser: (id: string) => db.query<SessionRow>('SELECT * FROM sessions WHERE user_id=? ORDER BY last_seen_at DESC', [id]),
  touch: (h: string, at: string) => db.run('UPDATE sessions SET last_seen_at=? WHERE id_hash=?', [at, h]),
  remove: (h: string) => db.run('DELETE FROM sessions WHERE id_hash=?', [h]),
  removeForUser: (id: string, except = '') => db.run('DELETE FROM sessions WHERE user_id=? AND id_hash<>?', [id, except]),
  purge: (now: string) => db.run('DELETE FROM sessions WHERE expires_at<=?', [now]),
});

export const rateRepo = (db: Database) => ({
  hit: async (key: string, now: string, resetAt: string) => (await db.query<{ count: number }>(
    `INSERT INTO rate_limits(key,count,reset_at) VALUES(?,1,?)
     ON CONFLICT(key) DO UPDATE SET count=CASE WHEN rate_limits.reset_at<=? THEN 1 ELSE rate_limits.count+1 END,
       reset_at=CASE WHEN rate_limits.reset_at<=? THEN excluded.reset_at ELSE rate_limits.reset_at END RETURNING count`, [key, resetAt, now, now]))[0]!.count,
  clear: (key: string) => db.run('DELETE FROM rate_limits WHERE key=?', [key]),
  purge: (now: string) => db.run('DELETE FROM rate_limits WHERE reset_at<=?', [now]),
});
