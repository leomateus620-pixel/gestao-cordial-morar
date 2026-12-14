import { supabaseAdmin } from "../../integrations/supabase/client.server";
import { readAllAttendancePages } from "./read-all-pages";

/**
 * Only pass rows read through the session's attendance policies. Assignment
 * records are private. Only the current broker's assignment date leaves here.
 */
export async function readAssignmentDates(
  authorizedRows: readonly { id: string; corretor_id: string | null }[],
) {
  const dates = new Map<string, string>();
  const brokers = new Map<string, string>();
  for (const row of authorizedRows) {
    if (row.corretor_id) brokers.set(row.id, row.corretor_id.toLowerCase());
  }
  if (!brokers.size) return dates;

  const ids = [...brokers.keys()];
  const assignments = await readAllAttendancePages(async (from, to) => {
    const page = await supabaseAdmin
      .from("attendance_assignments")
      .select("id,attendance_id,broker_id,assigned_at", { count: "exact" })
      .in("attendance_id", ids)
      .is("superseded_at", null)
      .is("cancelled_at", null)
      .in("status", ["pending_open", "opened"])
      .order("assigned_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);
    if (page.error)
      throw new Error("Não foi possível conferir os encaminhamentos. Tente novamente.");
    return page;
  });
  // Previously opened assignments can survive a transfer, including A → B → A.
  for (const assignment of assignments) {
    const id = assignment.attendance_id;
    if (!dates.has(id) && brokers.get(id) === assignment.broker_id) {
      dates.set(id, assignment.assigned_at);
    }
  }
  return dates;
}
