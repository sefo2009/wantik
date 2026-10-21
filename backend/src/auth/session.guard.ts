import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { SESSION_COOKIE } from './auth.constants';
import { SessionsService } from './sessions.service';
import type { SessionUser } from './auth.service';

export type AuthedRequest = Request & { user?: SessionUser };

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly sessions: SessionsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    const unauthorized = new UnauthorizedException({
      code: 'UNAUTHENTICATED',
      message: 'Authentication required.',
    });
    if (typeof token !== 'string' || token.length === 0) throw unauthorized;
    const user = await this.sessions.validate(token);
    if (!user) throw unauthorized;
    req.user = user;
    return true;
  }
}