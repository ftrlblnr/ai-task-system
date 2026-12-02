import { ZoomSyncStatus } from '@prisma/client';
import { ZoomSyncService } from './zoom-sync.service';
import { ZoomApiError } from './zoom-api.service';

function setup() {
  const prisma = {
    zoomConnection: { findUnique: jest.fn().mockResolvedValue({ employeeId: 'e1' }), update: jest.fn() },
    zoomSyncItem: { findMany: jest.fn().mockResolvedValue([]), upsert: jest.fn(), update: jest.fn() },
    meeting: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 'm1' }), update: jest.fn() },
    meetingSegment: { findMany: jest.fn().mockResolvedValue([]), deleteMany: jest.fn(), createMany: jest.fn() },
    $transaction: jest.fn().mockResolvedValue([]),
  };
  const api = {
    listSummaries: jest.fn().mockResolvedValue([
      { meeting_uuid: 'u1', meeting_topic: 'Планёрка', meeting_start_time: new Date().toISOString(), summary_last_modified_time: 't1' },
    ]),
    getSummary: jest.fn().mockResolvedValue({ summary_title: 'Планёрка', summary_content: 'Итоги' }),
    getRecordingFiles: jest.fn().mockResolvedValue(null),
    downloadText: jest.fn(),
  };
  const service = new ZoomSyncService(prisma as never, api as never);
  return { prisma, api, service };
}

describe('ZoomSyncService', () => {
  it('создаёт встречу из нового саммари без поиска поручений', async () => {
    const { prisma, service } = setup();
    await expect(service.pullChanges('e1')).resolves.toEqual({ imported: 1, updated: 0 });
    expect(prisma.meeting.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ title: 'Планёрка', zoomMeetingUuid: 'u1', rawSummary: 'Итоги', latestSummary: 'Итоги', createdById: 'e1' }),
    });
    expect(prisma.zoomSyncItem.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ create: expect.objectContaining({ status: ZoomSyncStatus.SYNCED, meetingId: 'm1', summaryModifiedAt: 't1' }) }),
    );
    expect(prisma.zoomConnection.update).toHaveBeenCalledWith({ where: { employeeId: 'e1' }, data: expect.objectContaining({ lastError: null }) });
  });

  it('правка саммари в Zoom обновляет latestSummary, rawSummary не трогает', async () => {
    const { prisma, api, service } = setup();
    prisma.zoomSyncItem.findMany.mockResolvedValue([
      { meetingUuid: 'u1', status: ZoomSyncStatus.SYNCED, summaryModifiedAt: 't0', meetingId: 'm1', summaryHash: 'old', transcriptSyncedAt: new Date() },
    ]);
    api.getSummary.mockResolvedValue({ summary_title: 'Планёрка', summary_content: 'Новые итоги' });
    await expect(service.pullChanges('e1')).resolves.toEqual({ imported: 0, updated: 1 });
    expect(prisma.meeting.update).toHaveBeenCalledWith({ where: { id: 'm1' }, data: { title: 'Планёрка', latestSummary: 'Новые итоги' } });
    expect(prisma.meeting.create).not.toHaveBeenCalled();
  });

  it('пустое саммари — ждём, встречу не создаём', async () => {
    const { prisma, api, service } = setup();
    api.getSummary.mockResolvedValue({ summary_title: 'Планёрка' });
    await expect(service.pullChanges('e1')).resolves.toEqual({ imported: 0, updated: 0 });
    expect(prisma.meeting.create).not.toHaveBeenCalled();
    expect(prisma.zoomSyncItem.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ status: ZoomSyncStatus.WAITING_FOR_CONTENT }) }));
  });

  it('ошибка одной встречи помечается FAILED и не останавливает прогон', async () => {
    const { prisma, api, service } = setup();
    api.getSummary.mockRejectedValue(new ZoomApiError(403, 4711, 'Invalid access token, does not contain scopes'));
    await expect(service.pullChanges('e1')).resolves.toEqual({ imported: 0, updated: 0 });
    expect(prisma.zoomSyncItem.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ create: expect.objectContaining({ status: ZoomSyncStatus.FAILED, errorMessage: expect.stringContaining('scopes') }) }),
    );
  });

  it('ошибка списка сохраняется в подключении', async () => {
    const { prisma, api, service } = setup();
    api.listSummaries.mockRejectedValue(new ZoomApiError(401, 124, 'Invalid access token.'));
    await expect(service.pullChanges('e1')).rejects.toThrow('Invalid access token.');
    expect(prisma.zoomConnection.update).toHaveBeenCalledWith({ where: { employeeId: 'e1' }, data: { lastError: 'Invalid access token.' } });
  });

  it('подтягивает расшифровку облачной записи и сохраняет сопоставление говорящих', async () => {
    const { prisma, api, service } = setup();
    api.getRecordingFiles.mockResolvedValue([{ file_type: 'TRANSCRIPT', status: 'completed', download_url: 'https://zoom.us/rec/t.vtt' }]);
    api.downloadText.mockResolvedValue('WEBVTT\n\n1\n00:00:01.000 --> 00:00:02.000\nАлия: Привет\n');
    prisma.meetingSegment.findMany.mockResolvedValue([{ speakerLabel: 'Алия', speakerEmployeeId: 'e7' }]);
    await service.pullChanges('e1');
    expect(prisma.meetingSegment.createMany).toHaveBeenCalledWith({
      data: [{ meetingId: 'm1', order: 0, startMs: 1000, endMs: 2000, speakerLabel: 'Алия', text: 'Привет', speakerEmployeeId: 'e7' }],
    });
    expect(prisma.zoomSyncItem.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ transcriptHash: expect.any(String) }) }));
  });

  it('без подключения ничего не делает', async () => {
    const { prisma, api, service } = setup();
    prisma.zoomConnection.findUnique.mockResolvedValue(null);
    await expect(service.pullChanges('e1')).resolves.toEqual({ imported: 0, updated: 0 });
    expect(api.listSummaries).not.toHaveBeenCalled();
  });
});
