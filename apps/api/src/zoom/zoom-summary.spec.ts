import { encodeMeetingUuid, parseZoomVtt, summaryMarkdown, summaryTitle, zoomTime } from './zoom-summary';

describe('zoom-summary', () => {
  it('кодирует UUID встречи, дважды — если есть «/» в начале или «//»', () => {
    expect(encodeMeetingUuid('aBc+12==')).toBe('aBc%2B12%3D%3D');
    expect(encodeMeetingUuid('/abc')).toBe('%252Fabc');
    expect(encodeMeetingUuid('ab//c')).toBe('ab%252F%252Fc');
  });

  it('время без миллисекунд', () => {
    expect(zoomTime(new Date('2026-11-30T09:15:42.123Z'))).toBe('2026-11-30T09:15:42Z');
  });

  it('исправленное саммари важнее исходного, затем summary_content', () => {
    const base = { summary_content: '# Итоги\nТекст', summary_overview: 'Обзор' };
    expect(summaryMarkdown({ ...base, edited_summary: { summary_overview: 'Правка' } })).toBe('## Кратко\nПравка');
    expect(summaryMarkdown(base)).toBe('# Итоги\nТекст');
  });

  it('собирает markdown из обзора, разделов и следующих шагов', () => {
    const md = summaryMarkdown({
      summary_overview: 'Обсудили смету',
      summary_details: [{ label: 'Бюджет', summary: 'Срезать 5%' }, { label: 'Пусто', summary: ' ' }],
      next_steps: ['Иванов: пересчитать смету до пятницы', ''],
    });
    expect(md).toBe('## Кратко\nОбсудили смету\n\n### Бюджет\nСрезать 5%\n\n## Следующие шаги\n- Иванов: пересчитать смету до пятницы');
    expect(summaryMarkdown({})).toBe('');
  });

  it('заголовок: summary_title → тема → по умолчанию', () => {
    expect(summaryTitle({ summary_title: 'Планёрка', meeting_topic: 'Zoom' })).toBe('Планёрка');
    expect(summaryTitle({ meeting_topic: 'Совещание' })).toBe('Совещание');
    expect(summaryTitle({})).toBe('Встреча Zoom');
  });

  it('разбирает VTT Zoom в сегменты с говорящими', () => {
    const vtt = 'WEBVTT\r\n\r\n1\r\n00:00:01.500 --> 00:00:04.000\r\nАлия Нурланова: Начнём с бюджета.\r\n\r\n2\r\n00:01:02.000 --> 00:01:05.250\r\nбез имени\r\n\r\n3\r\nплохой блок\r\n';
    expect(parseZoomVtt(vtt)).toEqual([
      { order: 0, startMs: 1500, endMs: 4000, speakerLabel: 'Алия Нурланова', text: 'Начнём с бюджета.' },
      { order: 1, startMs: 62000, endMs: 65250, speakerLabel: 'Участник', text: 'без имени' },
    ]);
  });
});
