import { describe, it, expect } from 'vitest';
import { scoreSunset } from '../src/sunsetscore';

describe('scoreSunset', () => {
  it('clear sky (no cloud, 50% humidity) lands in a moderate band 15-45', () => {
    const s = scoreSunset({ high: 0, mid: 0, low: 0, humidity: 0.5, goldenMinutes: 30 });
    expect(s).toBeGreaterThanOrEqual(15);
    expect(s).toBeLessThanOrEqual(45);
  });

  it('thick high cloud with clear horizon is the spectacular case: 60-100', () => {
    const s = scoreSunset({ high: 0.8, mid: 0.1, low: 0, humidity: 0.5, goldenMinutes: 30 });
    expect(s).toBeGreaterThanOrEqual(60);
  });

  it('full overcast with heavy low cloud is a dull case: 0-30', () => {
    const s = scoreSunset({ high: 1, mid: 1, low: 1, humidity: 0.5, goldenMinutes: 30 });
    expect(s).toBeLessThanOrEqual(30);
  });

  it('high humidity lowers the score vs same cloud at 30% humidity', () => {
    const dry = scoreSunset({ high: 0.5, mid: 0.2, low: 0.1, humidity: 0.3, goldenMinutes: 30 });
    const wet = scoreSunset({ high: 0.5, mid: 0.2, low: 0.1, humidity: 0.9, goldenMinutes: 30 });
    expect(wet).toBeLessThan(dry);
  });

  it('long golden hour raises the score (DUR_SLOPE positive)', () => {
    const short = scoreSunset({ high: 0.5, mid: 0.2, low: 0.1, humidity: 0.5, goldenMinutes: 15 });
    const long = scoreSunset({ high: 0.5, mid: 0.2, low: 0.1, humidity: 0.5, goldenMinutes: 80 });
    expect(long).toBeGreaterThan(short);
  });

  it('clamps to [0,100] even with absurd inputs', () => {
    expect(scoreSunset({ high: 0, mid: 0, low: 0, humidity: 0, goldenMinutes: 500 })).toBeLessThanOrEqual(100);
    expect(scoreSunset({ high: 1, mid: 1, low: 1, humidity: 1, goldenMinutes: 1 })).toBeGreaterThanOrEqual(0);
  });
});
