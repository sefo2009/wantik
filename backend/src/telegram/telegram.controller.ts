import { BadGatewayException, Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsBoolean } from 'class-validator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import { TelegramService } from './telegram.service';
import type { TelegramStatus } from './telegram.service';

class EnabledDto {
  @IsBoolean() enabled!: boolean;
}

@Controller('telegram')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin')
export class TelegramController {
  constructor(private readonly telegram: TelegramService) {}

  @Get('status')
  status(): Promise<TelegramStatus> {
    return this.telegram.status();
  }

  @Post('link-code')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  linkCode() {
    return this.telegram.createLinkCode();
  }

  @Post('test')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async test(): Promise<{ ok: true }> {
    const ok = await this.telegram.sendText('🔔 رسالة تجربة من WANTIK');
    if (!ok) throw new BadGatewayException({ code: 'TELEGRAM_FAILED', message: 'Could not send the message.' });
    return { ok: true };
  }

  @Post('enabled')
  @HttpCode(200)
  async enabled(@Body() dto: EnabledDto): Promise<{ ok: true }> {
    await this.telegram.setEnabled(dto.enabled);
    return { ok: true };
  }

  @Post('unlink')
  @HttpCode(200)
  async unlink(): Promise<{ ok: true }> {
    await this.telegram.unlink();
    return { ok: true };
  }
}