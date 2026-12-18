import { describe, expect, it } from "vitest";
import {
  balanceTemplate,
  headers,
  csv,
  parseBalances,
  batchCsv,
  compareRows,
  type CabinetRow,
  type Person,
} from "./format";

const people: Person[] = ["P01", "P02"].map((reference, i) => ({
  reference,
  id: "id" + i,
  name: "Camille Roy",
  hire: "2025-01-01",
  hint: "",
  weekdays: "",
  until: null,
  updated: "",
  demo: false,
}));
const record = ["ORG", "P01", "CP", "2026-11-30", "OUVRES", "12,5", "", "12345"];
const parse = (...rows: string[][]) => parseBalances(csv([headers, ...rows]), "ORG", people, "2026-12-18");
describe("Échanges avec le cabinet", () => {
  it("rapproche deux homonymes par matricule et préserve le zéro explicite", () => {
    const data = parse(record, ["ORG", "P02", "CP", "2026-11-30", "OUVRABLES", "0", "2,08", ""]);
    expect(data.errors).toEqual([]);
    expect(data.values).toMatchObject([
      { employeeId: "id0", remaining: 12.5, accruing: null },
      { employeeId: "id1", remaining: 0, accruing: 2.08 },
    ]);
    expect(balanceTemplate("ORG", people)).not.toContain("Camille");
  });
  it.each([
    [0, "AUTRE"],
    [1, "P03"],
    [2, "RTT"],
    [3, "2026-02-31"],
    [3, "2027-01-01"],
    [3, "2024-12-31"],
    [4, ""],
    [5, ""],
    [5, "2.0001"],
    [5, "1e2"],
    [7, "11234"],
    [7, "1234"],
  ] as const)("refuse la valeur incorrecte de la colonne %i (%s)", (index, value) => {
    const row = record.slice();
    row[index] = value;
    expect(parse(row).errors).toHaveLength(1);
  });
  it("bloque les doublons et les lignes mal formées", () => {
    expect(parse(record, record).errors[0]).toContain("Ligne 3");
    expect(
      parseBalances(headers.join(";") + '\n"non terminé', "ORG", people, "2026-12-18").errors,
    ).toHaveLength(1);
    expect(parseBalances("nom;solde\nCamille;10", "ORG", people, "2026-12-18").values).toHaveLength(0);
  });
  it("protège les cellules et détecte ajout, modification et retrait", () => {
    const line: CabinetRow = {
      employee: "=1+1",
      reference: "P01",
      key: "x",
      employeeId: "id0",
      sourceId: "x",
      source: "Cabinet",
      amount: 12.5,
      unit: "€",
      start: "",
      end: "",
      code: "BONUS",
      label: 'Prime; "A"',
    };
    const updated = { ...line, amount: 20 },
      newLine = { ...line, key: "y" },
      deleted = { ...line, key: "z" };
    expect(compareRows([line, deleted], [updated, newLine])).toEqual([
      { before: line, after: updated },
      { after: newLine },
      { before: deleted },
    ]);
    const file = batchCsv("lot", "2026-12", 1, "RH", [line]);
    expect(file).toContain("'=1+1");
    expect(file).toContain('"Prime; ""A"""');
    expect(file).toContain('"12,5"');
    expect(file.startsWith("\uFEFF")).toBe(true);
  });
});
