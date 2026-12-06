import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AuditService } from '../audit/audit.service';
import { AreasController } from './areas.controller';
import { AreasGeoController } from './areas-geo.controller';
import { AreasGeoService } from './areas-geo.service';
import { AreasOverviewController } from './areas-overview.controller';
import { AreasOverviewService } from './areas-overview.service';
import { AreasService } from './areas.service';

@Module({
  imports: [AuthModule],
  controllers: [AreasController, AreasOverviewController, AreasGeoController],
  providers: [AreasService, AreasOverviewService, AreasGeoService, AuditService],
})
export class AreasModule {}