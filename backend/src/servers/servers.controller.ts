import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import type { AuthedRequest } from '../auth/session.guard';
import { ServerDto } from './dto/servers.dto';
import { ServersService } from './servers.service';
import type { ServerView } from './servers.service';

@Controller('servers')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin')
export class ServersController {
  constructor(private readonly servers: ServersService) {}

  @Get()
  list(): Promise<ServerView[]> {
    return this.servers.list();
  }

  @Post()
  create(@Body() dto: ServerDto, @Req() req: AuthedRequest): Promise<ServerView> {
    return this.servers.create(dto, req.user?.id ?? null, req.ip ?? null);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ServerDto,
    @Req() req: AuthedRequest,
  ): Promise<ServerView> {
    return this.servers.update(id, dto, req.user?.id ?? null, req.ip ?? null);
  }

  @Delete(':id')
  @HttpCode(200)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthedRequest,
  ): Promise<{ ok: true }> {
    await this.servers.remove(id, req.user?.id ?? null, req.ip ?? null);
    return { ok: true };
  }
}