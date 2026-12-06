import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CheckerService } from '../devices/checker.service';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

@Module({
  imports: [AuthModule],
  controllers: [HealthController],
  providers: [HealthService, CheckerService],
})
export class HealthModule {}