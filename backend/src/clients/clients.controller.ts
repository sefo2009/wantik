import { Controller, Get, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import { ClientsService } from './clients.service';
import type { ClientsReply } from './clients.service';

@Controller('clients')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin')
export class ClientsController {
  constructor(private readonly clients: ClientsService) {}

  @Get()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  list(): Promise<ClientsReply> {
    return this.clients.list();
  }
}