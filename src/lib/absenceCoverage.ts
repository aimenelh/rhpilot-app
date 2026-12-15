// An absence on file is not proof of actual attendance. Use the contract
// period and validated requests only. Never count the same person twice.
export type ContractSpan = { id: string; from: string; until: string | null };
export type LeaveSpan = { employeeId: string; start: string; end: string; approved: boolean };
export const employed = (person: ContractSpan, day: string) =>
  person.from <= day && (!person.until || person.until >= day);
export function absenceCount(people: ContractSpan[], entries: LeaveSpan[], day: string, proposal?: LeaveSpan) {
  const contracted = new Set(people.filter((p) => employed(p, day)).map((p) => p.id));
  const off = new Set<string>();
  for (const e of entries)
    if (e.approved && e.start <= day && e.end >= day && contracted.has(e.employeeId)) off.add(e.employeeId);
  if (proposal && proposal.start <= day && proposal.end >= day && contracted.has(proposal.employeeId))
    off.add(proposal.employeeId);
  return { total: contracted.size, absent: off.size, day };
}
export function busiestDay(people: ContractSpan[], entries: LeaveSpan[], proposal: LeaveSpan) {
  const employee = people.find((p) => p.id === proposal.employeeId);
  if (!employee || !employed(employee, proposal.start) || !employed(employee, proposal.end)) return null;
  const relevant = entries.filter((e) => e.approved && e.start <= proposal.end && e.end >= proposal.start);
  // The number of absences can only increase at a start date or at a hire.
  const candidates = new Set([proposal.start, ...relevant.map((e) => e.start), ...people.map((p) => p.from)]);
  let peak = absenceCount(people, relevant, proposal.start, proposal);
  for (const day of candidates) {
    if (day <= proposal.start || day > proposal.end) continue;
    const count = absenceCount(people, relevant, day, proposal);
    if (count.absent > peak.absent || (count.absent === peak.absent && day < peak.day)) peak = count;
  }
  return peak;
}
