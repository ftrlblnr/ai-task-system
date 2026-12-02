import { Module } from '@nestjs/common';
import { ZoomController } from './zoom.controller';
import { ZoomApiService } from './zoom-api.service';
import { ZoomConnectionService } from './zoom-connection.service';
import { ZoomSyncService } from './zoom-sync.service';
import { ZoomSyncCron } from './zoom-sync.cron';

// Встречи из Zoom (владелец 30.11.2026): саммари AI Companion и расшифровки
// облачных записей → Meeting, как у PlaudModule. Поручения ищутся кнопкой
// на странице встречи (MeetingAnalysisService), не автоматически.
@Module({
  controllers: [ZoomController],
  providers: [ZoomApiService, ZoomConnectionService, ZoomSyncService, ZoomSyncCron],
})
export class ZoomModule {}
