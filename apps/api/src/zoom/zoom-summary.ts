import type { TranscriptSegmentInput } from '../plaud/transcript-parser';

// Чистые функции интеграции Zoom (владелец 30.11.2026): адрес встречи в
// API, саммари AI Companion в markdown и расшифровка облачной записи (VTT)
// в сегменты встречи. Сетевые вызовы — zoom-api.service.ts.

// UUID встречи Zoom в пути запроса: если он начинается с «/» или содержит
// «//», Zoom требует двойного кодирования (developers.zoom.us, Meetings API).
export function encodeMeetingUuid(uuid: string): string {
  const once = encodeURIComponent(uuid);
  return uuid.startsWith('/') || uuid.includes('//') ? encodeURIComponent(once) : once;
}

// Время в формате, который принимают from/to списков Zoom:
// yyyy-MM-dd'T'HH:mm:ss'Z' (без миллисекунд).
export function zoomTime(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export interface ZoomSummaryDetail {
  label?: string;
  summary?: string;
}

export interface ZoomSummaryParts {
  summary_overview?: string;
  summary_details?: ZoomSummaryDetail[];
  next_steps?: string[];
}

// GET /meetings/{meetingUuid}/meeting_summary — используемые поля.
export interface ZoomMeetingSummary extends ZoomSummaryParts {
  meeting_uuid?: string;
  meeting_id?: number | string;
  meeting_topic?: string;
  meeting_start_time?: string;
  meeting_end_time?: string;
  summary_title?: string;
  // Единый markdown (новый формат Zoom); старые поля выше — запасной путь.
  summary_content?: string;
  // Саммари, исправленное пользователем в Zoom, — важнее исходного.
  edited_summary?: ZoomSummaryParts;
  summary_last_modified_time?: string;
}

function partsToMarkdown(parts: ZoomSummaryParts): string {
  const out: string[] = [];
  if (parts.summary_overview?.trim()) out.push(`## Кратко\n${parts.summary_overview.trim()}`);
  for (const d of parts.summary_details ?? []) {
    const body = d.summary?.trim();
    if (!body) continue;
    out.push(d.label?.trim() ? `### ${d.label.trim()}\n${body}` : body);
  }
  const steps = (parts.next_steps ?? []).map((s) => s.trim()).filter(Boolean);
  if (steps.length) out.push(`## Следующие шаги\n${steps.map((s) => `- ${s}`).join('\n')}`);
  return out.join('\n\n');
}

// Саммари для Meeting.rawSummary: исправленное пользователем → единый
// markdown → собранное из обзора, разделов и следующих шагов.
export function summaryMarkdown(s: ZoomMeetingSummary): string {
  const edited = s.edited_summary ? partsToMarkdown(s.edited_summary) : '';
  if (edited) return edited;
  if (s.summary_content?.trim()) return s.summary_content.trim();
  return partsToMarkdown(s);
}

export function summaryTitle(s: ZoomMeetingSummary): string {
  return s.summary_title?.trim() || s.meeting_topic?.trim() || 'Встреча Zoom';
}

function vttTimeMs(value: string): number | null {
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$/.exec(value.trim());
  if (!m) return null;
  const [, h, min, sec, ms] = m;
  return ((Number(h ?? 0) * 60 + Number(min)) * 60 + Number(sec)) * 1000 + Number(ms.padEnd(3, '0'));
}

// Расшифровка облачной записи Zoom — WebVTT: блоки «номер / время / текст»,
// текст реплики начинается с «Имя Фамилия: ». Без имени — «Участник».
export function parseZoomVtt(content: string): TranscriptSegmentInput[] {
  const segments: TranscriptSegmentInput[] = [];
  const blocks = content.replace(/\r\n?/g, '\n').split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const timingIndex = lines.findIndex((l) => l.includes('-->'));
    if (timingIndex < 0) continue;
    const [startRaw, endRaw] = lines[timingIndex].split('-->');
    const startMs = vttTimeMs(startRaw);
    const endMs = vttTimeMs(endRaw.trim().split(/\s+/)[0]);
    const text = lines.slice(timingIndex + 1).join(' ').trim();
    if (startMs === null || endMs === null || !text) continue;
    const speaker = /^([^:]{1,60}):\s+(.+)$/.exec(text);
    segments.push({
      order: segments.length,
      startMs,
      endMs,
      speakerLabel: speaker ? speaker[1].trim() : 'Участник',
      text: speaker ? speaker[2].trim() : text,
    });
  }
  return segments;
}
