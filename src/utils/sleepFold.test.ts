import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  createSleepFoldMapping,
  phoneFormFactor,
  selectFoldSleep,
  sleepFoldAngleDelta,
  type SleepBlock,
} from './sleepFold';

type Expected = {
  time_to_angle: Array<{ time: string; iphone_deg: number; ipad_deg: number }>;
  boundaries: {
    sleep_start: { iphone_deg: number; ipad_deg: number };
    sleep_end: { iphone_deg: number; ipad_deg: number };
    sleep_midpoint: { iphone_deg: number };
  };
  sun: Array<{ time: string; iphone_deg: number; ipad_deg: number }>;
  durations: Array<{ start: string; end: string; iphone_span_deg: number; ipad_span_deg: number }>;
  seed: Array<{ start: string; end: string; iphone_start_deg: number; iphone_end_deg: number; iphone_span_deg: number }>;
  tap_inverse: Array<{
    input_deg: number;
    iphone_tap: { type: string; time?: string; minutes?: number; start?: string; end?: string };
    ipad: string;
  }>;
  variants: Array<{
    device: string;
    sleep: string;
    folded: boolean;
    sleep_start_deg?: number;
    sleep_end_deg?: number;
    sleep_label?: string;
  }>;
  fsd_decisions: {
    form_factor_cases: Array<{
      name: string;
      platform: string;
      screen_width: number;
      screen_height: number;
      window_width: number;
      window_height: number;
      is_pad: boolean;
      form_factor: string;
      folded: boolean;
    }>;
    sleep_selection_cases: Array<{
      name: string;
      default_sleep: { id: string; start: string; end: string; kind: string } | null;
      blocks: Array<{ id: string; start: string; end: string; kind: string }>;
      selected_id: string | null;
      folded: boolean;
      sleep_start_deg?: number;
      sleep_end_deg?: number;
    }>;
    sleep_threshold_cases: Array<{
      sleep_minutes: number;
      start: string;
      end: string;
      folded: boolean;
      phone_sleep_deg: number;
    }>;
  };
};

const expected = JSON.parse(
  readFileSync(join(process.cwd(), 'src/utils/fixtures/mapping-expected.json'), 'utf8'),
) as Expected;

function minuteOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function close(actual: number, target: number, label: string) {
  const rounded = Math.round(actual * 100) / 100;
  assert.ok(
    sleepFoldAngleDelta(actual, target) <= 1e-6 || sleepFoldAngleDelta(rounded, target) <= 1e-6,
    `${label}: ${actual} vs ${target}`,
  );
}

describe('sleep fold mapping', () => {
  it('matches mapping-expected.json for the default phone and pad dial', () => {
    const phone = createSleepFoldMapping({ device: 'phone', sleep: { startMin: 22 * 60, endMin: 7 * 60 } });
    const pad = createSleepFoldMapping({ device: 'tablet', sleep: { startMin: 22 * 60, endMin: 7 * 60 } });
    assert.equal(phone.folded, true);
    assert.equal(pad.folded, false);
    close(phone.angle(12 * 60), 0, 'noon');
    for (const row of expected.time_to_angle) {
      close(phone.angle(minuteOf(row.time)), row.iphone_deg, `phone ${row.time}`);
      close(pad.angle(minuteOf(row.time)), row.ipad_deg, `pad ${row.time}`);
    }
    close(phone.angle(22 * 60), expected.boundaries.sleep_start.iphone_deg, 'sleep start');
    close(phone.angle(7 * 60), expected.boundaries.sleep_end.iphone_deg, 'sleep end');
    close(phone.angle(2 * 60 + 30), expected.boundaries.sleep_midpoint.iphone_deg, 'sleep mid');
    for (const row of expected.sun) {
      close(phone.angle(minuteOf(row.time)), row.iphone_deg, `sun ${row.time}`);
      close(pad.angle(minuteOf(row.time)), row.ipad_deg, `pad sun ${row.time}`);
    }
    for (const row of expected.durations) {
      const span = phone.span(minuteOf(row.start), minuteOf(row.end));
      assert.ok(
        Math.abs(span.width - row.iphone_span_deg) <= 1e-6
          || Math.abs(Math.round(span.width * 100) / 100 - row.iphone_span_deg) <= 1e-6,
        `${row.start} span ${span.width}`,
      );
    }
    for (const row of expected.seed) {
      close(phone.angle(minuteOf(row.start)), row.iphone_start_deg, `${row.start} start`);
      close(phone.angle(minuteOf(row.end)), row.iphone_end_deg, `${row.end} end`);
    }
    for (const row of expected.tap_inverse) {
      const tap = phone.tap(row.input_deg);
      assert.equal(tap.type, row.iphone_tap.type, `tap ${row.input_deg}`);
      if (tap.type === 'sleep') {
        assert.equal(tap.startMin, minuteOf(row.iphone_tap.start ?? '22:00'));
        assert.equal(tap.endMin, minuteOf(row.iphone_tap.end ?? '07:00'));
      } else {
        const want = row.iphone_tap.minutes ?? minuteOf(row.iphone_tap.time ?? '00:00');
        assert.ok(Math.abs(tap.minute - want) <= 0.01, `tap ${row.input_deg} ${tap.minute} vs ${want}`);
      }
    }
  });

  it('matches form factor, sleep selection, and the 180 minute fold threshold', () => {
    for (const row of expected.fsd_decisions.form_factor_cases) {
      const factor = phoneFormFactor({
        platform: row.platform,
        isPad: row.is_pad,
        screenWidth: row.screen_width,
        screenHeight: row.screen_height,
        windowWidth: row.window_width,
        windowHeight: row.window_height,
      });
      assert.equal(factor, row.form_factor, row.name);
    }
    for (const row of expected.fsd_decisions.sleep_selection_cases) {
      const selected = selectFoldSleep(
        row.default_sleep
          ? { id: row.default_sleep.id, startMin: minuteOf(row.default_sleep.start), endMin: minuteOf(row.default_sleep.end), kind: row.default_sleep.kind }
          : null,
        row.blocks.map(block => ({
          id: block.id,
          startMin: minuteOf(block.start),
          endMin: minuteOf(block.end),
          kind: block.kind,
        })),
      );
      assert.equal(selected?.id ?? null, row.selected_id, row.name);
      const mapping = createSleepFoldMapping({
        device: 'phone',
        sleep: selected ? { startMin: selected.startMin, endMin: selected.endMin } : null,
      });
      assert.equal(mapping.folded, row.folded, `${row.name} folded`);
      if (row.folded && row.sleep_start_deg != null && selected) {
        close(mapping.angle(selected.startMin), row.sleep_start_deg, `${row.name} start`);
        close(mapping.angle(selected.endMin), row.sleep_end_deg ?? 0, `${row.name} end`);
      }
    }
    for (const row of expected.fsd_decisions.sleep_threshold_cases) {
      const mapping = createSleepFoldMapping({
        device: 'phone',
        sleep: { startMin: minuteOf(row.start), endMin: minuteOf(row.end) },
      });
      assert.equal(mapping.folded, row.folded, `${row.sleep_minutes} folded`);
    }
    for (const row of expected.variants) {
      if (row.sleep === '없음' || row.sleep === 'none') continue;
      const [start, end] = row.sleep.split('~');
      if (!start || !end) continue;
      const mapping = createSleepFoldMapping({
        device: row.device === 'ipad' || row.device === 'tablet' ? 'tablet' : 'phone',
        sleep: { startMin: minuteOf(start), endMin: minuteOf(end) },
      });
      assert.equal(mapping.folded, row.folded, `${row.device} ${row.sleep}`);
      if (row.folded && row.sleep_start_deg != null) {
        close(mapping.angle(minuteOf(start)), row.sleep_start_deg, `${row.sleep} start deg`);
      }
    }
  });
});
