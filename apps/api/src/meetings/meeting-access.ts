import type { Prisma } from '@prisma/client';

// Доступ к встречам (владелец 09.12.2026). Руководитель и администраторы
// видят все встречи, как раньше. Сотрудник — только те, по которым у него
// есть хотя бы одна задача: он исполнитель, автор или наблюдатель задачи,
// поставленной из этой встречи, или её подзадачи. У такой встречи
// сотруднику доступно только саммари — без имён говорящих, аудио, разбора
// и поручений (см. MeetingsService.findOne и MeetingsController).
export function employeeMeetingWhere(employeeId: string): Prisma.MeetingWhereInput {
  const involved: Prisma.TaskWhereInput = {
    OR: [{ assigneeId: employeeId }, { creatorId: employeeId }, { watchers: { some: { employeeId } } }],
  };
  return { tasks: { some: { OR: [involved, { subtasks: { some: involved } }] } } };
}
