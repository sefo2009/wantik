import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AuditService } from '../audit/audit.service';
import { AreasController } from './areas.controller';
import { AreasOverviewController } from './areas-overview.controller';
import { AreasOverviewService } from './areas-overview.service';
import { AreasService } from './areas.service';

@Module({
  imports: [AuthModule],
  controllers: [AreasController, AreasOverviewController],
  providers: [AreasService, AreasOverviewService, AuditService],
})
export class AreasModule {}