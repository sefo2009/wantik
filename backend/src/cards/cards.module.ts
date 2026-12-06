import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AuditService } from '../audit/audit.service';
import { BatchesController } from './batches.controller';
import { BatchesService } from './batches.service';
import { CardServersService } from './card-servers.service';
import { CardsController } from './cards.controller';
import { DesignsService } from './designs.service';
import { HotspotService } from './hotspot.service';
import { HotspotUsersService } from './hotspot-users.service';
import { PackagesService } from './packages.service';

@Module({
  imports: [AuthModule],
  controllers: [CardsController, BatchesController],
  providers: [
    CardServersService,
    PackagesService,
    DesignsService,
    BatchesService,
    HotspotService,
    HotspotUsersService,
    AuditService,
  ],
})
export class CardsModule {}