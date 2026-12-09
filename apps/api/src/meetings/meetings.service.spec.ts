import { MeetingAnalysisService } from './meeting-analysis.service';
import { MeetingsService } from './meetings.service';
import { employeeMeetingWhere } from './meeting-access';
import { NotFoundException } from '@nestjs/common';

// Находка №7 пятого внешнего аудита (Stage 2, Phase L) —
// MeetingSegment.speakerEmployeeId существовал в схеме с Phase K, но ничем
// не заполнялся (грепом подтверждено — ни одного присвоения нигде в коде).
// updateSpeakers — единственное место, где руководитель уже вводит
// сопоставление "Speaker N" -> реальное имя (для enhancedSummary), поэтому
// именно здесь резолвим speakerEmployeeId, тем же EmployeeResolverService,
// что уже проверен в employee-resolver.service.spec.ts (сам резолвер здесь
// не перепроверяется — только то, что MeetingsService правильно его
// вызывает и правильно пишет результат в MeetingSegment).

function makeDeps(overrides: { employees?: { id: string; fullName: string }[]; resolutions?: Record<string, { status: string; employeeId: string | null }> } = {}) {
  const employees = overrides.employees ?? [{ id: 'e1', fullName: 'Иван Петров' }];
  const resolutions = overrides.resolutions ?? {};
  const prisma = {
    meeting: {
      findUnique: jest.fn().mockResolvedValue({ rawSummary: 'Саммари' }),
      update: jest.fn().mockResolvedValue({ id: 'm1' }),
    },
    employee: { findMany: jest.fn().mockResolvedValue(employees) },
    meetingSegment: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
  };
  const speakerSubstitution = { substitute: jest.fn().mockResolvedValue('Обновлённое саммари') };
  const employeeResolver = {
    resolve: jest.fn().mockImplementation((name: string) => Promise.resolve(resolutions[name] ?? { status: 'NOT_FOUND', employeeId: null })),
  };
  const service = new MeetingsService(prisma as any, {} as any, {} as any, {} as any, speakerSubstitution as any, employeeResolver as any);
  return { service, prisma, speakerSubstitution, employeeResolver };
}

describe('MeetingsService.updateSpeakers — сопоставление спикеров с сотрудниками (Stage 2, Phase L)', () => {
  it('имя резолвится (RESOLVED) — MeetingSegment.updateMany вызывается с найденным employeeId', async () => {
    const { service, prisma, employeeResolver } = makeDeps({
      resolutions: { 'Иван Петров': { status: 'RESOLVED', employeeId: 'e1' } },
    });

    await service.updateSpeakers('m1', { 'Speaker 1': 'Иван Петров' });

    expect(employeeResolver.resolve).toHaveBeenCalledWith('Иван Петров', [{ id: 'e1', fullName: 'Иван Петров' }]);
    expect(prisma.meetingSegment.updateMany).toHaveBeenCalledWith({
      where: { meetingId: 'm1', speakerLabel: 'Speaker 1' },
      data: { speakerEmployeeId: 'e1' },
    });
  });

  it('имя не резолвится (NOT_FOUND/AMBIGUOUS) — speakerEmployeeId выставляется в null, updateSpeakers всё равно успешен', async () => {
    const { service, prisma } = makeDeps(); // resolutions по умолчанию NOT_FOUND

    const result = await service.updateSpeakers('m1', { 'Speaker 1': 'Внешний гость' });

    expect(prisma.meetingSegment.updateMany).toHaveBeenCalledWith({ where: { meetingId: 'm1', speakerLabel: 'Speaker 1' }, data: { speakerEmployeeId: null } });
    expect(result).toEqual({ id: 'm1' });
  });

  // РЕГРЕССИЯ находки №5 шестого внешнего аудита (Stage 2, Phase M) —
  // раньше AMBIGUOUS/NOT_FOUND просто пропускался, оставляя УЖЕ
  // проставленный ранее (теперь неверный) speakerEmployeeId на сегментах.
  it('РЕГРЕССИЯ находки №5 — переисправление "Speaker 1" на нерезолвящееся имя очищает ранее проставленный speakerEmployeeId', async () => {
    const { service, prisma } = makeDeps({
      resolutions: { 'Внешний клиент': { status: 'AMBIGUOUS', employeeId: null } },
    });

    await service.updateSpeakers('m1', { 'Speaker 1': 'Внешний клиент' });

    expect(prisma.meetingSegment.updateMany).toHaveBeenCalledWith({ where: { meetingId: 'm1', speakerLabel: 'Speaker 1' }, data: { speakerEmployeeId: null } });
  });

  it('несколько говорящих — каждый резолвится и обновляется независимо', async () => {
    const { service, prisma } = makeDeps({
      employees: [
        { id: 'e1', fullName: 'Иван Петров' },
        { id: 'e2', fullName: 'Жанна Смирнова' },
      ],
      resolutions: {
        'Иван Петров': { status: 'RESOLVED', employeeId: 'e1' },
        'Жанна Смирнова': { status: 'RESOLVED', employeeId: 'e2' },
      },
    });

    await service.updateSpeakers('m1', { 'Speaker 1': 'Иван Петров', 'Speaker 2': 'Жанна Смирнова' });

    expect(prisma.meetingSegment.updateMany).toHaveBeenCalledWith({ where: { meetingId: 'm1', speakerLabel: 'Speaker 1' }, data: { speakerEmployeeId: 'e1' } });
    expect(prisma.meetingSegment.updateMany).toHaveBeenCalledWith({ where: { meetingId: 'm1', speakerLabel: 'Speaker 2' }, data: { speakerEmployeeId: 'e2' } });
  });

  it('сбой резолва спикеров (best-effort) не мешает основному ответу updateSpeakers', async () => {
    const { service, prisma, employeeResolver } = makeDeps();
    employeeResolver.resolve.mockRejectedValue(new Error('db down'));

    await expect(service.updateSpeakers('m1', { 'Speaker 1': 'Иван Петров' })).resolves.toEqual({ id: 'm1' });

    expect(prisma.meeting.update).toHaveBeenCalled();
  });

  it('пустой speakerNames — резолвер не вызывается вовсе', async () => {
    const { service, employeeResolver } = makeDeps();

    await service.updateSpeakers('m1', {});

    expect(employeeResolver.resolve).not.toHaveBeenCalled();
  });
});

// РЕГРЕССИЯ находки №4 седьмого внешнего аудита (Stage 2, Phase N, "Plaud
// summary freshness") — раньше latestSummary не существовал вообще,
// извлечение задач всегда смотрело на замороженную rawSummary, даже если
// Plaud с тех пор обновил содержимое встречи.
describe('MeetingsService.extractTasks — источник саммари (Stage 2, Phase N)', () => {
  it('без enhancedSummary, но с latestSummary — извлечение задач использует latestSummary, не rawSummary', async () => {
    const prisma = {
      meeting: {
        findUnique: jest.fn().mockResolvedValue({
          title: 'Встреча',
          meetingDate: new Date('2026-09-01'),
          rawSummary: 'исходное',
          latestSummary: 'обновлённое с Plaud',
          enhancedSummary: null,
          speakerNames: null,
          createdBy: { fullName: 'Арман Ким' },
        }),
      },
      meetingSegment: { findMany: jest.fn().mockResolvedValue([]) },
      employee: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const extraction = { extract: jest.fn().mockResolvedValue([]) };
    const audit = { log: jest.fn() };
    const service = new MeetingsService(prisma as any, audit as any, {} as any, extraction as any, {} as any, {} as any, new MeetingAnalysisService(prisma as any));

    await service.extractTasks('m1', 'viewer1');

    expect(extraction.extract).toHaveBeenCalledWith(expect.objectContaining({ summary: 'обновлённое с Plaud', meetingTitle: 'Встреча', transcript: [] }));
  });
});

// roadmap v13, MUST-FIX #1 (23.09.2026) — "О чём последняя запись из
// Plaud?" раньше мог получить вручную заведённую встречу, потому что
// findAll() не различал источник вообще.
describe('MeetingsService.findAll — фильтр по источнику (roadmap v13, MUST-FIX #1)', () => {
  function makeFindAllDeps() {
    const prisma = { meeting: { findMany: jest.fn().mockResolvedValue([]) } };
    const service = new MeetingsService(prisma as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    return { service, prisma };
  }

  it('без аргумента (как вызывает MeetingsController) — без where, все встречи', async () => {
    const { service, prisma } = makeFindAllDeps();

    await service.findAll();

    expect(prisma.meeting.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: undefined }));
  });

  it("source='all' — явно то же самое, без where", async () => {
    const { service, prisma } = makeFindAllDeps();

    await service.findAll('all');

    expect(prisma.meeting.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: undefined }));
  });

  it("source='plaud' — where на plaudRecordingId IS NOT NULL", async () => {
    const { service, prisma } = makeFindAllDeps();

    await service.findAll('plaud');

    expect(prisma.meeting.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { plaudRecordingId: { not: null } } }));
  });
});

// Доступ сотрудника к встречам (владелец 09.12.2026): только встречи, где он
// исполнитель, автор или наблюдатель хотя бы одной задачи, и только саммари.
describe('MeetingsService — доступ сотрудника к встречам по его задачам', () => {
  const employee = { id: 'e1', email: 'e1', role: 'EMPLOYEE' } as any;
  const owner = { id: 'o1', email: 'o1', role: 'OWNER' } as any;
  const admin = { id: 'a1', email: 'a1', role: 'ADMIN' } as any;

  function makeAccessDeps(meeting: unknown = { id: 'm1', title: 'Планёрка', rawSummary: 'Саммари', speakerNames: { 'Speaker 1': 'Иван' }, audioUrl: 'rec.mp3', tasks: [] }) {
    const prisma = {
      meeting: {
        findMany: jest.fn().mockResolvedValue([{ id: 'm1', title: 'Планёрка', _count: { proposals: 3 } }]),
        findFirst: jest.fn().mockResolvedValue(meeting),
      },
    };
    const audit = { log: jest.fn().mockResolvedValue(undefined) };
    const service = new MeetingsService(prisma as any, audit as any, {} as any, {} as any, {} as any, {} as any);
    return { service, prisma, audit };
  }

  it('условие доступа: исполнитель, автор или наблюдатель задачи из встречи или её подзадачи', () => {
    const involved = { OR: [{ assigneeId: 'e1' }, { creatorId: 'e1' }, { watchers: { some: { employeeId: 'e1' } } }] };
    expect(employeeMeetingWhere('e1')).toEqual({ tasks: { some: { OR: [involved, { subtasks: { some: involved } }] } } });
  });

  it('список для сотрудника — только встречи с его задачами, без счётчика поручений', async () => {
    const { service, prisma } = makeAccessDeps();
    const list = await service.findAll('all', employee);
    expect(prisma.meeting.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: employeeMeetingWhere('e1') }));
    expect(list[0].pendingProposals).toBe(0);
  });

  it('список для руководителя и администратора — все встречи, как раньше', async () => {
    for (const user of [owner, admin]) {
      const { service, prisma } = makeAccessDeps();
      const list = await service.findAll('all', user);
      expect(prisma.meeting.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: undefined }));
      expect(list[0].pendingProposals).toBe(3);
    }
  });

  it('фильтр по источнику сохраняется и для сотрудника', async () => {
    const { service, prisma } = makeAccessDeps();
    await service.findAll('plaud', employee);
    expect(prisma.meeting.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { plaudRecordingId: { not: null }, ...employeeMeetingWhere('e1') } }),
    );
  });

  it('встреча для сотрудника — с условием доступа и только саммари', async () => {
    const { service, prisma, audit } = makeAccessDeps();
    const meeting = await service.findOne('m1', employee);
    expect(prisma.meeting.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'm1', ...employeeMeetingWhere('e1') } }));
    expect(meeting).toEqual(expect.objectContaining({ rawSummary: 'Саммари', speakerNames: null, audioUrl: null }));
    expect(audit.log).toHaveBeenCalledWith('e1', 'READ', 'Meeting', 'm1');
  });

  it('встреча без задач сотрудника — 404, обращение не журналируется', async () => {
    const { service, audit } = makeAccessDeps(null);
    await expect(service.findOne('m1', employee)).rejects.toBeInstanceOf(NotFoundException);
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('встреча для руководителя — без условия и целиком', async () => {
    const { service, prisma } = makeAccessDeps();
    const meeting = await service.findOne('m1', owner);
    expect(prisma.meeting.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'm1' } }));
    expect(meeting).toEqual(expect.objectContaining({ speakerNames: { 'Speaker 1': 'Иван' }, audioUrl: 'rec.mp3' }));
  });
});
