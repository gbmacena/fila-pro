import { queueDay } from './queue-day';

describe('queueDay', () => {
  it('should follow Brasília time, not UTC', () => {
    // 22h em Brasília já é o dia seguinte em UTC.
    expect(queueDay(new Date('2026-12-28T01:00:00Z'))).toBe('2026-12-27');
  });

  it('should change exactly at midnight', () => {
    expect(queueDay(new Date('2027-01-01T02:59:59.999Z'))).toBe('2026-12-31');
    expect(queueDay(new Date('2027-01-01T03:00:00.000Z'))).toBe('2027-01-01');
  });
});
