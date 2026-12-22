import { AppError, type Actor, type AppDeps, type Role, type User } from '../core/types.ts';
import { hashPassword, needsRehash, passwordProblem, verifyPassword } from '../core/password.ts';
import { newId, randomToken, sha256Hex, timingSafeEqual } from '../core/util.ts';
import { rateRepo, sessionsRepo, usersRepo, type SessionRow } from '../repositories/users.ts';
import { auditRepo } from '../repositories/misc.ts';
import { migrate, pendingMigrations, requireDb, seed } from './system.ts';

const HOUR = 3600_000;
export const SESSION_MAX = 7 * 24 * HOUR;
export const SESSION_IDLE = 12 * HOUR;
const ROLES: Role[] = ['admin', 'editor', 'viewer'];
export interface ClientInfo { ip: string; userAgent: string }
export interface Session { row: SessionRow; user: User; actor: Actor }

const normEmail = (v: unknown) => {
  const e = typeof v === 'string' ? v.trim().toLowerCase() : '';
  if (!/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(e) || e.length > 200) throw new AppError(422, 'Email không hợp lệ.', 'validation');
  return e;
};
const normName = (v: unknown) => {
  const n = typeof v === 'string' ? v.trim().slice(0, 100) : '';
  if (!n) throw new AppError(422, 'Hãy nhập họ tên.', 'validation');
  return n;
};
export const publicUser = (u: User) => ({ id: u.id, email: u.email, name: u.name, role: u.role, status: u.status, mustChangePassword: !!u.must_change_password, createdAt: u.created_at, lastLoginAt: u.last_login_at });

export function authService(deps: AppDeps) {
  const db = requireDb(deps);
  const users = usersRepo(db), sessions = sessionsRepo(db), rate = rateRepo(db), audit = auditRepo(db);
  const now = () => deps.now();
  const iso = () => now().toISOString();
  const rounds = deps.config.passwordRounds;

  async function limit(key: string, max: number, minutes: number) {
    const n = await rate.hit(key, iso(), new Date(+now() + minutes * 60_000).toISOString());
    if (n > max) throw new AppError(429, `Thử quá nhiều lần. Vui lòng đợi ${minutes} phút rồi thử lại.`, 'rate_limited');
  }
  const strong = (pw: unknown, email: string) => {
    const p = passwordProblem(pw, email);
    if (p) throw new AppError(422, p, 'validation');
    return pw as string;
  };
  async function open(user: User, client: ClientInfo) {
    const token = randomToken(32), at = iso();
    const row: SessionRow = {
      id_hash: await sha256Hex(token), user_id: user.id, csrf_token: randomToken(24), created_at: at, last_seen_at: at,
      expires_at: new Date(+now() + SESSION_MAX).toISOString(), ip: client.ip.slice(0, 64), user_agent: client.userAgent.slice(0, 200),
    };
    await sessions.insert(row);
    return { token, csrf: row.csrf_token, user: publicUser(user) };
  }
  const makeUser = async (x: { email: string; name: string; role: Role; password: string; mustChange: boolean }): Promise<User> => ({
    id: newId(), email: x.email, name: x.name, role: x.role, status: 'active', password_hash: await hashPassword(x.password, rounds),
    must_change_password: x.mustChange ? 1 : 0, created_at: iso(), updated_at: iso(), last_login_at: null,
  });
  const target = async (id: string) => { const u = await users.byId(id); if (!u) throw new AppError(404, 'Không tìm thấy tài khoản.'); return u; };

  const self = {
    limit,
    /** Khởi tạo Admin đầu tiên. Chỉ dùng được khi chưa có tài khoản nào; sau đó CMS_TOKEN không còn tác dụng đăng nhập. */
    async setup(input: Record<string, unknown>, client: ClientInfo) {
      const secret = deps.config.cmsToken ?? '';
      if (secret.length < 16) throw new AppError(503, 'Máy chủ chưa cấu hình CMS_TOKEN (tối thiểu 16 ký tự).', 'not_configured');
      // Bước này chạy trước khi có bảng rate_limits, nên tạo bảng (chỉ thêm, không sửa dữ liệu) sau khi mã đúng.
      const ready = !(await pendingMigrations(deps)).length;
      if (ready) {
        if ((await users.count()) > 0) throw new AppError(409, 'Hệ thống đã được khởi tạo. Hãy đăng nhập.', 'already_setup');
        await limit(`setup:${client.ip}`, 8, 30);
      }
      const enc = new TextEncoder();
      if (typeof input.token !== 'string' || !timingSafeEqual(enc.encode(await sha256Hex(input.token)), enc.encode(await sha256Hex(secret)))) throw new AppError(401, 'Mã CMS_TOKEN không đúng.', 'bad_token');
      const email = normEmail(input.email), name = normName(input.name), password = strong(input.password, email);
      await migrate(deps);
      const user = await makeUser({ email, name, role: 'admin', password, mustChange: false });
      // Nạp nội dung trước (chạy lặp an toàn) để lỗi giữa chừng vẫn khởi tạo lại được.
      await seed(deps, null);
      if (!(await users.insert(user, true)).changes) throw new AppError(409, 'Hệ thống đã được khởi tạo. Hãy đăng nhập.', 'already_setup');
      const actor: Actor = { id: user.id, name: user.name, role: 'admin' };
      await audit.add(iso(), actor, 'system.setup', 'user', user.id, email);
      return open(user, client);
    },
    async login(input: Record<string, unknown>, client: ClientInfo) {
      const email = typeof input.email === 'string' ? input.email.trim().toLowerCase().slice(0, 200) : '';
      const password = typeof input.password === 'string' ? input.password.slice(0, 200) : '';
      await limit(`login-ip:${client.ip}`, 40, 15);
      await limit(`login:${client.ip}:${email}`, 6, 15);
      await limit(`login-user:${email}`, 60, 15);
      const user = await users.byEmail(email);
      // Email không tồn tại vẫn tính hash để thời gian phản hồi như nhau.
      const ok = user ? await verifyPassword(password, user.password_hash) : (await hashPassword(password, rounds), false);
      if (!user || !ok || user.status !== 'active') {
        await audit.add(iso(), null, 'auth.login_failed', 'user', user?.id ?? '', user ? email : 'tài khoản không tồn tại');
        throw new AppError(401, 'Email hoặc mật khẩu không đúng, hoặc tài khoản đã bị khóa.', 'bad_credentials');
      }
      await rate.clear(`login:${client.ip}:${email}`);
      if (needsRehash(user.password_hash, rounds)) user.password_hash = await hashPassword(password, rounds);
      user.last_login_at = iso();
      await users.update(user);
      await audit.add(iso(), { id: user.id, name: user.name, role: user.role }, 'auth.login', 'user', user.id);
      return open(user, client);
    },
    async authenticate(token: string | undefined): Promise<Session | null> {
      if (!token || token.length > 100) return null;
      const row = await sessions.get(await sha256Hex(token));
      if (!row) return null;
      const t = +now();
      if (Date.parse(row.expires_at) <= t || Date.parse(row.last_seen_at) + SESSION_IDLE <= t) { await sessions.remove(row.id_hash); return null; }
      const user = await users.byId(row.user_id);
      if (!user || user.status !== 'active') return null;
      if (t - Date.parse(row.last_seen_at) > 5 * 60_000) await sessions.touch(row.id_hash, iso());
      return { row, user, actor: { id: user.id, name: user.name, role: user.role } };
    },
    async logout(s: Session) { await sessions.remove(s.row.id_hash); await audit.add(iso(), s.actor, 'auth.logout', 'user', s.user.id); },
    async changePassword(s: Session, input: Record<string, unknown>) {
      await limit(`pw:${s.user.id}`, 8, 15);
      if (!(await verifyPassword(String(input.current ?? '').slice(0, 200), s.user.password_hash))) throw new AppError(422, 'Mật khẩu hiện tại không đúng.', 'validation');
      const pw = strong(input.password, s.user.email);
      if (pw === input.current) throw new AppError(422, 'Mật khẩu mới phải khác mật khẩu cũ.', 'validation');
      await users.update({ ...s.user, password_hash: await hashPassword(pw, rounds), must_change_password: 0, updated_at: iso() });
      await sessions.removeForUser(s.user.id, s.row.id_hash);
      await audit.add(iso(), s.actor, 'auth.change_password', 'user', s.user.id);
    },
    async mySessions(s: Session) {
      return (await sessions.forUser(s.user.id)).map((r) => ({ id: r.id_hash.slice(0, 16), current: r.id_hash === s.row.id_hash, createdAt: r.created_at, lastSeenAt: r.last_seen_at, ip: r.ip, userAgent: r.user_agent }));
    },
    revokeOthers: (s: Session) => sessions.removeForUser(s.user.id, s.row.id_hash),
    listUsers: async () => (await users.list()).map(publicUser),
    async createUser(input: Record<string, unknown>, actor: Actor) {
      const email = normEmail(input.email), name = normName(input.name), password = strong(input.password, email);
      if (!ROLES.includes(input.role as Role)) throw new AppError(422, 'Vai trò không hợp lệ.', 'validation');
      if (await users.byEmail(email)) throw new AppError(409, 'Email này đã có tài khoản.');
      const u = await makeUser({ email, name, role: input.role as Role, password, mustChange: true });
      await users.insert(u);
      await audit.add(iso(), actor, 'user.create', 'user', u.id, `${email} (${u.role})`);
      return publicUser(u);
    },
    async updateUser(id: string, input: Record<string, unknown>, actor: Actor) {
      const u = await target(id);
      const role = (input.role ?? u.role) as Role, status = (input.status ?? u.status) as User['status'];
      if (!ROLES.includes(role) || !['active', 'locked'].includes(status)) throw new AppError(422, 'Dữ liệu không hợp lệ.', 'validation');
      if (id === actor.id && (role !== u.role || status !== u.status)) throw new AppError(409, 'Bạn không thể tự đổi quyền hoặc tự khóa tài khoản của mình.');
      if (role !== u.role || status !== u.status) {
        const demoting = u.role === 'admin' && u.status === 'active' && (role !== 'admin' || status !== 'active');
        if (demoting) {
          if (!(await users.demoteGuarded(id, role, status, iso())).changes) throw new AppError(409, 'Phải còn ít nhất một Admin đang hoạt động.');
        }
      }
      await users.update({ ...u, role, status, name: input.name === undefined ? u.name : normName(input.name), updated_at: iso() });
      if (status === 'locked' || role !== u.role) await sessions.removeForUser(id);
      await audit.add(iso(), actor, 'user.update', 'user', id, `${u.email}: ${role}, ${status === 'locked' ? 'khóa' : 'hoạt động'}`);
      return publicUser(await target(id));
    },
    async resetPassword(id: string, input: Record<string, unknown>, actor: Actor) {
      const u = await target(id);
      if (id === actor.id) throw new AppError(409, 'Hãy dùng chức năng Đổi mật khẩu cho tài khoản của bạn.');
      await users.update({ ...u, password_hash: await hashPassword(strong(input.password, u.email), rounds), must_change_password: 1, updated_at: iso() });
      await sessions.removeForUser(id);
      await audit.add(iso(), actor, 'user.reset_password', 'user', id, u.email);
    },
    async purge() { await sessions.purge(iso()); await rate.purge(iso()); },
  };
  return self;
}
