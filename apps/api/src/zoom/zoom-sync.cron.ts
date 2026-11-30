import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { ZoomSyncService } from './zoom-sync.service';

// Саммари AI Companion появляется через несколько минут после встречи;
// проверяем раз в 10 минут (у Plaud — 30).
@Injectable()
export class ZoomSyncCron {
  private readonly logger = new Logger(ZoomSyncCron.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly sync: ZoomSyncService,
  ) {}

  @Cron(CronExpression.EVERY_10_MINUTES)
  async pullAll() {
    if (this.running) return;
    this.running = true;
    try {
      const connections = await this.prisma.zoomConnection.findMany({ select: { employeeId: true } });
      for (const { employeeId } of connections) {
        try {
          await this.sync.pullChanges(employeeId);
        } catch (err) {
          this.logger.warn(`Фоновая синхронизация Zoom не удалась для ${employeeId}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    } finally {
      this.running = false;
    }
  }
}
