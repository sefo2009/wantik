import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';

const SIX_HOURS = 6 * 60 * 60 * 1000;

@Injectable()
export class DishAlertsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(DishAlertsService.name);
  private first: ReturnType<typeof setTimeout> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly db: DataSource,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    if (this.config.get<string>('MONITOR_AUTO') === 'false') return;
    this.first = setTimeout(() => void this.run(), 30_000);
    this.timer = setInterval(() => void this.run(), SIX_HOURS);
    this.first.unref();
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.first) clearTimeout(this.first);
    if (this.timer) clearInterval(this.timer);
  }

  // One alert per dish and renewal date, created when it is 3 days or less away.
  private async run(): Promise<void> {
    try {
      await this.db.query(
        `INSERT INTO notifications (kind, severity, title, ref_type, ref_id)
         SELECT 'dish_renewal', 'warning', d.name || ' — باقي ' || (d.renewal_date - current_date) || ' يوم',
                'dish', d.id::text || ':' || d.renewal_date::text
         FROM dishes d
         WHERE d.deleted_at IS NULL AND d.renewal_date IS NOT NULL
           AND (d.renewal_date - current_date) BETWEEN 0 AND 3
           AND NOT EXISTS (
             SELECT 1 FROM notifications n
             WHERE n.kind = 'dish_renewal' AND n.ref_id = d.id::text || ':' || d.renewal_date::text)`,
      );
    } catch (e) {
      this.log.error(`Dish alerts failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    }
  }
}