import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AuditService } from '../audit/audit.service';
import { DishAlertsService } from './dish-alerts.service';
import { DishesController } from './dishes.controller';
import { DishesService } from './dishes.service';

@Module({
  imports: [AuthModule],
  controllers: [DishesController],
  providers: [DishesService, DishAlertsService, AuditService],
})
export class DishesModule {}