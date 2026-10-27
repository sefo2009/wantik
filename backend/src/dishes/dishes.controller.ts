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
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import type { AuthedRequest } from '../auth/session.guard';
import { DishDto, DishesQuery } from './dto/dishes.dto';
import { DishesService } from './dishes.service';
import type { DishView } from './dishes.service';

@Controller('dishes')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin')
export class DishesController {
  constructor(private readonly dishes: DishesService) {}

  @Get()
  list(@Query() q: DishesQuery): Promise<DishView[]> {
    return this.dishes.list(q.kind);
  }

  @Post()
  create(@Body() dto: DishDto, @Req() req: AuthedRequest): Promise<DishView> {
    return this.dishes.create(dto, req.user?.id ?? null, req.ip ?? null);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DishDto,
    @Req() req: AuthedRequest,
  ): Promise<DishView> {
    return this.dishes.update(id, dto, req.user?.id ?? null, req.ip ?? null);
  }

  @Delete(':id')
  @HttpCode(200)
  async remove(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest): Promise<{ ok: true }> {
    await this.dishes.remove(id, req.user?.id ?? null, req.ip ?? null);
    return { ok: true };
  }
}