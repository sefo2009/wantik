import {
  HttpException,
  HttpStatus,
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { argon2id, hash, verify } from 'argon2';
import { createHash, randomBytes } from 'crypto';
import { LoginDto } from './dto/login.dto';

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const HOUR_MS = 60 * 60 * 1000;

export interface SessionUser {
  id: string;
  username: string;
  role: string;
  areaId: string | null;
  locale: string;
}

export interface LoginResult {
  token: string;
  expiresAt: Date;
  user: SessionUser;
}

@Injectable()
export class AuthService implements OnModuleInit {
  private dummyHash = '';

  constructor(private readonly db: DataSource) {}

  async onModuleInit(): Promise<void> {
    // Used to keep response time similar when the username does not exist.
    this.dummyHash = await hash(randomBytes(16).toString('hex'), { type: argon2id });
  }

  async login(dto: LoginDto, ip: string | null, userAgent: string | null): Promise<LoginResult> {
    const rows = await this.db.query(
      `SELECT id, username, password_hash, role, area_id, locale, is_active,
              failed_attempts, locked_until
       FROM users
       WHERE lower(username) = lower($1) AND deleted_at IS NULL`,
      [dto.username],
    );
    const user = rows[0];

    if (user?.locked_until && new Date(user.locked_until) > new Date()) {
      await this.audit(user.id, 'login_blocked', ip);
      throw new HttpException(
        { code: 'ACCOUNT_LOCKED', message: 'Too many failed attempts. Try again later.' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const passwordOk = await verify(user ? user.password_hash : this.dummyHash, dto.password).catch(
      () => false,
    );

    if (!user || !user.is_active || !passwordOk) {
      if (user) {
        await this.registerFailure(user.id, user.failed_attempts, ip);
      } else {
        await this.audit(null, 'login_failed', ip, { reason: 'unknown_user' });
      }
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid username or password.',
      });
    }

    const token = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const remember = dto.remember === true;
    const expiresAt = new Date(Date.now() + (remember ? 30 * 24 : 12) * HOUR_MS);

    await this.db.query(
      `UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login_at = now(),
       updated_at = now() WHERE id = $1`,
      [user.id],
    );
    await this.db.query(
      `INSERT INTO sessions (user_id, token_hash, remember, ip, user_agent, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [user.id, tokenHash, remember, ip, userAgent?.slice(0, 300) ?? null, expiresAt],
    );
    await this.audit(user.id, 'login_success', ip);

    return {
      token,
      expiresAt,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        areaId: user.area_id,
        locale: user.locale,
      },
    };
  }

  private async registerFailure(userId: string, current: number, ip: string | null): Promise<void> {
    const attempts = current + 1;
    if (attempts >= MAX_ATTEMPTS) {
      await this.db.query(
        `UPDATE users SET failed_attempts = 0,
         locked_until = now() + make_interval(mins => $2), updated_at = now() WHERE id = $1`,
        [userId, LOCK_MINUTES],
      );
      await this.audit(userId, 'account_locked', ip);
    } else {
      await this.db.query(
        `UPDATE users SET failed_attempts = $2, updated_at = now() WHERE id = $1`,
        [userId, attempts],
      );
    }
    await this.audit(userId, 'login_failed', ip);
  }

  private async audit(
    userId: string | null,
    action: string,
    ip: string | null,
    details?: Record<string, unknown>,
  ): Promise<void> {
    await this.db.query(
      `INSERT INTO audit_logs (user_id, action, entity, ip, details) VALUES ($1, $2, 'user', $3, $4)`,
      [userId, action, ip, details ? JSON.stringify(details) : null],
    );
  }
}