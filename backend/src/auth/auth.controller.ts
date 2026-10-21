import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthService } from './auth.service';
import type { SessionUser } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { SESSION_COOKIE } from './auth.constants';
import { SessionsService } from './sessions.service';
import { SessionGuard } from './session.guard';
import type { AuthedRequest } from './session.guard';

const cookieBase = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionsService,
  ) {}

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async login(
    @Body() dto: LoginDto,
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: SessionUser }> {
    const result = await this.auth.login(
      dto,
      req.ip ?? null,
      req.headers['user-agent'] ?? null,
    );
    res.cookie(SESSION_COOKIE, result.token, {
      ...cookieBase,
      ...(dto.remember ? { expires: result.expiresAt } : {}),
    });
    return { user: result.user };
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@Req() req: AuthedRequest): { user: SessionUser | undefined } {
    return { user: req.user };
  }

  @Post('logout')
  @HttpCode(200)
  async logout(
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ ok: true }> {
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    if (typeof token === 'string' && token.length > 0) {
      await this.sessions.revoke(token);
    }
    res.clearCookie(SESSION_COOKIE, cookieBase);
    return { ok: true };
  }
}