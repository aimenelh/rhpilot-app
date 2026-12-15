import React from "react";
import { describe, it, beforeEach, afterAll, expect, vi } from "vitest";

const mock = vi.hoisted(() => ({ auth: vi.fn(), employees: vi.fn(), list: vi.fn(), request: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getCurrentMembership: mock.auth }));
vi.mock("@/lib/prisma", () => ({
  prisma: { employee: { findMany: mock.employees }, absence: { findMany: mock.list, findFirst: mock.request } },
}));
vi.mock("@/lib/hr-rules/server", () => ({
  pendingVerdicts: async () => ({}),
  latestRuleDecisions: async () => new Map(),
}));
vi.mock("./AbsencesWorkspace", () => ({ default: () => null }));
import AbsencesPage from "./page";

describe("Ouvrir une demande depuis le tableau de bord", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("React", React);
    mock.auth.mockResolvedValue({ accessRole: "ADMIN", organizationId: "acme" });
    mock.employees.mockResolvedValue([]);
    mock.list.mockResolvedValue([]);
    mock.request.mockResolvedValue(null);
  });
  afterAll(() => vi.unstubAllGlobals());
  it("réserve la recherche aux administrateurs", async () => {
    mock.auth.mockResolvedValue({ accessRole: "MEMBER", organizationId: "acme" });
    await expect(AbsencesPage({ searchParams: { demande: "abc" } })).rejects.toThrow("NEXT_REDIRECT");
    expect(mock.request).not.toHaveBeenCalled();
    expect(mock.employees).not.toHaveBeenCalled();
  });
  it("filtre la demande par organisation et salarié actif sans charger les fichiers", async () => {
    await AbsencesPage({ searchParams: { demande: "abc" } });
    const query = mock.request.mock.calls[0][0];
    expect(query.where).toEqual({ id: "abc", organizationId: "acme", employee: { deletedAt: null } });
    expect(query.include.justifications.select).not.toHaveProperty("content");
    expect(mock.list.mock.calls[0][0].where).toEqual({ organizationId: "acme", employee: { deletedAt: null } });
  });
  it("inclut les demandes à valider même quand 500 absences sont plus récentes", async () => {
    const d = new Date("2026-10-10T00:00:00Z");
    const row = {
      id: "pending",
      status: "TO_VALIDATE",
      type: "PAID_LEAVE",
      employeeId: "e",
      employee: { firstName: "Camille", lastName: "Martin" },
      startDate: d,
      endDate: d,
      justifications: [],
    };
    const recent = Array.from({ length: 500 }, (_, id) => ({ ...row, id: "old-" + id, status: "VALIDATED" }));
    mock.list
      .mockResolvedValueOnce(recent)
      .mockResolvedValueOnce([row])
      .mockResolvedValueOnce([...recent, row]);
    const page = await AbsencesPage({ searchParams: {} });
    expect(page.props.absences.filter((a: { id: string }) => a.id === "pending")).toHaveLength(1);
    expect(mock.list.mock.calls[1][0].where).toMatchObject({
      organizationId: "acme",
      employee: { deletedAt: null },
      status: { in: expect.arrayContaining(["TO_VALIDATE", "TO_REVIEW_JUSTIFICATION"]) },
    });
    expect(mock.list.mock.calls[1][0].include.justifications.select).not.toHaveProperty("content");
  });
});
