import { createHash } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ZoomSyncStatus, type ZoomSyncItem } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ZoomApiError, ZoomApiService, type ZoomSummaryListItem } from './zoom-api.service';
import { parseZoomVtt, summaryMarkdown, summaryTitle } from './zoom-summary';

// Сколько назад смотреть саммари Zoom при каждом прогоне: новые встречи,
// поздно готовые саммари и правки саммари в Zoom за неделю.
const LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;
// Расшифровку облачной записи Zoom готовит позже саммари; ждём её 3 дня.
const TRANSCRIPT_WAIT_MS = 3 * 24 * 60 * 60 * 1000;

function hashOf(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

// Синхронизация встреч из Zoom (владелец 30.11.2026) — тот же путь, что у
// Plaud (plaud-sync.service.ts): саммари AI Companion становится Meeting,
// расшифровка облачной записи — сегментами. Поручения не ищутся
// автоматически: как и для Plaud (решение владельца 01.11.2026), разбор
// запускается кнопкой «Найти поручения» на странице встречи.
//
// Meeting.rawSummary — исходная версия и не меняется; правка саммари в
// Zoom попадает в latestSummary (как у Plaud).
@Injectable()
export class ZoomSyncService {
  private readonly logger = new Logger(ZoomSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly api: ZoomApiService,
  ) {}

  async pullChanges(employeeId: string): Promise<{ imported: number; updated: number }> {
    const connection = await this.prisma.zoomConnection.findUnique({ where: { employeeId } });
    if (!connection) return { imported: 0, updated: 0 };

    const now = new Date();
    let list: ZoomSummaryListItem[];
    try {
      list = await this.api.listSummaries(employeeId, new Date(now.getTime() - LOOKBACK_MS), now);
    } catch (err) {
      await this.prisma.zoomConnection.update({ where: { employeeId }, data: { lastError: errorText(err) } });
      throw err;
    }

    const tracked = await this.prisma.zoomSyncItem.findMany({ where: { meetingUuid: { in: list.map((s) => s.meeting_uuid) } } });
    const byUuid = new Map(tracked.map((t) => [t.meetingUuid, t]));

    let imported = 0;
    let updated = 0;
    // Старые — первыми: встречи появляются в списке в порядке проведения.
    const ordered = [...list].sort((a, b) => (a.meeting_start_time ?? '').localeCompare(b.meeting_start_time ?? ''));
    for (const item of ordered) {
      const t = byUuid.get(item.meeting_uuid);
      const summaryChanged = !t || t.status !== ZoomSyncStatus.SYNCED || t.summaryModifiedAt !== (item.summary_last_modified_time ?? null);
      if (summaryChanged) {
        const result = await this.syncItem(employeeId, item, t ?? null);
        if (result === 'created') imported++;
        if (result === 'updated') updated++;
      } else if (t && t.meetingId && !t.transcriptSyncedAt && this.waitingForTranscript(item, now)) {
        await this.syncTranscriptOnly(employeeId, t);
      }
    }

    await this.prisma.zoomConnection.update({ where: { employeeId }, data: { lastSyncAt: new Date(), lastError: null } });
    if (imported || updated) this.logger.log(`Zoom: новых встреч ${imported}, обновлено ${updated} (сотрудник ${employeeId})`);
    return { imported, updated };
  }

  private waitingForTranscript(item: ZoomSummaryListItem, now: Date): boolean {
    const started = Date.parse(item.meeting_start_time ?? '');
    return Number.isNaN(started) || now.getTime() - started < TRANSCRIPT_WAIT_MS;
  }

  // Одна встреча: саммари → Meeting, затем расшифровка, если готова.
  // Ошибка встречи не останавливает остальные — она запоминается в
  // ZoomSyncItem и повторяется на следующем прогоне.
  private async syncItem(employeeId: string, item: ZoomSummaryListItem, tracking: ZoomSyncItem | null): Promise<'created' | 'updated' | 'same' | 'waiting' | 'failed'> {
    const uuid = item.meeting_uuid;
    const startedAt = new Date(item.meeting_start_time ?? Date.now());
    try {
      const detail = await this.api.getSummary(employeeId, uuid);
      const markdown = summaryMarkdown(detail);
      if (!markdown) {
        await this.prisma.zoomSyncItem.upsert({
          where: { meetingUuid: uuid },
          create: { employeeId, meetingUuid: uuid, meetingStartAt: startedAt, status: ZoomSyncStatus.WAITING_FOR_CONTENT },
          update: { status: ZoomSyncStatus.WAITING_FOR_CONTENT, lastAttemptAt: new Date() },
        });
        return 'waiting';
      }

      const title = summaryTitle(detail);
      const hash = hashOf(`${title}\n${markdown}`);
      const existingMeetingId =
        tracking?.meetingId ?? (await this.prisma.meeting.findUnique({ where: { zoomMeetingUuid: uuid }, select: { id: true } }))?.id ?? null;

      let meetingId: string;
      let result: 'created' | 'updated' | 'same';
      if (existingMeetingId && tracking?.summaryHash === hash) {
        meetingId = existingMeetingId;
        result = 'same';
      } else if (existingMeetingId) {
        await this.prisma.meeting.update({ where: { id: existingMeetingId }, data: { title, latestSummary: markdown } });
        meetingId = existingMeetingId;
        result = 'updated';
      } else {
        const meetingDate = detail.meeting_start_time ? new Date(detail.meeting_start_time) : startedAt;
        const created = await this.prisma.meeting.create({
          data: { title, meetingDate, zoomMeetingUuid: uuid, rawSummary: markdown, latestSummary: markdown, createdById: employeeId },
        });
        meetingId = created.id;
        result = 'created';
      }

      const transcript = tracking?.transcriptSyncedAt ? null : await this.loadTranscript(employeeId, uuid, meetingId);
      await this.prisma.zoomSyncItem.upsert({
        where: { meetingUuid: uuid },
        create: {
          employeeId,
          meetingUuid: uuid,
          meetingStartAt: startedAt,
          status: ZoomSyncStatus.SYNCED,
          meetingId,
          summaryHash: hash,
          summaryModifiedAt: item.summary_last_modified_time ?? null,
          transcriptSyncedAt: transcript?.hash ? new Date() : null,
          transcriptHash: transcript?.hash ?? null,
          errorMessage: transcript?.error ?? null,
        },
        update: {
          status: ZoomSyncStatus.SYNCED,
          meetingId,
          summaryHash: hash,
          summaryModifiedAt: item.summary_last_modified_time ?? null,
          lastAttemptAt: new Date(),
          errorMessage: transcript?.error ?? null,
          ...(transcript?.hash ? { transcriptSyncedAt: new Date(), transcriptHash: transcript.hash } : {}),
        },
      });
      return result;
    } catch (err) {
      await this.prisma.zoomSyncItem.upsert({
        where: { meetingUuid: uuid },
        create: { employeeId, meetingUuid: uuid, meetingStartAt: startedAt, status: ZoomSyncStatus.FAILED, errorMessage: errorText(err) },
        update: { status: ZoomSyncStatus.FAILED, errorMessage: errorText(err), lastAttemptAt: new Date() },
      });
      this.logger.warn(`Не удалось синхронизировать встречу Zoom ${uuid}: ${errorText(err)}`);
      return 'failed';
    }
  }

  private async syncTranscriptOnly(employeeId: string, tracking: ZoomSyncItem): Promise<void> {
    const transcript = await this.loadTranscript(employeeId, tracking.meetingUuid, tracking.meetingId!);
    await this.prisma.zoomSyncItem.update({
      where: { meetingUuid: tracking.meetingUuid },
      data: {
        lastAttemptAt: new Date(),
        errorMessage: transcript.error ?? null,
        ...(transcript.hash ? { transcriptSyncedAt: new Date(), transcriptHash: transcript.hash } : {}),
      },
    });
  }

  // Расшифровка облачной записи (файл TRANSCRIPT, WebVTT). Её может не быть:
  // встречу не записывали в облако, расшифровка выключена или ещё не
  // готова — тогда саммари всё равно сохранено, повторим позже. Ошибку
  // (например, нет права на записи) возвращаем текстом, не бросаем.
  private async loadTranscript(employeeId: string, uuid: string, meetingId: string): Promise<{ hash?: string; error?: string }> {
    try {
      const files = await this.api.getRecordingFiles(employeeId, uuid);
      const file = files?.find((f) => f.file_type?.toUpperCase() === 'TRANSCRIPT' && !!f.download_url && (!f.status || f.status === 'completed'));
      if (!file?.download_url) return {};
      const content = await this.api.downloadText(employeeId, file.download_url);
      const segments = parseZoomVtt(content);
      if (segments.length === 0) return {};

      // Сопоставление «метка → сотрудник», которое руководитель уже сделал,
      // переносим на новые сегменты (как в PlaudSyncService).
      const mapped = await this.prisma.meetingSegment.findMany({
        where: { meetingId, speakerEmployeeId: { not: null } },
        select: { speakerLabel: true, speakerEmployeeId: true },
      });
      const speakers = new Map(mapped.map((s) => [s.speakerLabel, s.speakerEmployeeId]));
      await this.prisma.$transaction([
        this.prisma.meetingSegment.deleteMany({ where: { meetingId } }),
        this.prisma.meetingSegment.createMany({
          data: segments.map((s) => ({ meetingId, ...s, speakerEmployeeId: speakers.get(s.speakerLabel) ?? null })),
        }),
      ]);
      return { hash: hashOf(content) };
    } catch (err) {
      const message = err instanceof ZoomApiError ? `Расшифровка: ${err.message}` : `Расшифровка: ${errorText(err)}`;
      this.logger.warn(`Zoom ${uuid}: ${message}`);
      return { error: message };
    }
  }
}
