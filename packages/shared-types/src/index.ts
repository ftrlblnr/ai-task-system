// Типы, общие для apps/api и apps/web. Дублируют форму Prisma-enum'ов и
// select-проекций API вручную (пакет не зависит от @prisma/client), чтобы
// Prisma не тянулась в браузерный бандл web-приложения.

// Ролевая модель 20.10.2026: руководитель (один), администратор (всё, кроме
// «Стола руководителя»), пользователь.
export type Role = 'OWNER' | 'ADMIN' | 'EMPLOYEE';

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: 'Руководитель',
  ADMIN: 'Администратор',
  EMPLOYEE: 'Пользователь',
};

export const MANAGER_ROLES: readonly Role[] = ['OWNER', 'ADMIN'];

export function isManagerRole(role: Role | undefined | null): boolean {
  return role === 'OWNER' || role === 'ADMIN';
}

export type EmployeeStatus = 'ACTIVE' | 'INACTIVE';

export type TaskStatus =
  | 'DRAFT'
  | 'NEW'
  | 'IN_PROGRESS'
  | 'IN_REVIEW'
  | 'DONE'
  | 'RETURNED'
  | 'CANCELLED';

export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

// Раздел 12 ТЗ: уровни, а не проценты — самооценка LLM плохо
// откалибрована, показывать ложную точность пользователю не нужно.
export type ConfidenceLevel = 'HIGH' | 'MEDIUM' | 'LOW';

export interface EmployeeSummary {
  id: string;
  fullName: string;
  // Приходит только руководству и только с ?includeInactive=1 имеет смысл.
  status?: EmployeeStatus;
}

// TaskListItem.assignee (владелец 30.09.2026) — направление нужно только
// для клиентского фильтра задач по org-unit в kanban-board.tsx; creator/
// author/watchers остаются на обычном EmployeeSummary, им direction не
// нужен.
export interface TaskAssigneeSummary extends EmployeeSummary {
  direction: { id: string; title: string } | null;
}

export interface TaskProfileSummary {
  id: string;
  category: string;
  type: string;
}

export interface TaskListItem {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  aiConfidence: ConfidenceLevel | null;
  createdAt: string;
  taskProfile: TaskProfileSummary | null;
  assignee: TaskAssigneeSummary | null;
  creator: EmployeeSummary;
  // Подзадачи (владелец 08.09.2026) — только счётчики в списке, полный
  // список только в TaskDetail.subtasks.
  subtaskCount: number;
  subtaskDoneCount: number;
  // Вычисляемый признак (аудит 10.09.2026, п. 2.1), не статус — dueDate в
  // прошлом и status не DONE/CANCELLED. Раньше был отдельным хранимым
  // TaskStatus.OVERDUE, который крон перетирал поверх статуса, только что
  // выставленного сотрудником (IN_PROGRESS и т.п.).
  isOverdue: boolean;
  // Создана ассистентом (дизайн-система «Адъютант», владелец 04.10.2026) —
  // производная от sourceExecutionId != null на бэкенде (TasksService.
  // toListItem), не угадывается на фронте.
  fromAgent: boolean;
  // Название встречи-источника, если есть (та же дизайн-система) — только
  // title, не полный объект sourceMeeting (тот доступен лишь в TaskDetail).
  source: string | null;
}

export interface TaskSubtaskSummary {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  assignee: EmployeeSummary | null;
}

export interface TaskComment {
  id: string;
  body: string;
  createdAt: string;
  author: EmployeeSummary;
}

export interface TaskHistoryEntry {
  id: string;
  field: string;
  oldValue: string | null;
  newValue: string | null;
  createdAt: string;
  changedBy: EmployeeSummary;
}

export interface MeetingRef {
  id: string;
  title: string;
  meetingDate: string;
}

export interface TaskDetail extends TaskListItem {
  description: string | null;
  // Раздел 9 ТЗ: источник — встреча (только заголовок+дата, не сам
  // протокол) + точный таймкод + краткий контекст происхождения задачи,
  // безопасный для показа исполнителю.
  sourceMeeting: MeetingRef | null;
  sourceTimestamp: string | null;
  sourceContext: string | null;
  // Заполнен, только если сама эта задача — подзадача (владелец 08.09.2026).
  parentTask: { id: string; title: string } | null;
  subtasks: TaskSubtaskSummary[];
  // Наблюдатели — видят задачу и получают уведомления, не входят в RBAC
  // смены статуса (модель «один ответственный + наблюдатели», не
  // множественное назначение).
  watchers: EmployeeSummary[];
  comments: TaskComment[];
  history: TaskHistoryEntry[];
}

export interface EmployeeProfile {
  id: string;
  fullName: string;
  photoUrl: string | null;
  email: string;
  telegramId: string | null;
  status: EmployeeStatus;
  role: Role;
  positionId: string | null;
  position: { id: string; title: string } | null;
  directionId: string | null;
  direction: { id: string; title: string } | null;
  createdAt: string;
}

export interface Position {
  id: string;
  title: string;
}

export interface Direction {
  id: string;
  title: string;
}

export interface Competency {
  id: string;
  name: string;
  description: string;
}

export interface EmployeeCompetencyEntry {
  description: string | null;
  competency: { id: string; name: string; description: string };
}

export interface EmployeeDetail extends EmployeeProfile {
  competencies: EmployeeCompetencyEntry[];
}

export interface CreateEmployeeInput {
  fullName: string;
  email: string;
  password: string;
  positionId?: string;
  directionId?: string;
  role?: Role;
}

export interface CreateTaskInput {
  title: string;
  description?: string;
  taskProfileId?: string;
  assigneeId?: string;
  // Подзадача — обычная задача с parentTaskId (владелец 08.09.2026, по
  // образцу Linear/Asana). Один уровень вложенности проверяет бэкенд.
  parentTaskId?: string;
  priority?: TaskPriority;
  dueDate?: string;
  sourceMeetingId?: string;
  sourceTimestamp?: string;
  sourceContext?: string;
  // Заполняется при постановке задач из саммари встречи (владелец
  // 09.09.2026) — уверенность Claude в этом черновике. При обычном ручном
  // создании не передаётся.
  aiConfidence?: ConfidenceLevel;
}

export interface MeetingSummary {
  id: string;
  title: string;
  meetingDate: string;
  createdBy: EmployeeSummary;
  createdAt: string;
  // Заполнено только у встреч, импортированных синхронизацией Plaud
  // (владелец 08.09.2026) — null у вручную созданных.
  plaudRecordingId: string | null;
  // Заполнено у встреч, импортированных из Zoom (владелец 30.11.2026).
  zoomMeetingUuid?: string | null;
  // Неутверждённые поручения разбора «Найти поручения» (только в списке).
  pendingProposals?: number;
}

export interface MeetingTaskRef {
  id: string;
  title: string;
  status: TaskStatus;
  sourceTimestamp: string | null;
}

export interface MeetingDetail extends MeetingSummary {
  rawSummary: string;
  enhancedSummary: string | null;
  // "Speaker N" -> реальное имя (владелец 09.09.2026) — из чего пересчитан
  // enhancedSummary. Null, пока имена не заданы.
  speakerNames: Record<string, string> | null;
  audioUrl: string | null;
  tasks: MeetingTaskRef[];
}

// Поручения из встреч (AGENT_AND_MEETINGS.md, часть B) — разбор по кнопке.
export type MeetingAnalysisStatus = 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED';

// «Speaker 2 — это …»: подсказка шага «говорящие». applied — имена
// применены сами (модель уверена во всех метках).
export interface MeetingSpeakerSuggestion {
  label: string;
  employeeId: string | null;
  name: string | null;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  applied: boolean;
}

// GET /meetings/:id/analysis → { run: MeetingAnalysisState | null }.
export interface MeetingAnalysisState {
  runId: string;
  status: MeetingAnalysisStatus;
  hadTranscript: boolean;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
  // Запись изменилась с последнего успешного разбора.
  inputChanged: boolean;
  speakerSuggestions: MeetingSpeakerSuggestion[] | null;
}

export type MeetingProposalStatus = 'PROPOSED' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED';

export interface MeetingProposal {
  id: string;
  status: MeetingProposalStatus;
  version: number;
  order: number;
  title: string;
  description: string | null;
  // Как исполнитель прозвучал в записи — подсказка, если не сопоставлен.
  assigneeRawText: string | null;
  dueDate: string | null;
  priority: TaskPriority | null;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  sourceContext: string;
  sourceTimestamp: string | null;
  assignee: { id: string; fullName: string } | null;
  similarTask: { id: string; title: string; status: TaskStatus } | null;
  task: { id: string; title: string; status: TaskStatus } | null;
}

// GET /meetings/:id/proposals
export interface MeetingProposalsResponse {
  run: MeetingAnalysisState | null;
  hasTranscript: boolean;
  proposals: MeetingProposal[];
}

export type ApproveMeetingProposalResult =
  | { id: string; status: 'APPROVED'; taskId: string }
  | { id: string; error: 'NOT_FOUND' | 'ALREADY_DECIDED' | 'VERSION_CONFLICT' | 'TASK_CREATE_FAILED'; message: string };

export interface CreateMeetingInput {
  title: string;
  meetingDate: string;
  rawSummary: string;
}

export interface UpdateMeetingSpeakersInput {
  speakerNames: Record<string, string>;
}

// Извлечение задач из саммари встречи (владелец 09.09.2026) — эфемерный
// черновик, тот же принцип, что VoiceTaskDraft: ничего не пишется в БД,
// пока руководитель не отредактирует и не подтвердит в модалке ревью.
export interface MeetingTaskDraft {
  title: string;
  description: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  dueDate: string | null;
  priority: TaskPriority | null;
  confidence: ConfidenceLevel;
  // Короткая цитата/пересказ фрагмента саммари, откуда взята задача.
  sourceContext: string;
}

export interface ExtractMeetingTasksResponse {
  drafts: MeetingTaskDraft[];
}

export interface TelegramInvite {
  token: string;
  expiresAt: string;
  deepLink: string | null;
}

// Владелец 08.09.2026 — self-service сброс пароля, тот же UX, что у
// TelegramInvite выше (сгенерировать ссылку, передать сотруднику лично).
export interface PasswordResetLink {
  link: string;
  expiresAt: string;
}

// Календарь руководителя (раздел 14.2 ТЗ / Адъютант, 28.08.2026) —
// двусторонне синхронизирован с Google Calendar.
export type EventStatus = 'DRAFT' | 'CONFIRMED' | 'CANCELLED';

export interface CalendarEvent {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  startAt: string;
  endAt: string;
  allDay: boolean;
  status: EventStatus;
  googleEventId: string | null;
  lastSyncedAt: string | null;
  createdAt: string;
  // Участники встречи (владелец 09.09.2026) — назначает только руководитель.
  participants: EmployeeSummary[];
}

export interface CreateEventInput {
  title: string;
  description?: string;
  location?: string;
  startAt: string;
  endAt: string;
  allDay?: boolean;
  status?: EventStatus;
}

export interface AddEventParticipantInput {
  employeeId: string;
}

// Синхронизация встреч из Plaud (владелец 08.09.2026). В отличие от
// GoogleCalendarStatus, здесь нет configured/clientId — self-service
// регистрации OAuth-приложения у Plaud для этого сценария нет (владелец
// 09.09.2026), используется публичный клиент официальных @plaud-ai/cli/mcp.
// Встречи из Zoom (владелец 30.11.2026): приложение Server-to-Server OAuth.
export interface ZoomStatus {
  connected: boolean;
  connectedAt?: string;
  lastSyncAt?: string | null;
  lastError?: string | null;
  lastItemError?: string | null;
  accountId?: string;
}

export interface PlaudStatus {
  connected: boolean;
  connectedAt?: string;
  lastSyncAt?: string | null;
}

// Голосовой режим Mini App (раздел 14.2 ТЗ / Адъютант) — POST /voice/parse.
// Действие выполняется сервером В ТОМ ЖЕ запросе (владелец 10.09.2026,
// аудит п. 2.11: раньше /voice/parse только возвращал черновик, а
// POST/PATCH/DELETE был отдельным запросом с фронтенда — если сеть
// падала между ними, Whisper+Claude уже оплачены, а задача не создана).
// Поля черновика подобраны так, чтобы бэкенду было удобно собрать из них
// тело мутации без доп. маппинга (см. CreateTaskInput/CreateEventInput
// выше) — сам черновик остаётся в VoiceActionResult ниже для текста в чате.
//
// Создание/редактирование/удаление объединены в ОДИН тип на задачу и ОДИН
// на событие (action: create/update/delete), а не в 6 отдельных типов —
// владелец 09.09.2026: Anthropic отклоняет строгую tool-схему с "The
// compiled grammar is too large" при большом числе крупных веток в схеме
// инструмента (было 7 веток: task/event/update_task/delete_task/
// update_event/delete_event/chat — сократили до 3).
//
// title/description/location — пустая строка "" означает "не упомянуто,
// не менять" при action='update', и одновременно "нет значения" при
// action='create' (для новой задачи/встречи это одно и то же). Остальные
// nullable-поля (assigneeId/dueDate/priority/startAt/endAt/allDay) — null
// означает то же самое. Голосовая ОЧИСТКА уже заполненного поля не
// поддерживается в этом заходе (осознанное упрощение) — только установка
// нового значения. Удаление (action='delete') выполняется сразу, без
// дополнительного подтверждения — владелец 10.09.2026: "по удалению давай
// доверять", сознательное решение после практической проверки (ранее
// требовало кнопок "Удалить"/"Отмена" в чате — распознавание речи было
// признано ненадёжной границей для необратимого действия; теперь риск
// принят, undo в течение 30 секунд остаётся подстраховкой, см. UndoInfo
// на фронтенде).
export interface VoiceTaskActionDraft {
  type: 'task_action';
  action: 'create' | 'update' | 'delete';
  targetTaskId: string; // '' при action='create' — задачи ещё не существует
  targetTitle: string; // для update/delete — название для текста подтверждения; для create совпадает с title
  title: string;
  description: string;
  assigneeId: string | null;
  assigneeName: string | null; // резолвит сервер, не поле схемы инструмента
  // Stage 2, Phase I (владелец 21.09.2026, "Employee Resolver") —
  // независимая от модели перепроверка assigneeId на бэкенде; фронтенд
  // их не использует напрямую, только зеркалит форму ответа.
  assigneeMentioned: boolean;
  assigneeRawText: string;
  dueDate: string | null;
  priority: TaskPriority | null;
  // Заполнено, если диктовка начата со страницы встречи (владелец
  // 09.09.2026, /voice?meetingId=...) и action='create' — сервер сам
  // проставляет, не поле схемы инструмента Claude.
  sourceMeetingId: string | null;
}

export interface VoiceEventActionDraft {
  type: 'event_action';
  action: 'create' | 'update' | 'delete';
  targetEventId: string; // '' при action='create'
  targetTitle: string;
  title: string;
  description: string;
  location: string;
  startAt: string | null;
  endAt: string | null;
  allDay: boolean | null;
  // При action='create' — начальный список участников; при 'update' —
  // кого добавить. removeParticipantIds имеет смысл только при 'update'.
  addParticipantIds: string[];
  addParticipantNames: string[];
  removeParticipantIds: string[];
  removeParticipantNames: string[];
}

// Не всё сказанное — попытка поставить задачу/событие: вопрос, реплика,
// реакция на предыдущий ответ, неразборчивая запись. Раньше на это тоже
// создавалась задача-заглушка («Уточнить формулировку») — владелец
// 07.09.2026 указал, что ожидал живой ответ, а не мусор в списке задач.
export interface VoiceChatReply {
  type: 'chat';
  reply: string;
}

export type VoiceDraft = VoiceTaskActionDraft | VoiceEventActionDraft | VoiceChatReply;

// Итог выполнения ОДНОГО черновика (владелец 10.09.2026, аудит п. 2.11) —
// draft здесь тот же обогащённый черновик (assigneeName и т.п.), которым
// фронтенд уже умел пользоваться для текста в чате до перехода на
// серверное исполнение; ok/error/*Id/undoToken — новое, описывает, что
// реально произошло. taskId/eventId — id созданной/изменённой/удалённой
// записи (для create — новый, для update/delete — тот же, что
// targetTaskId/targetEventId в draft), null только при ok=false.
//
// undoToken (Stage 2, Phase H.4, внешний аудит 21.09.2026, "trusted
// server-side undo") — заменил прежнее поле `previous`. Раньше сервер
// отдавал клиенту снимок "до" (TaskRevertPayload/EventRevertPayload), и
// клиент сам хранил его 30 секунд и присылал обратно в POST /voice/undo —
// клиент был authoritative источником отката. Теперь сервер сам создаёт
// и хранит запись отката (UndoRecord) сразу после мутации, клиенту
// достаётся только непрозрачный id этой записи — заполнен только при
// action='create'/'update' и ok=true (delete/ошибка/chat — отменять
// нечего, undoToken: null).
export interface VoiceTaskActionResult {
  type: 'task_action';
  draft: VoiceTaskActionDraft;
  ok: boolean;
  error: string | null;
  taskId: string | null;
  undoToken: string | null;
}
export interface VoiceEventActionResult {
  type: 'event_action';
  draft: VoiceEventActionDraft;
  ok: boolean;
  error: string | null;
  eventId: string | null;
  undoToken: string | null;
  // Stage 2, Phase M (внешний аудит 21.09.2026, "participant operations
  // могут проглатываться") — событие может быть успешно создано/изменено
  // (ok:true), но отдельные addParticipant/removeParticipant — упасть
  // (например, сотрудник уже удалён). Раньше это никак не отражалось в
  // ответе — пользователь думал, что все указанные участники добавлены.
  // null — все участники обработаны без ошибок (или участников не было).
  warning: string | null;
}
export interface VoiceChatResult {
  type: 'chat';
  reply: string;
}

export type VoiceActionResult = VoiceTaskActionResult | VoiceEventActionResult | VoiceChatResult;

// results: массив, не одиночный результат (владелец 10.09.2026, найдено в
// проде: "удали встречу с Петром и создай новую на пятницу" в одной
// аудиозаписи — агент удалил встречу, а создание терялось, потому что
// схема инструмента физически могла вернуть только ОДНО действие за раз).
// Один элемент на каждую самостоятельную команду в транскрипте, в порядке
// произнесения — уже ВЫПОЛНЕННую сервером (см. комментарий у
// VoiceTaskActionDraft про п. 2.11), фронтенд только отображает; сбой
// одного действия (ok=false) не блокирует остальные. Для обычной
// однозадачной заметки — массив из одного элемента, как раньше.
export interface VoiceParseResponse {
  transcript: string;
  confidence: ConfidenceLevel;
  clarificationNeeded: boolean;
  clarificationReason: string | null;
  results: VoiceActionResult[];
  // Stage 2, Phase H — аддитивные поля: голос и текст пишут в одну ленту
  // (Conversation/Message/MessagePart, см. комментарий у ConversationMessage
  // ниже). apps/web (отдельная страница /voice) продолжает работать на
  // полях выше, эти новые не трогая. apps/miniapp (объединённый экран
  // «Ассистент») добавляет userMessage/assistantMessage в тот же messages
  // state, что и обычная отправка текста — тот же ConversationMessage,
  // тот же MessagePartRenderer.
  //
  // null (Stage 2, Phase H.1, аудит 20.09.2026, P1) — редкий сбой
  // сохранения истории ПОСЛЕ того, как реальное действие (results) уже
  // выполнено, не должен превращать успешное действие в ошибку для
  // клиента. В этом случае фронтенд просто не добавляет голосовую реплику
  // в общую ленту, results отображаются как обычно.
  conversationId: string | null;
  userMessage: ConversationMessage | null;
  assistantMessage: ConversationMessage | null;
}

// POST /voice/undo (Stage 2, Phase H.1 → H.4) — заменяет прежний
// POST /voice/messages: тот принимал от клиента произвольный текст и
// записывал его в общую ленту с ролью ASSISTANT (conversation-history
// poisoning). Phase H.1 заменила это структурированным описанием отката
// (kind/action/id/previous/...), которое сервер сам выполнял, но клиент
// оставался authoritative источником rollback-данных. Phase H.4 (внешний
// аудит 21.09.2026, "trusted server-side undo") убрала и это: клиент
// присылает только непрозрачный undoToken (id серверной записи
// UndoRecord, созданной сразу после мутации) — сам откат выполняется по
// данным, которые сервер сохранил тогда же, не по тому, что прислал
// клиент сейчас.
export interface VoiceUndoInput {
  undoToken: string;
}

export interface VoiceUndoResponse {
  ok: boolean;
  error: string | null;
  // Stage 2, Phase N (внешний аудит 21.09.2026, "undo participant
  // consistency") — заполнено, когда основной откат (поля/create-remove)
  // прошёл успешно (ok:true), но часть операций с участниками события не
  // откатилась — UndoRecord в этом случае помечен PARTIAL, не COMPLETED.
  warning: string | null;
}

// --- Assistant Chat (Stage 2, владелец 15.09.2026) --------------------------
// Полноценный AI-чат (GET/POST /assistant/conversations[...]). С Phase H
// (18.09.2026) voice-путь (VoiceParseResponse выше) пишет в ту же ленту —
// userMessage/assistantMessage в VoiceParseResponse используют
// ConversationMessage/MessagePart ниже, а не отдельный формат. task_card/
// event_card/tool_activity получили реальных
// producer'ов в Phase C (tool-calling); file по-прежнему без формы данных —
// ждёт Phase F (upload/generation). role/status/type — строчные строки;
// AssistantChatController переводит Prisma-enum'ы (заглавные) в них на
// границе HTTP (apps/api/src/assistant/assistant-response.mapper.ts) —
// AssistantChatService работает с Prisma-представлением, эти типы видит
// только клиент.
export type MessagePartType = 'markdown' | 'task_card' | 'event_card' | 'file' | 'tool_activity' | 'error' | 'mail_plan_card' | 'mail_draft_card';

export interface MarkdownPartData {
  content: string;
}

export interface ErrorPartData {
  message: string;
}

export interface TaskCardData {
  taskId: string;
  title: string;
  status: string;
  dueDate: string | null;
  assignee: { id: string; name: string } | null;
  // Stage 2, Phase O (Meeting → Task workflow, 22.09.2026) — заполнено,
  // только если задача поставлена через create_task_from_meeting (не для
  // обычных get_tasks-карточек). timestamp/context — человекочитаемые,
  // зеркалят Task.sourceTimestamp/sourceContext на этой конкретной задаче.
  source?: {
    meetingId: string;
    meetingTitle: string;
    meetingDate: string;
    timestamp?: string | null;
    context?: string | null;
  } | null;
  // Единый агент A2: задачу только что изменил ассистент — что изменилось
  // («Срок: 25.10, 18:00 → 31.10, 18:00») и токен отмены для POST /voice/undo,
  // действует до undoExpiresAt (время сервера).
  changes?: { label: string; from: string | null; to: string | null }[];
  undoToken?: string | null;
  undoExpiresAt?: string | null;
}

export interface EventCardData {
  eventId: string;
  title: string;
  startAt: string;
  endAt: string;
  location: string | null;
  participants: { id: string; name: string }[];
  // Stage 2, Phase N (внешний аудит 21.09.2026, "event participant partial
  // failure не доходит до UI") — заполняется только когда карточка
  // построена из результата голосового действия и часть addParticipant/
  // removeParticipant упала (см. VoiceEventActionResult.warning); у обычных
  // карточек из get_events — всегда undefined. Хранится прямо в
  // MessagePart.data, поэтому переживает перезагрузку истории.
  warning?: string | null;
  // Единый агент A3: событие только что поставил/изменил ассистент —
  // что изменилось и токен отмены (POST /voice/undo), как у TaskCardData.
  changes?: { label: string; from: string | null; to: string | null }[];
  undoToken?: string | null;
  undoExpiresAt?: string | null;
}

export interface ToolActivityData {
  label: string;
}

// Phase F — вложение (upload через POST /files/upload). Скачивание —
// GET /files/:id/download (владение проверяется на бэкенде, fileId в руках
// клиента сам по себе не даёт права на файл).
export interface FilePartData {
  fileId: string;
  name: string;
  mimeType: string;
  size: number;
}

// Почта, этап 3 (23.10.2026) — ассистент предложил действия с письмами /
// подготовил письмо. Исполнение и отправка — только кнопкой в карточке;
// состояние карточка читает живьём по planId/draftId.
export interface MailPlanCardData {
  planId: string;
  mailboxId: string;
  mailboxAddress: string;
  actions: { type: string; count: number }[];
  itemCount: number;
}

export interface MailDraftCardData {
  draftId: string;
  mailboxId: string;
  mode: 'REPLY' | 'REPLY_ALL' | 'FORWARD';
  subject: string;
  to: string[];
}

export interface MessagePart {
  id: string;
  type: MessagePartType;
  order: number;
  data: MarkdownPartData | ErrorPartData | TaskCardData | EventCardData | ToolActivityData | FilePartData | MailPlanCardData | MailDraftCardData;
}

export type AssistantMessageRole = 'user' | 'assistant';
export type AssistantMessageStatus = 'pending' | 'streaming' | 'completed' | 'failed';

export interface ConversationMessage {
  id: string;
  conversationId: string;
  role: AssistantMessageRole;
  status: AssistantMessageStatus;
  clientRequestId: string | null;
  createdAt: string;
  updatedAt: string;
  parts: MessagePart[];
  // ARMS, фаза 3 — ответ навыка: под ним 👍/👎.
  skillRun?: SkillRunRef | null;
}

export interface ConversationSummary {
  id: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

// POST /assistant/conversations/:id/messages. clientRequestId — идемпотентность
// (Stage 2 §29): один и тот же id в повторной отправке (плохой интернет,
// двойной tap) не создаёт вторую пару сообщений на сервере.
export interface SendAssistantMessageInput {
  text: string;
  clientRequestId?: string;
  // Phase F — id уже загруженных через POST /files/upload FileArtifact.
  attachmentIds?: string[];
  // Редизайн web W2 — на что смотрит пользователь (панель агента).
  context?: AgentPageContext;
}

// Контекст страницы для панели агента. id — только подсказка: сервер сам
// загружает сущность с проверкой прав и молча пропускает контекст, если
// её нет или она чужая.
export const AGENT_PAGE_CONTEXT_KINDS = ['dashboard', 'task', 'mail', 'event', 'meeting', 'list'] as const;
export type AgentPageContextKind = (typeof AGENT_PAGE_CONTEXT_KINDS)[number];
export interface AgentPageContext {
  kind: AgentPageContextKind;
  id?: string;
  // kind: 'list' — раздел и фильтр, как их видит пользователь.
  route?: string;
  filter?: string;
}

// POST /files/upload — multipart, тело не описано здесь (сам файл, не
// JSON); это форма ответа.
export interface UploadedFileInfo {
  fileId: string;
  name: string;
  mimeType: string;
  size: number;
}

export interface SendAssistantMessageResponse {
  userMessage: ConversationMessage;
  assistantMessage: ConversationMessage;
}

// POST /assistant/conversations/:id/messages/stream (Stage 2 §14, Phase E)
// — внутренний, стабильный событийный контракт, не сырые события
// Anthropic/провайдера (спека: "позволит позже менять AI provider без
// переписывания UI"). message.completed несёт ПОЛНОЕ финальное сообщение —
// клиент на этом событии просто заменяет черновик авторитетным объектом,
// не сводит дельты вручную. Повторный part.started с тем же partId — сброс
// накопленного текста для него (редкий случай: модель начала отвечать
// текстом, потом решила вызвать инструмент).
export type StreamEvent =
  // userMessage (Phase F.2, 17.09.2026) — авторитетное user-сообщение с
  // сервера: клиент заменяет им свой optimistic-бабл сразу на этом
  // событии, тем же принципом, что message.completed уже делает для
  // ассистента (см. комментарий выше).
  | { event: 'message.started'; messageId: string; userMessage: ConversationMessage }
  | { event: 'part.started'; messageId: string; partId: string }
  | { event: 'part.delta'; messageId: string; partId: string; delta: string }
  | { event: 'part.completed'; messageId: string; partId: string; part: MessagePart }
  | { event: 'tool.started'; messageId: string; tool: string }
  | { event: 'tool.completed'; messageId: string; tool: string; label: string }
  | { event: 'message.completed'; messageId: string; message: ConversationMessage }
  | { event: 'message.failed'; messageId: string; error: string };

export interface GoogleCalendarStatus {
  connected: boolean;
  // Настроен ли OAuth-клиент (GoogleOAuthAppConfig, вводится владельцем в
  // личном кабинете) — не то же самое, что connected: без него кнопка
  // подключения всегда упадёт, UI показывает форму ввода вместо этого.
  configured: boolean;
  // clientId уже введён — показать в форме как "уже сохранено", без
  // повторного запроса секрета целиком (см. GoogleOAuthService.getPublicConfig).
  clientId?: string;
  googleAccountEmail?: string;
  connectedAt?: string;
  lastSyncAt?: string | null;
}

export interface SetGoogleOAuthConfigInput {
  clientId: string;
  clientSecret: string;
}

export interface LoginResponse {
  accessToken: string;
  user: {
    id: string;
    fullName: string;
    email: string;
    role: Role;
  };
}

// Временное окно самостоятельной регистрации (владелец 02.10.2026).
export interface RegistrationWindowStatus {
  isOpen: boolean;
  // Когда окно закроется само; null — без срока (или окно закрыто).
  closesAt: string | null;
}

export interface RegisterOptions {
  positions: Position[];
  directions: Direction[];
}

export interface RegisterInput {
  login: string;
  password: string;
  fullName: string;
  positionId?: string;
  directionId?: string;
}

// Stage 2, Phase R (Mail.ru Email Intelligence, 25.09.2026) — GET /mail/*.
// Почта синхронизируется в локальную БД; API/ассистент работают по ней.
export type MailSyncState = 'IDLE' | 'SYNCING' | 'ERROR' | 'PAUSED';

// Владелец 23.10.2026 — ящиков несколько (Mail.ru + корпоративный).
export type MailProviderKind = 'MAIL_RU' | 'IMAP';

export interface MailboxStatus {
  id: string;
  emailAddress: string;
  displayName: string | null;
  provider: MailProviderKind;
  imapHost: string;
  smtpHost: string;
  syncEnabled: boolean;
  syncState: MailSyncState;
  // Безопасный код последней ошибки (INVALID_CREDENTIALS/IMAP_DISABLED/TIMEOUT/TLS_ERROR/SYNC_FAILED/...).
  lastError: string | null;
  lastSyncedAt: string | null;
  initialDays: number;
  messageCount: number;
}

export interface MailStatus {
  mailboxes: MailboxStatus[];
}

export type MailFolderRole = 'INBOX' | 'SENT' | 'ARCHIVE' | 'DRAFTS' | 'JUNK' | 'TRASH' | 'OTHER';

// GET /mail/folder-tree — папки из синка с числом писем.
export interface MailFolderItem {
  id: string;
  path: string;
  role: MailFolderRole;
  delimiter: string | null;
  totalCount: number;
  unreadCount: number;
}

export interface ConnectMailboxInput {
  provider: MailProviderKind;
  emailAddress: string;
  appPassword: string;
  initialDays?: number;
  displayName?: string;
  login?: string;
  servers?: { imapHost: string; imapPort: number; imapSecure: boolean; smtpHost: string; smtpPort: number; smtpSecure: boolean };
}

export type EmailReplyStatus = 'AWAITING_MY_REPLY' | 'REPLIED' | 'NO_REPLY_REQUIRED' | 'AWAITING_THEIR_REPLY' | 'UNKNOWN';
export type EmailImportance = 'CRITICAL' | 'IMPORTANT' | 'NORMAL' | 'LOW';

// Release 2 — importance/category/needsReply/needsAction теперь nullable:
// null означает провалившуюся попытку анализа (EmailAnalysis.status=FAILED),
// не "ещё не анализировалось" (это отдельно — analysis: null на самом
// EmailListItem/EmailDetail ниже).
export interface EmailAnalysisSummary {
  summary: string | null;
  importance: EmailImportance | null;
  category: string | null;
  needsReply: boolean | null;
  needsAction: boolean | null;
  actionSummary: string | null;
  deadline: string | null;
}

export interface EmailListItem {
  id: string;
  mailboxId: string;
  folderId: string;
  threadId: string | null;
  subject: string | null;
  fromAddress: string;
  fromName: string | null;
  receivedAt: string | null;
  isRead: boolean;
  // Флаги сервера \Flagged / \Answered (почтовый клиент, 23.10.2026).
  isFlagged: boolean;
  isAnswered: boolean;
  isOutgoing: boolean;
  hasAttachments: boolean;
  thread: { replyStatus: EmailReplyStatus } | null;
  analysis: EmailAnalysisSummary | null;
  // Первые получатели (TO) — колонка «Кому» в Отправленных/Черновиках.
  recipients: { address: string; name: string | null }[];
}

export interface EmailListResponse {
  items: EmailListItem[];
  totalCount: number;
}

export interface EmailDetail extends EmailListItem {
  internetMessageId: string | null;
  sentAt: string | null;
  textBody: string | null;
  // Оригинальное оформление — показывается в изолированном iframe.
  htmlBody: string | null;
  bodyTruncated: boolean;
  folder: { id: string; role: MailFolderRole; path: string };
  recipients: { type: 'TO' | 'CC' | 'BCC'; address: string; name: string | null }[];
  // downloadable=false — байты вложения не сохранились (сбой при синке,
  // или письмо синхронизировано ещё в Release 1, где вложения не
  // скачивались вовсе) — UI показывает имя файла как обычный текст, не
  // ссылку.
  attachments: { id: string; fileName: string; mimeType: string | null; sizeBytes: number | null; downloadable: boolean }[];
  threadMessages: { id: string; subject: string | null; fromAddress: string; fromName: string | null; receivedAt: string | null; isOutgoing: boolean; isRead: boolean }[];
}

// Вкладка «Дайджест» (владелец 29.09.2026) — GET /mail/digests[/:id].
// importance/status здесь — строки, не EmailImportance/EmailAnalysisStatus:
// это содержимое EmailDigest.content (jsonb), записанное на момент сборки
// сводки, значения могут пережить будущее расширение enum'ов на бэкенде без
// правки этого типа.
export interface MailDigestListItem {
  id: string;
  periodFrom: string;
  periodTo: string;
  generatedAt: string;
  totalCount: number;
  importantCount: number;
}

export interface MailDigestListResponse {
  source: string;
  digests: MailDigestListItem[];
}

export interface MailDigestEmailItem {
  id: string;
  subject: string | null;
  fromAddress: string;
  fromName: string | null;
  receivedAt: string | null;
  analysis: {
    status: string;
    summary: string | null;
    importance: string | null;
    category: string | null;
    needsReply: boolean | null;
    needsAction: boolean | null;
  } | null;
}

export interface MailDigestDetail {
  source: string;
  id: string;
  periodFrom: string;
  periodTo: string;
  generatedAt: string;
  items: MailDigestEmailItem[];
}

// ============ Приёмная руководителя (ТЗ v1.0, 02.10.2026) ============

export type ReceptionRequestType = 'DECISION' | 'APPROVAL' | 'DISCUSSION' | 'HELP';
// ANSWERED/DELEGATED (владелец 20.10.2026) — закрыто без встречи: ответ
// текстом/голосом или «разберитесь сами».
export type ReceptionRequestStatus = 'WAITING' | 'CALLED' | 'COMPLETED' | 'ANSWERED' | 'DELEGATED' | 'REJECTED' | 'WITHDRAWN';
export type ReceptionEventType =
  | 'CREATED'
  | 'EDITED'
  | 'MOVED_TO_END'
  | 'REORDERED'
  | 'CALLED'
  | 'REJECTED'
  | 'WITHDRAWN'
  | 'COMPLETED'
  | 'RETURNED_TO_QUEUE'
  | 'ANSWERED'
  | 'DELEGATED';

export interface ReceptionRequestItem {
  id: string;
  authorId: string;
  author: { id: string; fullName: string; status: EmployeeStatus };
  title: string;
  description: string;
  requestType: ReceptionRequestType;
  expectedMinutes: number | null;
  desiredBy: string | null;
  urgencyReason: string | null;
  status: ReceptionRequestStatus;
  // BigInt на бэкенде — отдаётся строкой, не числом (риск потери точности
  // в JS, раздел 11.2 ТЗ). Сравнивать через BigInt(a) > BigInt(b), не как
  // строки/числа напрямую.
  queueOrder: string;
  version: number;
  lastCalledAt: string | null;
  closedAt: string | null;
  rejectionReason: string | null;
  resolution: string | null;
  // «Ответить и поставить задачу» — задача, поставленная вместе с ответом.
  task: { id: string; title: string; dueDate: string | null; assignee: { id: string; fullName: string } | null } | null;
  // Файлы автора; скачивание — GET /reception/requests/:id/attachments/:fileId.
  attachments: ReceptionAttachmentItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ReceptionAttachmentItem {
  fileId: string;
  name: string;
  mimeType: string;
  size: number;
}

export type ReceptionNotificationStatus = 'PENDING' | 'SENT' | 'FAILED' | 'SKIPPED' | 'SUPERSEDED';

export interface ReceptionQueueView {
  // notificationStatus — раздел 9.1 ТЗ ("состояние уведомления" в блоке
  // текущего вызова): null, если ещё ни одной попытки доставки не было.
  current: (ReceptionRequestItem & { notificationStatus: ReceptionNotificationStatus | null }) | null;
  items: ReceptionRequestItem[];
  totalCount: number;
  totalWaiting: number;
}

export interface ReceptionListResponse {
  items: ReceptionRequestItem[];
  totalCount: number;
}

export interface ReceptionEventItem {
  id: string;
  type: ReceptionEventType;
  fromStatus: ReceptionRequestStatus | null;
  toStatus: ReceptionRequestStatus;
  createdAt: string;
  actor: { id: string; fullName: string };
}

export interface CreateReceptionRequestInput {
  title: string;
  description: string;
  requestType: ReceptionRequestType;
  expectedMinutes?: number;
  desiredBy?: string;
  urgencyReason?: string;
  // id из POST /files/upload (до 5). При правке — полный новый список.
  fileIds?: string[];
}

export interface EditReceptionRequestInput extends Partial<CreateReceptionRequestInput> {
  version: number;
}

export interface RejectReceptionRequestInput {
  version: number;
  reason?: string;
}

export interface CompleteReceptionRequestInput {
  version: number;
  resolution?: string;
}

export interface AnswerReceptionRequestInput {
  version: number;
  text: string;
  // Исполнитель по умолчанию — автор вопроса.
  task?: { title: string; assigneeId?: string; dueDate?: string };
}

// POST /reception/requests/:id/reorder — встать перед beforeId (без него — в конец).
export interface ReorderReceptionRequestInput {
  version: number;
  beforeId?: string;
}

export interface ReceptionAnswerTemplate {
  id: string;
  text: string;
}

export interface DelegateReceptionRequestInput {
  version: number;
  comment?: string;
}

// GET /reception/board — доска руководителя: закрытые за последние 7 дней.
export interface ReceptionBoardView {
  current: (ReceptionRequestItem & { notificationStatus: ReceptionNotificationStatus | null }) | null;
  waiting: ReceptionRequestItem[];
  totalWaiting: number;
  delegated: ReceptionRequestItem[];
  answered: ReceptionRequestItem[];
}

// --- «Стол руководителя» (ТЗ v1.0, владелец 05.10.2026) ---------------------
// GET /dashboard/overview — агрегирующий контракт раздела 13.2 ТЗ: три
// независимых раздела, каждый сам ok/error (недоступность одного источника
// не должна скрывать два других, раздел 14 ТЗ).

export interface DashboardSectionError {
  status: 'error';
  fetchedAt: null;
  message: string;
}

export interface DashboardTaskItem {
  id: string;
  title: string;
  status: TaskStatus;
  dueDate: string | null;
  isOverdue: boolean;
  assignee: { id: string; fullName: string } | null;
}

export interface DashboardTasksSection {
  status: 'ok';
  fetchedAt: string;
  counts: { active: number; overdue: number; inReview: number };
  items: DashboardTaskItem[];
}

export interface DashboardReceptionSection {
  status: 'ok';
  fetchedAt: string;
  waitingCount: number;
  current: (ReceptionRequestItem & { notificationStatus: ReceptionNotificationStatus | null }) | null;
  items: ReceptionRequestItem[];
}

export interface DashboardEventItem {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  location: string | null;
  participants: { id: string; fullName: string }[];
}

export interface DashboardCalendarSection {
  status: 'ok';
  fetchedAt: string;
  // Ближайшие (Mini App) и весь сегодняшний день (web, «Сегодня»).
  items: DashboardEventItem[];
  today: DashboardEventItem[];
}

export interface DashboardOverview {
  generatedAt: string;
  timezone: string;
  tasks: DashboardTasksSection | DashboardSectionError;
  reception: DashboardReceptionSection | DashboardSectionError;
  calendar: DashboardCalendarSection | DashboardSectionError;
  // Пульт (ARMS, фаза 6) — панели без вызова модели.
  mail: DashboardMailSection | DashboardSectionError;
  routines: DashboardRoutinesSection | DashboardSectionError;
  skills: DashboardSkillsSection | DashboardSectionError;
  files: DashboardFilesSection | DashboardSectionError;
  usage: DashboardUsageSection | DashboardSectionError;
}

export type EmailCategory =
  | 'ACTION_REQUIRED'
  | 'DECISION_REQUIRED'
  | 'INFORMATION'
  | 'DOCUMENT'
  | 'COMMERCIAL'
  | 'LEGAL'
  | 'FINANCE'
  | 'PROJECT'
  | 'MEETING'
  | 'NEWSLETTER'
  | 'OTHER';

export const EMAIL_CATEGORY_LABELS: Record<EmailCategory, string> = {
  ACTION_REQUIRED: 'Нужно действие',
  DECISION_REQUIRED: 'Нужно решение',
  INFORMATION: 'Информация',
  DOCUMENT: 'Документы',
  COMMERCIAL: 'Коммерция',
  LEGAL: 'Юридическое',
  FINANCE: 'Финансы',
  PROJECT: 'Проекты',
  MEETING: 'Встречи',
  NEWSLETTER: 'Рассылки',
  OTHER: 'Прочее',
};

interface DashboardSectionOk {
  status: 'ok';
  fetchedAt: string;
}

// Первые письма очереди «Разбора» (W5): тег — как в разборе.
export interface DashboardMailItem {
  id: string;
  subject: string | null;
  from: string;
  receivedAt: string | null;
  importance: EmailImportance | null;
  tag: 'REPLY' | 'ACTION';
}

export interface DashboardMailSection extends DashboardSectionOk {
  connected: boolean;
  received24h: number;
  // Ждут ответа — те же письма, что с тегом «Ответ» в «Разборе» и в бейдже меню.
  needsReply: number;
  top: DashboardMailItem[];
  mix: { category: EmailCategory; count: number }[];
  lastSyncedAt: string | null;
}

// GET /me/badges — счётчики меню (W5); null — раздел недоступен или нет данных.
export interface MenuBadges {
  tasksOverdue: number | null;
  receptionWaiting: number | null;
  mailNeedsReply: number | null;
  recommendationsNew: number | null;
}

// status: статус сегодняшнего прогона (RoutineRunStatus) или NEXT — ближайший запуск.
export interface DashboardRoutineItem {
  id: string;
  routineId: string;
  title: string;
  at: string;
  status: RoutineRunStatus | 'NEXT';
  conversationId: string | null;
}

export interface DashboardRoutinesSection extends DashboardSectionOk {
  activeCount: number;
  items: DashboardRoutineItem[];
}

export interface DashboardSkillItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  kind: SkillKind;
  model: SkillModel;
  effort: SkillEffort;
  runs30d: number;
}

export interface DashboardSkillsSection extends DashboardSectionOk {
  total: number;
  items: DashboardSkillItem[];
  // Все включённые — для подсказок по «/» в строке «Спросить агента».
  all: { id: string; slug: string; title: string }[];
}

export interface DashboardFileItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: string;
  conversationId: string | null;
}

export interface DashboardFilesSection extends DashboardSectionOk {
  total: number;
  items: DashboardFileItem[];
}

export interface DashboardUsageTotals {
  calls: number;
  tokens: number;
  costUsd: number;
  cacheShare: number | null;
}

export interface DashboardUsageSection extends DashboardSectionOk {
  today: DashboardUsageTotals;
  week: DashboardUsageTotals;
  daily: { date: string; costUsd: number; calls: number }[];
}


// Агент поездок (ТЗ 08.10.2026) — зеркало apps/api/src/trips/*.
export type AgentRunStatus = 'RECEIVED' | 'EXTRACTING' | 'MATCHING' | 'COMPOSING' | 'READY' | 'READY_WITH_ISSUES' | 'FAILED';
export type TripMaterialStatus = 'PENDING' | 'EXTRACTED' | 'FAILED' | 'UNREADABLE';
export type TripPeriodPrecision = 'UNKNOWN' | 'APPROXIMATE' | 'EXACT';
export type TripTimeStatus = 'CANCELLED' | 'NO_CONFIRMED_DATES' | 'UPCOMING' | 'ONGOING' | 'COMPLETED';
export type TripAccessRole = 'ORGANIZER' | 'EDITOR' | 'APPROVER' | 'VIEWER';
export type TripLegMode = 'FLIGHT' | 'TRAIN' | 'CAR' | 'OTHER';
export type TripBookingStatus = 'BOOKED' | 'PROPOSED' | 'UNCONFIRMED';
export type TripContactRole = 'ORGANIZER_HOST' | 'RECEIVING_PARTY' | 'DELEGATE' | 'OTHER';
export type ExtractedFactStatus = 'EXTRACTED' | 'CONFIRMED' | 'DISPUTED' | 'OUTDATED';
export type ProposedChangeEntityType = 'TRIP' | 'TRIP_LEG' | 'TRIP_EVENT' | 'TRIP_STAY' | 'TRIP_CONTACT';
export type ProposedChangeStatus = 'PENDING' | 'APPLIED' | 'REJECTED';

export interface TripMaterialItem {
  id: string;
  tripId: string | null;
  agentRunId: string;
  fileArtifactId: string;
  processingStatus: TripMaterialStatus;
  addedByEmployeeId: string;
  extractionIssue: string | null;
  createdAt: string;
  // Только у материалов поездки (GET /trips/:id) — TripsService.getTrip
  // дозаполняет их отдельным запросом к FileArtifact; в AgentRunDetail
  // (GET /trips/runs/:id) этих полей нет, там материал — ещё необработанная
  // запись пакета, не карточка поездки.
  fileName?: string | null;
  mimeType?: string | null;
  size?: number | null;
  downloadable?: boolean;
}

export interface AgentRunItem {
  id: string;
  tripId: string | null;
  status: AgentRunStatus;
  initiatorId: string;
  errorSummary: string | null;
  attempts: number;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface AgentRunDetail extends AgentRunItem {
  materials: TripMaterialItem[];
}

export interface TripSummary {
  id: string;
  humanCode: string;
  title: string;
  purposeSummary: string | null;
  organizerId: string;
  periodStart: string | null;
  periodEnd: string | null;
  periodPrecision: TripPeriodPrecision;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  timeStatus: TripTimeStatus;
}

export interface TripLegItem {
  id: string;
  tripId: string;
  mode: TripLegMode;
  fromLocation: string | null;
  toLocation: string | null;
  departAt: string | null;
  departTimeZoneOffsetMinutes: number | null;
  arriveAt: string | null;
  arriveTimeZoneOffsetMinutes: number | null;
  carrier: string | null;
  referenceCode: string | null;
  bookingStatus: TripBookingStatus;
  sourceMaterialId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TripEventItem {
  id: string;
  tripId: string;
  title: string;
  startAt: string | null;
  startTimeZoneOffsetMinutes: number | null;
  dateOnly: string | null;
  endAt: string | null;
  location: string | null;
  notes: string | null;
  sourceMaterialId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TripStayItem {
  id: string;
  tripId: string;
  name: string | null;
  address: string | null;
  checkInAt: string | null;
  checkOutAt: string | null;
  bookingStatus: TripBookingStatus;
  sourceMaterialId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TripContactItem {
  id: string;
  tripId: string;
  name: string;
  role: TripContactRole;
  organization: string | null;
  email: string | null;
  phone: string | null;
  sourceMaterialId: string | null;
  createdAt: string;
}

export interface TripMemberItem {
  id: string;
  tripId: string;
  employeeId: string;
  accessRole: TripAccessRole;
  createdAt: string;
}

export interface ExtractedFactItem {
  id: string;
  tripId: string;
  materialId: string;
  factKey: string;
  factValue: string;
  status: ExtractedFactStatus;
  extractedAt: string;
}

export interface TripDetail extends TripSummary {
  legs: TripLegItem[];
  events: TripEventItem[];
  stays: TripStayItem[];
  contacts: TripContactItem[];
  materials: TripMaterialItem[];
  facts: ExtractedFactItem[];
  members: TripMemberItem[];
  // Права текущего пользователя на эту поездку; руководитель и
  // администратор — всегда ORGANIZER (ролевая модель 20.10.2026).
  myAccessRole: TripAccessRole;
}

export interface ProposedChangeItem {
  id: string;
  tripId: string;
  agentRunId: string | null;
  materialId: string | null;
  entityType: ProposedChangeEntityType;
  entityId: string | null;
  fieldKey: string | null;
  previousValue: unknown;
  proposedValue: unknown;
  reason: string | null;
  consequences: string | null;
  status: ProposedChangeStatus;
  createdAt: string;
  resolvedAt: string | null;
  resolvedByEmployeeId: string | null;
}

export interface TripRevisionItem {
  id: string;
  tripId: string;
  changeId: string | null;
  entityType: ProposedChangeEntityType;
  entityId: string | null;
  summary: string;
  appliedByEmployeeId: string | null;
  appliedAt: string;
}

export interface UpdateTripInput {
  title?: string;
  purposeSummary?: string | null;
  cancelledAt?: string | null;
}

export interface UpdateTripLegInput {
  mode?: TripLegMode;
  fromLocation?: string | null;
  toLocation?: string | null;
  departAt?: string | null;
  departTimeZoneOffsetMinutes?: number | null;
  arriveAt?: string | null;
  arriveTimeZoneOffsetMinutes?: number | null;
  carrier?: string | null;
  referenceCode?: string | null;
  bookingStatus?: TripBookingStatus;
}

export interface UpdateTripEventInput {
  title?: string;
  startAt?: string | null;
  startTimeZoneOffsetMinutes?: number | null;
  dateOnly?: string | null;
  endAt?: string | null;
  location?: string | null;
  notes?: string | null;
}

export interface UpdateTripStayInput {
  name?: string | null;
  address?: string | null;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  bookingStatus?: TripBookingStatus;
}

export interface UpdateTripContactInput {
  name?: string;
  role?: TripContactRole;
  organization?: string | null;
  email?: string | null;
  phone?: string | null;
}

export interface AddTripMemberInput {
  employeeId: string;
  accessRole: TripAccessRole;
}

export interface ProposeTripTaskInput {
  title: string;
  assigneeId: string;
  dueDate: string;
}

// Полный CRUD (08.10.2026) — ручное создание сущностей поездки, без
// материалов/агента. Зеркало apps/api/src/trips/dto/create-*.dto.ts.
export interface CreateTripInput {
  title: string;
  purposeSummary?: string;
  periodStart?: string;
  periodEnd?: string;
  periodPrecision?: TripPeriodPrecision;
}

export interface CreateTripLegInput {
  mode: TripLegMode;
  fromLocation?: string;
  toLocation?: string;
  departAt?: string;
  departTimeZoneOffsetMinutes?: number;
  arriveAt?: string;
  arriveTimeZoneOffsetMinutes?: number;
  carrier?: string;
  referenceCode?: string;
  bookingStatus: TripBookingStatus;
}

export interface CreateTripEventInput {
  title: string;
  startAt?: string;
  startTimeZoneOffsetMinutes?: number;
  dateOnly?: string;
  endAt?: string;
  location?: string;
  notes?: string;
}

export interface CreateTripStayInput {
  name?: string;
  address?: string;
  checkInAt?: string;
  checkOutAt?: string;
  bookingStatus: TripBookingStatus;
}

export interface CreateTripContactInput {
  name: string;
  role: TripContactRole;
  organization?: string;
  email?: string;
  phone?: string;
}

export interface CreateExtractedFactInput {
  factKey: string;
  factValue: string;
}

export interface UpdateExtractedFactInput {
  factKey?: string;
  factValue?: string;
  status?: ExtractedFactStatus;
}

// Почтовый ИИ-агент v2.0 (ТЗ 05.10.2026) — /mail/action-plans*, /mail/folders,
// /mail/action-executions/*. Зеркало Prisma-моделей MailAction* под web.
export type MailActionType =
  | 'ARCHIVE'
  | 'MOVE'
  | 'CREATE_FOLDER'
  | 'SET_READ'
  | 'SET_UNREAD'
  | 'FLAG'
  | 'UNFLAG'
  | 'TRASH'
  | 'CREATE_TASK'
  | 'SAVE_ATTACHMENT'
  | 'DRAFT_REPLY'
  | 'SEND_REPLY'
  | 'FORWARD'
  | 'PROPOSE_MEETING'
  | 'CREATE_EVENT'
  | 'WATCH_REPLY'
  | 'WATCH_COMMITMENT'
  | 'DRAFT_REMINDER';

// Подписи действий — вкладка «Разбор» на /mail и карточки ассистента в чате.
export const MAIL_ACTION_TYPE_LABELS: Record<MailActionType, string> = {
  ARCHIVE: 'В архив',
  MOVE: 'Переместить',
  CREATE_FOLDER: 'Создать папку',
  SET_READ: 'Отметить прочитанным',
  SET_UNREAD: 'Отметить непрочитанным',
  FLAG: 'Поставить флажок',
  UNFLAG: 'Снять флажок',
  TRASH: 'В корзину',
  CREATE_TASK: 'Создать задачу',
  SAVE_ATTACHMENT: 'Сохранить вложение',
  DRAFT_REPLY: 'Черновик ответа',
  SEND_REPLY: 'Отправить ответ',
  FORWARD: 'Переслать',
  PROPOSE_MEETING: 'Предложить встречу',
  CREATE_EVENT: 'Создать событие',
  WATCH_REPLY: 'Следить за ответом',
  WATCH_COMMITMENT: 'Следить за обещанием',
  DRAFT_REMINDER: 'Черновик напоминания',
};
// Почему пункт плана не выполнился (MailActionAttempt.errorCode) — для «Разбора» и карточки в чате.
export const MAIL_ACTION_ERROR_LABELS: Record<string, string> = {
  ARCHIVE_FOLDER_MISSING: 'В ящике нет папки «Архив» — выберите или создайте папку.',
  TRASH_FOLDER_MISSING: 'В ящике не найдена корзина.',
  MISSING_FOLDER_PATH: 'Не указана папка.',
  MISSING_FOLDER_NAME: 'Не указано имя папки.',
  LOCATOR_CHANGED: 'Письмо переместили или изменили после анализа.',
  NOT_IMPLEMENTED: 'Это действие агент пока не умеет выполнять.',
  EXECUTOR_ERROR: 'Почтовый сервер вернул ошибку.',
  // Разбор почты (редизайн web W4): ответ и задача из письма.
  MISSING_DRAFT: 'Не указан черновик ответа.',
  DRAFT_MISSING: 'Черновик ответа удалён.',
  DRAFT_CHANGED: 'Черновик изменили после подтверждения — ответ не отправлен.',
  SEND_FAILED: 'Сервер отправки не принял письмо.',
  MAILBOX_MISSING: 'Ящик отключён.',
  MISSING_TITLE: 'Не указано название задачи.',
  OWNER_MISSING: 'Владелец плана не найден.',
};
export type MailActionGroupType = 'MAILBOX_ORDER' | 'WORK_OBJECTS' | 'EXTERNAL_SEND' | 'TRASH';
export type MailActionPlanStatus = 'ANALYZING' | 'READY' | 'EXECUTING' | 'DONE' | 'CANCELLED';
export type MailActionItemStatus =
  | 'DRAFT'
  | 'NEEDS_REVIEW'
  | 'APPROVED'
  | 'QUEUED'
  | 'RUNNING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'UNKNOWN'
  | 'SKIPPED_CHANGED'
  | 'BLOCKED_DEPENDENCY'
  | 'CANCELLED'
  | 'COMPENSATED';
export type MailActionRelevance = 'RECOMMENDED' | 'KEEP' | 'NEEDS_REVIEW' | 'UNVERIFIED';
export type MailActionExecutionState = 'QUEUED' | 'RUNNING' | 'DONE' | 'STOPPED';
export type AgentAttemptOutcome = 'SUCCEEDED' | 'FAILED' | 'UNKNOWN';

export interface MailActionPlan {
  id: string;
  requestText: string;
  scope: { folderPaths: string[] | null; since: string | null; until: string | null };
  version: number;
  status: MailActionPlanStatus;
  // { error } — анализ не удался; иначе произвольная сводка анализатора.
  coverage: { error?: string; [key: string]: unknown } | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateMailActionPlanInput {
  requestText: string;
  folderPaths?: string[];
  since?: string;
  until?: string;
}

export interface AgentLastAttempt {
  errorCode: string | null;
  outcome: AgentAttemptOutcome | null;
  finishedAt: string | null;
}

export interface MailActionItem {
  id: string;
  planId: string;
  type: MailActionType;
  groupType: MailActionGroupType;
  stableObjectIds: string[];
  reason: string;
  relevance: MailActionRelevance | null;
  parameters: { folderPath?: string | null; [key: string]: unknown };
  dependsOnItemIds: string[];
  selected: boolean;
  status: MailActionItemStatus;
  version: number;
  approvalId: string | null;
  lastAttempt: AgentLastAttempt | null;
}

export interface MailActionConflict {
  code: 'TERMINAL_MOVE' | 'FLAG_STATE' | 'MISSING_DEPENDENCY' | 'DEPENDENCY_CYCLE';
  itemLocalIds: string[];
  stableObjectId?: string;
}

export interface MailActionPlanItems {
  items: MailActionItem[];
  conflicts: MailActionConflict[];
}

export interface MailActionPlanExecution {
  id: string;
  state: MailActionExecutionState;
  groupType: MailActionGroupType;
  itemIds: string[];
  approvedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  cancelRequestedAt: string | null;
}

export interface MailActionPlanContext {
  messages: Record<string, { subject: string | null; fromName: string | null; fromAddress: string; receivedAt: string | null }>;
  executions: MailActionPlanExecution[];
}

export interface MailFolder {
  path: string;
  role: string;
  specialUse: string | null;
}

// Календарный агент (ТЗ календарного агента, 07.10.2026) — /calendar/policy,
// /calendar/availability, /calendar/plans*, /calendar/action-executions/*.
export interface WorkingHoursRule {
  weekday: number; // 0 — воскресенье
  startMinute: number;
  endMinute: number;
}

export interface CalendarPolicy {
  version: number | null; // null — политика ещё не сохранялась, действуют значения по умолчанию
  timeZoneOffsetMinutes: number;
  workingHours: WorkingHoursRule[];
  bufferMinutes: number;
  minNoticeHours: number;
  slotStepMinutes: number;
}

export interface UpdateCalendarPolicyInput {
  version?: number;
  workingHours?: WorkingHoursRule[];
  bufferMinutes?: number;
  minNoticeHours?: number;
  slotStepMinutes?: number;
}

export interface FindAvailabilityInput {
  from: string;
  to: string;
  durationMinutes: 15 | 30 | 60;
  maxResults?: number;
}

export type AvailabilityResult = { status: 'OK'; slots: { start: string; end: string }[] } | { status: 'UNKNOWN' };

export type CalendarActionType = 'CREATE_EVENT' | 'UPDATE_EVENT' | 'RESCHEDULE_EVENT' | 'CANCEL_EVENT';
export type CalendarPlanStatus = 'DRAFT' | 'NEEDS_APPROVAL' | 'APPROVED' | 'EXECUTING' | 'SUCCEEDED' | 'PARTIAL' | 'FAILED' | 'CANCELLED' | 'EXPIRED';
export type CalendarActionStatus = 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'UNKNOWN' | 'SKIPPED_CHANGED' | 'BLOCKED_DEPENDENCY' | 'CANCELLED';
export type CalendarExecutionState = 'QUEUED' | 'RUNNING' | 'DONE' | 'STOPPED';

export interface CalendarPlan {
  id: string;
  requestText: string;
  version: number;
  status: CalendarPlanStatus;
  createdAt: string;
}

export interface CalendarAction {
  id: string;
  type: CalendarActionType;
  targetEventId: string | null;
  parameters: { title?: string; startAt?: string; endAt?: string; location?: string; description?: string; [key: string]: unknown };
  status: CalendarActionStatus;
  version: number;
  authorizationId: string | null;
  lastAttempt: AgentLastAttempt | null;
}

export interface CalendarPlanExecution {
  id: string;
  state: CalendarExecutionState;
  actionIds: string[];
  approvedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  cancelRequestedAt: string | null;
}

export interface CreateCalendarPlanInput {
  requestText: string;
  actions?: {
    localId: string;
    type: CalendarActionType;
    targetEventId?: string;
    parameters: Record<string, unknown>;
  }[];
}

// Почтовый клиент (владелец 23.10.2026): черновики, отправка, действия.
// Разбор почты (редизайн web W4) — GET /mail/triage: письма, которые ждут
// ответа (REPLY) или действия (ACTION), с готовым черновиком, если есть.
export interface MailTriageItem {
  id: string;
  subject: string | null;
  fromName: string | null;
  fromAddress: string;
  receivedAt: string | null;
  hasAttachments: boolean;
  bodyTruncated: boolean;
  tag: 'REPLY' | 'ACTION';
  analysis: EmailAnalysisSummary | null;
  body: string | null;
  attachments: { id: string; fileName: string; sizeBytes: number | null; downloadable: boolean }[];
  draft: { id: string; body: string | null; version: number; state: 'DRAFT' | 'SENDING'; toAddresses: string[]; subject: string | null; tone: MailTriageDraftTone } | null;
}

// Стиль руководителя (навык /тон) у черновика разбора: applied — написан в
// текущем стиле, outdated — стиль с тех пор обновили, none — стиль не
// настроен. skillId — навык /тон владельца ящика (ссылка «собрать из писем»).
export interface MailTriageDraftTone {
  state: 'applied' | 'outdated' | 'none';
  skillId: string | null;
}

// POST /mail/messages/:id/draft-reply — черновик и его стиль.
export type MailTriageDraftView = MailDraftView & { tone: MailTriageDraftTone };

export type MailTriageActionType = 'SEND_REPLY' | 'CREATE_TASK' | 'ARCHIVE';

// POST /mail/messages/:id/actions — план из одного пункта, ждёт согласия
// (POST /mail/action-plans/:planId/approve с groupType и itemIds: [itemId]).
export interface MailTriageActionPlan {
  planId: string;
  planVersion: number;
  itemId: string;
  type: MailTriageActionType;
  groupType: MailActionGroupType;
}

export type MailDraftMode = 'NEW' | 'REPLY' | 'REPLY_ALL' | 'FORWARD';

export interface MailDraftView {
  id: string;
  mailboxId: string;
  mode: MailDraftMode;
  sourceMessageId: string | null;
  version: number;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  body: string;
  // file — своё вложение; forward — вложение пересылаемого письма.
  attachments: { id: string; kind: 'file' | 'forward'; fileName: string; sizeBytes: number | null }[];
  // Шапка цитаты исходного письма (От/Отправлено/Кому/Тема) — для показа.
  quote: { label: string; value: string }[] | null;
  state: 'DRAFT' | 'SENDING' | 'SENT' | 'DISCARDED';
  lastError: string | null;
  updatedAt: string;
}

export interface MailSendResult {
  ok: true;
  alreadySent?: boolean;
  messageId: string | null;
  rejected: string[];
}

export type MailMessageAction =
  | { type: 'read'; value: boolean }
  | { type: 'flag'; value: boolean }
  | { type: 'move'; folderId: string }
  | { type: 'archive' }
  | { type: 'trash' }
  | { type: 'delete' };

export interface MailMessageActionResult {
  done: string[];
  failed: { id: string; error: string }[];
}
export * from './trip-timeline';
export * from './trip-changes';

// --- «Расход ИИ» (ARMS, фаза 2) ----------------------------------------------
// GET /ai-usage/summary?days=7|30&groupBy=feature|model — сводка журнала
// AiCall за период. Стоимость — оценка по таблице цен в коде
// (ai-usage/ai-usage-prices.ts); вызовы моделей без цены (OpenAI: расшифровка,
// живой голос) в costUsd не входят и считаются в unpricedCalls.

export type AiUsageGroupBy = 'feature' | 'model';

export interface AiUsageTotals {
  calls: number;
  errors: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  // Доля входа, прочитанная из кэша: cacheRead / (input + cacheRead + cacheWrite);
  // null — у вызовов нет токенов (голос OpenAI).
  cacheShare: number | null;
  costUsd: number;
  unpricedCalls: number;
  audioSeconds: number;
}

export interface AiUsageRow extends AiUsageTotals {
  key: string;
  costPerCallUsd: number | null;
  p50LatencyMs: number | null;
  p95LatencyMs: number | null;
  lastCallAt: string;
}

export interface AiUsageSummary {
  days: number;
  groupBy: AiUsageGroupBy;
  from: string;
  to: string;
  pricesAsOf: string;
  total: AiUsageTotals;
  rows: AiUsageRow[];
  // Расход по дням периода (время компании), для полосы сверху.
  daily: { date: string; costUsd: number; calls: number }[];
  // Функции, которые за последние 30 дней не вызывались ни разу (журнал
  // хранит 90 дней) — кандидаты на отключение.
  idle: { key: string; lastCallAt: string }[];
}

// --- Память ассистента (ARMS, фаза 1) ----------------------------------------
// /memory — пункты памяти текущего пользователя (руководство). ACTIVE — в
// контексте ассистента, PENDING — предложено ИИ и ждёт подтверждения,
// ARCHIVED — забыто/отклонено.

export type MemoryKind = 'PREFERENCE' | 'FACT' | 'PERSON' | 'RULE' | 'CONTEXT';
export type MemorySource = 'EXPLICIT' | 'SUGGESTED' | 'MANUAL';
export type MemoryStatus = 'ACTIVE' | 'PENDING' | 'ARCHIVED';

export const MEMORY_KIND_LABELS: Record<MemoryKind, string> = {
  PREFERENCE: 'Предпочтение',
  FACT: 'Факт',
  PERSON: 'Человек',
  RULE: 'Правило',
  CONTEXT: 'Контекст',
};

export const MEMORY_TEXT_MAX = 280;

export interface MemoryItemView {
  id: string;
  kind: MemoryKind;
  text: string;
  details: string | null;
  source: MemorySource;
  status: MemoryStatus;
  pinned: boolean;
  useCount: number;
  lastUsedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateMemoryInput {
  kind: MemoryKind;
  text: string;
  details?: string;
}

export interface UpdateMemoryInput {
  kind?: MemoryKind;
  text?: string;
  details?: string | null;
  pinned?: boolean;
  status?: 'ACTIVE' | 'ARCHIVED';
}

// ─── Навыки (ARMS, фаза 3) ───────────────────────────────────────────────
export type SkillKind = 'PLAYBOOK' | 'KNOWLEDGE' | 'ACTION';
export type SkillModel = 'HAIKU' | 'SONNET' | 'OPUS';
export type SkillEffort = 'LOW' | 'MEDIUM' | 'HIGH';
export type SkillOutput = 'CHAT' | 'DOCX' | 'TELEGRAM';
export type SkillFeedbackValue = 'UP' | 'DOWN';
export type SkillRevisionStatus = 'GENERATING' | 'PROPOSED' | 'APPLIED' | 'REJECTED' | 'FAILED';
export type SkillRevisionSource = 'MANUAL' | 'FEEDBACK' | 'SENT_MAIL' | 'RECOMMENDATION';
export type SkillRunStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';

export const SKILL_KIND_LABELS: Record<SkillKind, string> = { PLAYBOOK: 'Порядок действий', KNOWLEDGE: 'Знание', ACTION: 'Кнопка' };
export const SKILL_MODEL_LABELS: Record<SkillModel, string> = { HAIKU: 'Haiku', SONNET: 'Sonnet', OPUS: 'Opus' };
export const SKILL_EFFORT_LABELS: Record<SkillEffort, string> = { LOW: 'быстро', MEDIUM: 'обычно', HIGH: 'глубоко' };
export const SKILL_OUTPUT_LABELS: Record<SkillOutput, string> = { CHAT: 'В чат', DOCX: 'Word', TELEGRAM: 'Telegram' };
export const SKILL_SLUG_PATTERN = '^[a-zа-яё0-9]+(-[a-zа-яё0-9]+)*$';

export interface SkillView {
  id: string;
  slug: string;
  title: string;
  description: string;
  kind: SkillKind;
  instructions: string;
  model: SkillModel;
  effort: SkillEffort;
  allowedTools: string[];
  output: SkillOutput;
  enabled: boolean;
  version: number;
  shared: boolean;
  own: boolean;
  updatedAt: string;
}

export interface SkillListItem extends SkillView {
  runs30d: number;
  pendingRevisions: number;
}

export interface SkillRevisionView {
  id: string;
  source: SkillRevisionSource;
  status: SkillRevisionStatus;
  baseVersion: number;
  instructions: string | null;
  reason: string | null;
  error: string | null;
  createdAt: string;
  decidedAt: string | null;
}

export interface SkillFeedbackItem {
  id: string;
  feedback: SkillFeedbackValue;
  feedbackText: string | null;
  feedbackAt: string | null;
  inputText: string;
  conversationId: string | null;
}

export interface SkillDetail {
  skill: SkillView;
  revisions: SkillRevisionView[];
  feedback: SkillFeedbackItem[];
  stats: { runs30d: number; calls30d: number; costUsd30d: number };
}

export interface SkillToolOption {
  name: string;
  label: string;
}

export interface SkillRunState {
  id: string;
  status: SkillRunStatus;
  conversationId: string | null;
  error: string | null;
  createdAt: string;
}

export interface SkillRunRef {
  id: string;
  skillId: string;
  slug: string;
  title: string;
  feedback: SkillFeedbackValue | null;
}

export type CreateSkillInput = Pick<SkillView, 'slug' | 'title' | 'description' | 'kind' | 'instructions' | 'model' | 'effort'> &
  Partial<Pick<SkillView, 'allowedTools' | 'output'>>;
export type UpdateSkillInput = Partial<Omit<SkillView, 'id' | 'slug' | 'version' | 'shared' | 'own' | 'updatedAt'>>;


// ARMS, фаза 4 — регламенты: навык или своя инструкция по расписанию.
export type RoutineMode = 'ACTIVE' | 'PASSIVE';
export type RoutineChannel = 'FEED' | 'TELEGRAM' | 'BOTH';
export type RoutineState = 'DRAFT' | 'ACTIVE' | 'PAUSED';
export type RoutineRunStatus = 'QUEUED' | 'RUNNING' | 'DONE' | 'SILENT' | 'SKIPPED_CAP' | 'FAILED';

export const ROUTINE_MODE_LABELS: Record<RoutineMode, string> = { ACTIVE: 'Всегда присылать', PASSIVE: 'Только важное' };
export const ROUTINE_CHANNEL_LABELS: Record<RoutineChannel, string> = { FEED: 'Ассистент', TELEGRAM: 'Telegram', BOTH: 'Ассистент и Telegram' };
export const ROUTINE_RUN_STATUS_LABELS: Record<RoutineRunStatus, string> = {
  QUEUED: 'В очереди',
  RUNNING: 'Выполняется',
  DONE: 'Отправлено',
  SILENT: 'Ничего важного',
  SKIPPED_CAP: 'Лимит',
  FAILED: 'Ошибка',
};
// 1 = понедельник … 7 = воскресенье.
export const WEEKDAY_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'] as const;

export interface RoutineRunView {
  id: string;
  trigger: 'SCHEDULE' | 'BUTTON';
  status: RoutineRunStatus;
  slot: string | null;
  tokens: number;
  costUsd: number | null;
  summary: string | null;
  conversationId: string | null;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface RoutineView {
  id: string;
  title: string;
  skill: { id: string; slug: string; title: string } | null;
  prompt: string | null;
  schedule: string | null;
  // Простой вид расписания (дни 1..7 + «ЧЧ:ММ»); null — по кнопке или сложный cron.
  days: number[] | null;
  time: string | null;
  mode: RoutineMode;
  channel: RoutineChannel;
  weeklyTokenCap: number | null;
  state: RoutineState;
  nextRunAt: string | null;
  lastRunAt: string | null;
  createdAt: string;
  // За 7 дней.
  week: { runs: number; tokens: number; costUsd: number };
  lastRun: RoutineRunView | null;
}

export interface SystemCronView {
  title: string;
  schedule: string;
}

export interface RoutinesOverview {
  routines: RoutineView[];
  systemCrons: SystemCronView[];
}

export interface RoutineInput {
  title: string;
  skillId?: string | null;
  prompt?: string | null;
  // Пустой список дней — только по кнопке.
  days: number[];
  time: string;
  mode: RoutineMode;
  channel: RoutineChannel;
  weeklyTokenCap?: number | null;
}

export interface RoutineRunState {
  id: string;
  status: RoutineRunStatus;
  conversationId: string | null;
  error: string | null;
}

// --- Рекомендации (ARMS, фаза 5) ---

export type RecommendationArea = 'APPS' | 'ROUTINES' | 'MEMORY' | 'SKILLS';
export type RecommendationAction =
  | 'CREATE_ROUTINE'
  | 'REVISE_SKILL'
  | 'ADD_MEMORY'
  | 'ARCHIVE_MEMORY'
  | 'DOWNGRADE_SKILL_MODEL'
  | 'SET_ROUTINE_CAP'
  | 'DISABLE_SKILL'
  | 'DEV_TASK';
export type RecommendationStatus = 'NEW' | 'IN_CART' | 'APPLIED' | 'DISMISSED';
export type RecommendationEffort = 'LOW' | 'MEDIUM' | 'HIGH';

export const RECOMMENDATION_AREA_LABELS: Record<RecommendationArea, string> = {
  APPS: 'Приложения',
  ROUTINES: 'Регламенты',
  MEMORY: 'Память',
  SKILLS: 'Навыки',
};

export const RECOMMENDATION_EFFORT_LABELS: Record<RecommendationEffort, string> = {
  LOW: 'Легко',
  MEDIUM: 'Средне',
  HIGH: 'Сложно',
};

export interface RecommendationResult {
  kind: 'routine' | 'skill' | 'skillRevision' | 'memory' | 'task';
  id: string;
  label: string;
}

export interface RecommendationView {
  id: string;
  area: RecommendationArea;
  action: RecommendationAction;
  title: string;
  benefit: string;
  plan: string;
  effort: RecommendationEffort;
  // 1 — высокий, 3 — низкий.
  priority: number;
  tokenSaving: number | null;
  // DEV_TASK — постановка для разработчика (markdown).
  devTask: string | null;
  status: RecommendationStatus;
  result: RecommendationResult | null;
  error: string | null;
  createdAt: string;
  decidedAt: string | null;
}

export interface RecommendationBatchView {
  id: string;
  status: 'GENERATING' | 'DONE' | 'FAILED';
  trigger: 'SCHEDULE' | 'BUTTON';
  createdAt: string;
  finishedAt: string | null;
  costUsd: number | null;
}

export interface RecommendationsOverview {
  items: RecommendationView[];
  batch: RecommendationBatchView | null;
}
