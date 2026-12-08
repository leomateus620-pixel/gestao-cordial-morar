import { test } from "node:test";
import assert from "node:assert/strict";
import { attendanceDateRange, matchesAttendanceDateRange } from "../../src/lib/atendimentos/period";

test("the custom period validates both dates and includes both São Paulo calendar boundaries", () => {
  assert.equal(attendanceDateRange("2026-02-30", "2026-03-01"), undefined);
  assert.equal(attendanceDateRange("2026-12-08", "2026-12-07"), undefined);
  assert.equal(attendanceDateRange("2026-12-08", undefined), undefined);
  const range = attendanceDateRange("2026-12-08", "2026-12-08")!;
  assert.equal(matchesAttendanceDateRange("2026-12-08T02:59:59.999Z", range), false);
  assert.equal(matchesAttendanceDateRange("2026-12-08T03:00:00.000Z", range), true);
  assert.equal(matchesAttendanceDateRange("2026-12-09T02:59:59.999Z", range), true);
  assert.equal(matchesAttendanceDateRange("2026-12-09T03:00:00.000Z", range), false);
});
