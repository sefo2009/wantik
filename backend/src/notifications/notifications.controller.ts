import { Body, Controller, Get, HttpCode, Post, Query, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import { NotificationsService } from './notifications.service';
import type { NotificationsPage } from './notifications.service';

class ListQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
  @IsOptional() @IsIn(['1']) unread?: string;
}

class ReadDto {
  @IsOptional() @IsArray() @ArrayMaxSize(200) @IsInt({ each: true }) @Min(1, { each: true }) ids?: number[];
}

@Controller('notifications')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @SkipThrottle()
  list(@Query() q: ListQuery): Promise<NotificationsPage> {
    return this.notifications.list(q.page ?? 1, q.pageSize ?? 30, q.unread === '1');
  }

  @Get('unread')
  @SkipThrottle()
  unread(): Promise<{ unread: number }> {
    return this.notifications.unread();
  }

  @Post('read')
  @HttpCode(200)
  read(@Body() dto: ReadDto): Promise<{ updated: number }> {
    return this.notifications.markRead(dto.ids);
  }
}