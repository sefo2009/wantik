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
import { GroupDto } from './dto/groups.dto';
import { GroupsService } from './groups.service';
import type { GroupView } from './groups.service';

@Controller('groups')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin')
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}

  @Get()
  list(): Promise<GroupView[]> {
    return this.groups.list();
  }

  @Post()
  create(@Body() dto: GroupDto, @Req() req: AuthedRequest): Promise<GroupView> {
    return this.groups.create(dto, req.user?.id ?? null, req.ip ?? null);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GroupDto,
    @Req() req: AuthedRequest,
  ): Promise<GroupView> {
    return this.groups.update(id, dto, req.user?.id ?? null, req.ip ?? null);
  }

  @Delete(':id')
  @HttpCode(200)
  async remove(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest): Promise<{ ok: true }> {
    await this.groups.remove(id, req.user?.id ?? null, req.ip ?? null);
    return { ok: true };
  }
}