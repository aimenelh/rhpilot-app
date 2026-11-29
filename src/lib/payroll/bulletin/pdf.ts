/**
 * Bulletin de paie au modèle rénové (C. trav. art. R3243-1 et R3243-2 ; arrêté du
 * 25 février 2016 dans sa rédaction issue de l'arrêté du 31 janvier 2023, article 1),
 * obligatoire pour les rémunérations versées à compter du 1er janvier 2027.
 *
 * Le rendu ne recalcule rien : les lignes du moteur sont rangées dans les rubriques du
 * modèle par ./layout (partagé avec l'aperçu à l'écran), dans son ordre et avec ses
 * libellés. Les trois lignes fiscales s'affichent même à zéro, avec leur cumul annuel
 * (BOSS) ; le détail des lignes regroupées figure en annexe, comme un verso.
 */
import PDFDocument from "pdfkit";
import { BulletinLayoutError, MANDATORY_RUBRICS, NET_CATEGORIES, aggregateRubric, annexGroups, classifyContributions, netCategory, netItemLabel, optionalRubrics, type RubricKey, type RubricPart, type RubricValue } from "./layout";
import type { PayslipLine, PayslipResult } from "./types";

export { BulletinLayoutError, classifyContributions };

export type BulletinPdfInput = {
  result: PayslipResult;
  employer: { name: string; address: string; siret: string; nafCode: string; urssafReference?: string };
  employee: { name: string; address: string; position: string; classification: string; coefficient?: string; hireDate: string; seniority?: string; exitDate?: string | null; socialSecurityNumber?: string };
  collectiveAgreement: string;
  paymentDate: string;
  contractMonthlyHours: number;
};

export class BulletinPdfPrerequisiteError extends Error {
  constructor(public readonly missing: string[]) {
    super("Informations obligatoires manquantes pour éditer le bulletin de paie.");
    this.name = "BulletinPdfPrerequisiteError";
  }
}

const NBSP = " ";
const MARGIN = 28;
const WIDTH = 539;
const INK = "#17181C";
const SOFT = "#5E6068";
const FAINT = "#8A8C93";
const BORDER = "#DCD8D2";
const PANEL = "#F6F4F1";
const ACCENT = "#F28A2E";

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

function money(value: number): string {
  const rounded = round2(value);
  const negative = rounded < 0;
  const [integer, decimals] = Math.abs(rounded).toFixed(2).split(".");
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${negative ? "-" : ""}${grouped},${decimals}`;
}

function rate(value: number | undefined, unit: "PERCENT" | "HOURLY" = "PERCENT"): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return "";
  if (unit === "HOURLY") return value.toFixed(4).replace(".", ",");
  let text = (value * 100).toFixed(4);
  while (text.endsWith("0") && text.split(".")[1].length > 2) text = text.slice(0, -1);
  return `${text.replace(".", ",")}${NBSP}%`;
}

function quantity(line: Pick<PayslipLine, "quantity" | "unit" | "base">): string {
  if (line.quantity === undefined) return line.base !== undefined ? money(line.base) : "";
  const value = Number.isInteger(line.quantity) ? String(line.quantity) : line.quantity.toFixed(2).replace(".", ",");
  return line.unit === "HOURS" ? `${value}${NBSP}h` : line.unit === "DAYS" ? `${value}${NBSP}j` : value;
}

function hours(value: number): string {
  return `${value.toFixed(2).replace(".", ",")}${NBSP}h`;
}

function frDate(day: string): string {
  return day.slice(0, 10).split("-").reverse().join("/");
}

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

// Colonnes : libellé | base | taux salarial | part salarié | taux employeur | part employeur
const COL = {
  label: { x: MARGIN + 6, w: 214 },
  base: { x: MARGIN + 222, w: 66 },
  rate: { x: MARGIN + 290, w: 50 },
  amount: { x: MARGIN + 342, w: 70 },
  employerRate: { x: MARGIN + 414, w: 50 },
  employerAmount: { x: MARGIN + 466, w: 67 },
};

type Cells = { base?: string; rate?: string; amount?: string; employerRate?: string; employerAmount?: string };
type RowStyle = "group" | "normal" | "total" | "highlight" | "muted";
type Row = Cells & { label: string; style?: RowStyle; indent?: boolean };

class Page {
  y = MARGIN;
  /** En-tête de la rubrique en cours, redessiné en haut de page après un saut. */
  header: (() => void) | null = null;
  constructor(readonly doc: PDFKit.PDFDocument) {}
  bottom() { return this.doc.page.height - MARGIN - 30; }
  ensure(height: number) {
    if (this.y + height <= this.bottom()) return;
    this.doc.addPage();
    this.y = MARGIN;
    this.header?.();
  }
}

/**
 * Tronque un texte pour qu'il tienne sur une ligne dans la police courante.
 * pdfkit revient à la ligne dès qu'une largeur est donnée, même avec
 * lineBreak: false ; sans cette coupe, un libellé long chevauche la ligne suivante.
 */
function fit(doc: PDFKit.PDFDocument, text: string, width: number): string {
  if (doc.widthOfString(text) <= width) return text;
  let end = text.length;
  while (end > 1 && doc.widthOfString(`${text.slice(0, end).trimEnd()}…`) > width) end -= 1;
  return `${text.slice(0, end).trimEnd()}…`;
}

/** Limite un texte à quelques lignes (coupe au mot, points de suspension), en gardant la fin donnée intacte. */
function clampLines(doc: PDFKit.PDFDocument, text: string, width: number, maxLines: number, lineGap: number, keepEnd = ""): string {
  const maxHeight = maxLines * (doc.currentLineHeight(true) + lineGap) + 0.5;
  if (doc.heightOfString(text, { width, lineGap }) <= maxHeight) return text;
  const body = keepEnd && text.endsWith(keepEnd) ? text.slice(0, -keepEnd.length).trimEnd() : text;
  const end = body === text ? "" : ` ${keepEnd.trim()}`;
  const words = body.split(" ");
  while (words.length > 1 && doc.heightOfString(`${words.join(" ")}…${end}`, { width, lineGap }) > maxHeight) words.pop();
  return `${words.join(" ")}…${end}`;
}

/** Titre de rubrique du modèle, avec les intitulés de colonnes qu'il prévoit. */
function drawSection(page: Page, title: string, labels: Cells, continued = false) {
  const { doc } = page;
  const height = 16;
  doc.font("Helvetica-Bold").fontSize(6.6).fillColor(INK);
  doc.text(fit(doc, continued ? `${title} (suite)` : title, COL.base.x - COL.label.x - 6), COL.label.x, page.y + 5, { lineBreak: false });
  doc.font("Helvetica-Bold").fontSize(5.6).fillColor(FAINT);
  const cell = (text: string | undefined, col: { x: number; w: number }) => { if (text) doc.text(text, col.x, page.y + 6, { width: col.w, align: "right", lineBreak: false }); };
  cell(labels.base, COL.base);
  cell(labels.rate, COL.rate);
  cell(labels.amount, COL.amount);
  cell(labels.employerRate, COL.employerRate);
  cell(labels.employerAmount, COL.employerAmount);
  doc.moveTo(MARGIN, page.y + height).lineTo(MARGIN + WIDTH, page.y + height).lineWidth(0.9).strokeColor(INK).stroke();
  page.y += height + 3;
}

function openSection(page: Page, title: string, labels: Cells, minimumBelow = 24) {
  page.header = null;
  page.ensure(19 + minimumBelow);
  page.y += 4;
  drawSection(page, title, labels);
  page.header = () => drawSection(page, title, labels, true);
}

function drawRow(page: Page, row: Row, zebra = false) {
  const { doc } = page;
  const style = row.style ?? "normal";
  const height = style === "group" ? 12 : style === "highlight" ? 18 : style === "total" ? 15 : 10.8;
  page.ensure(height + 4);
  if (style === "highlight") {
    doc.rect(MARGIN, page.y - 1, WIDTH, height).fill(PANEL);
    doc.rect(MARGIN, page.y - 1, 3, height).fill(ACCENT);
  } else if (style === "total") doc.rect(MARGIN, page.y - 1, WIDTH, height).fill(PANEL);
  else if (zebra && style === "normal") doc.rect(MARGIN, page.y - 1, WIDTH, height).fill("#FBFAF8");
  const bold = style !== "normal" && style !== "muted";
  const size = style === "highlight" ? 8 : style === "total" ? 7 : 6.4;
  const textY = page.y + (style === "highlight" ? 4.5 : style === "total" ? 3.5 : 1.5);
  doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(size).fillColor(style === "muted" ? SOFT : INK);
  const indent = row.indent ? 8 : 0;
  const labelX = COL.label.x + indent + (style === "highlight" ? 3 : 0);
  const labelWidth = (row.base || row.rate ? COL.label.w : COL.amount.x - COL.label.x - 8) - indent;
  doc.text(fit(doc, row.label, labelWidth), labelX, textY, { width: labelWidth, lineBreak: false });
  const cell = (text: string | undefined, col: { x: number; w: number }, color = INK) => { if (text) doc.fillColor(color).text(text, col.x, textY, { width: col.w, align: "right", lineBreak: false }); };
  cell(row.base, COL.base, SOFT);
  cell(row.rate, COL.rate, SOFT);
  cell(row.amount, COL.amount);
  cell(row.employerRate, COL.employerRate, SOFT);
  cell(row.employerAmount, COL.employerAmount);
  // Deux totaux qui se suivent restent deux lignes distinctes.
  page.y += height + (style === "total" || style === "highlight" ? 2 : 0);
}

function contributionCells(value: RubricValue, options: { employerOnly?: boolean } = {}): Cells {
  if (options.employerOnly) return { employerAmount: money(value.employerAmount) };
  return {
    base: value.base !== undefined ? money(value.base) : "",
    rate: value.amount ? rate(value.rate) : "",
    amount: value.amount ? money(-value.amount) : "",
    employerRate: value.employerAmount ? rate(value.employerRate) : "",
    employerAmount: value.employerAmount ? money(value.employerAmount) : "",
  };
}

function missingFields(input: BulletinPdfInput): string[] {
  const missing: string[] = [];
  const checks: Array<[string, string | undefined]> = [
    ["Nom de l'employeur", input.employer.name], ["Adresse de l'employeur", input.employer.address], ["SIRET", input.employer.siret], ["Code APE", input.employer.nafCode],
    ["Nom du salarié", input.employee.name], ["Emploi du salarié", input.employee.position], ["Classification du salarié", input.employee.classification],
    ["Convention collective ou référence au Code du travail", input.collectiveAgreement], ["Date de paiement", input.paymentDate],
    // Mention obligatoire (C. trav. art. R3243-1) : numéro sous lequel les cotisations sont versées à l'Urssaf.
    ["Numéro de compte Urssaf (Configuration > Organisation)", input.employer.urssafReference],
  ];
  for (const [label, value] of checks) if (!value || !value.trim()) missing.push(label);
  return missing;
}

/** Net des heures exonérées pour un bulletin calculé avant l'ajout du champ : reconstitué depuis la CSG des heures. */
function legacyOvertimeNet(result: PayslipResult): { month: number; year: number } {
  const deductibleRate = result.lines.find((line) => line.code === "CSG_DEDUCTIBLE")?.rate ?? 0.068;
  const factor = 1 - 0.9825 * deductibleRate;
  const overtimeCsg = result.lines.find((line) => line.code === "CSG_NON_IMPOSABLE");
  const monthGross = overtimeCsg?.base ? round2(overtimeCsg.base / 0.9825) : 0;
  const month = monthGross > 0 ? round2(monthGross - round2((overtimeCsg?.base ?? 0) * deductibleRate)) : 0;
  return { month, year: round2(result.yearToDate.overtimeTaxExemptGross * factor) };
}

function drawBulletin(doc: PDFKit.PDFDocument, input: BulletinPdfInput) {
  const { result } = input;
  const page = new Page(doc);
  const totals = result.totals;
  const rubrics = classifyContributions(result);

  // En-tête
  doc.rect(MARGIN, page.y, WIDTH, 50).fill(INK);
  doc.rect(MARGIN, page.y, 4, 50).fill(ACCENT);
  doc.font("Helvetica-Bold").fontSize(15).fillColor("white").text("BULLETIN DE PAIE", MARGIN + 14, page.y + 10);
  doc.font("Helvetica").fontSize(7.2).fillColor("#D9D7D3").text(`${MONTHS[result.period.month - 1]} ${result.period.year} : du ${frDate(result.period.first)} au ${frDate(result.period.last)}  ·  ${hours(totals.hoursPaid)} rémunérées  ·  payé le ${frDate(input.paymentDate)}`, MARGIN + 14, page.y + 32);
  doc.font("Helvetica-Bold").fontSize(9.5).fillColor("white");
  doc.text(fit(doc, input.employer.name, 280), MARGIN, page.y + 11, { width: WIDTH - 14, align: "right", lineBreak: false });
  doc.font("Helvetica").fontSize(6.4).fillColor("#D9D7D3").text(`SIRET ${input.employer.siret}  ·  APE ${input.employer.nafCode}`, MARGIN, page.y + 27, { width: WIDTH - 14, align: "right" });
  page.y += 58;

  // Identification. La colonne employeur s'allonge si la convention tient sur deux lignes,
  // et le cadre suit : aucun texte ne se superpose.
  const top = page.y;
  const LEFT_WIDTH = 245;
  const RIGHT_WIDTH = 255;
  const STEP = 11;
  doc.font("Helvetica-Bold").fontSize(6.2).fillColor(ACCENT).text("EMPLOYEUR", MARGIN + 10, top + 8);
  let leftY = top + 19;
  doc.font("Helvetica").fontSize(6.8).fillColor(INK).text(fit(doc, input.employer.address, LEFT_WIDTH), MARGIN + 10, leftY, { width: LEFT_WIDTH, lineBreak: false });
  leftY += STEP;
  if (input.employer.urssafReference?.trim()) {
    doc.fillColor(SOFT).text(fit(doc, `Cotisations versées à l'Urssaf, compte ${input.employer.urssafReference}`, LEFT_WIDTH), MARGIN + 10, leftY, { width: LEFT_WIDTH, lineBreak: false });
    leftY += STEP;
  }
  const conventionGap = 1.4;
  // Si l'intitulé est trop long, on coupe le milieu mais on garde le numéro IDCC.
  const conventionText = `Convention : ${input.collectiveAgreement}`;
  const convention = clampLines(doc, conventionText, LEFT_WIDTH, 2, conventionGap, /\(IDCC \d{4}\)$/.exec(conventionText)?.[0] ?? "");
  doc.fillColor(SOFT).text(convention, MARGIN + 10, leftY, { width: LEFT_WIDTH, lineGap: conventionGap });
  leftY += doc.heightOfString(convention, { width: LEFT_WIDTH, lineGap: conventionGap }) + (STEP - doc.currentLineHeight(true) - conventionGap);
  doc.text(`Horaire contractuel : ${input.contractMonthlyHours.toFixed(2).replace(".", ",")} h par mois`, MARGIN + 10, leftY, { width: LEFT_WIDTH, lineBreak: false });
  const leftBottom = leftY + doc.currentLineHeight(true);

  const right = MARGIN + 272;
  doc.font("Helvetica-Bold").fontSize(6.2).fillColor(ACCENT).text("SALARIÉ", right, top + 8);
  doc.font("Helvetica-Bold").fontSize(8.2).fillColor(INK);
  doc.text(fit(doc, input.employee.name, RIGHT_WIDTH), right, top + 18, { width: RIGHT_WIDTH, lineBreak: false });
  doc.font("Helvetica").fontSize(6.8).fillColor(SOFT).text(fit(doc, input.employee.address || " ", RIGHT_WIDTH), right, top + 30, { width: RIGHT_WIDTH, lineBreak: false });
  const classification = [input.employee.position, input.employee.classification, input.employee.coefficient ? `coefficient ${input.employee.coefficient}` : ""].filter(Boolean).join("  ·  ");
  doc.fillColor(INK).text(fit(doc, classification, RIGHT_WIDTH), right, top + 41, { width: RIGHT_WIDTH, lineBreak: false });
  const dates = [`Entrée le ${frDate(input.employee.hireDate)}`, input.employee.seniority ? `ancienneté ${input.employee.seniority}` : "", input.employee.exitDate ? `sortie le ${frDate(input.employee.exitDate)}` : "", input.employee.socialSecurityNumber ? `n° SS ${input.employee.socialSecurityNumber}` : ""].filter(Boolean).join("  ·  ");
  doc.fillColor(SOFT).text(fit(doc, dates, RIGHT_WIDTH), right, top + 52, { width: RIGHT_WIDTH, lineBreak: false });
  const rightBottom = top + 52 + doc.currentLineHeight(true);

  const partiesHeight = Math.max(68, Math.ceil(Math.max(leftBottom, rightBottom) - top + 8));
  doc.roundedRect(MARGIN, top, WIDTH, partiesHeight, 3).lineWidth(0.6).strokeColor(BORDER).stroke();
  page.y = top + partiesHeight + 4;

  // Éléments de rémunération, puis MONTANT BRUT
  openSection(page, "ÉLÉMENTS DE RÉMUNÉRATION", { base: "Nombre ou base", rate: "Taux", amount: "Montant" });
  let zebra = false;
  for (const line of result.lines.filter((candidate) => candidate.section === "GROSS")) {
    const hourly = line.code === "BASE" || line.code.startsWith("HS_") || line.code.startsWith("HC_") || line.code === "ENTRY_EXIT" || line.code.startsWith("ABS_");
    drawRow(page, { label: line.label, base: quantity(line), rate: line.rate !== undefined ? rate(line.rate, hourly ? "HOURLY" : "PERCENT") : "", amount: money(line.amount ?? 0) }, zebra);
    zebra = !zebra;
  }
  page.header = null;
  drawRow(page, { label: "MONTANT BRUT", amount: money(totals.grossTotal), style: "highlight" });
  if (Math.abs(totals.grossTotal - totals.grossSubject) > 0.005) drawRow(page, { label: "dont montant brut soumis à cotisations", amount: money(totals.grossSubject), style: "muted" });

  // Cotisations et contributions sociales obligatoires
  const columns: Cells = { base: "Base", rate: "Taux", amount: "Salarié", employerRate: "Taux", employerAmount: "Employeur" };
  openSection(page, "COTISATIONS ET CONTRIBUTIONS SOCIALES OBLIGATOIRES", columns);
  zebra = false;
  let currentGroup: string | undefined;
  for (const rubric of MANDATORY_RUBRICS) {
    const parts = rubrics.get(rubric.key);
    if (!parts?.length) continue;
    if (rubric.group && rubric.group !== currentGroup) drawRow(page, { label: rubric.group, style: "group" });
    currentGroup = rubric.group;
    drawRow(page, { label: rubric.label, ...contributionCells(aggregateRubric(parts), { employerOnly: rubric.employerOnly }), indent: Boolean(rubric.group) }, zebra);
    zebra = !zebra;
  }
  page.header = null;
  const mandatoryParts = MANDATORY_RUBRICS.flatMap((rubric) => rubrics.get(rubric.key) ?? []);
  const mandatoryTotal = aggregateRubric(mandatoryParts);
  drawRow(page, { label: "TOTAL DES COTISATIONS ET CONTRIBUTIONS OBLIGATOIRES", amount: money(-mandatoryTotal.amount), employerAmount: money(mandatoryTotal.employerAmount), style: "total" });
  const exemptions = rubrics.get("EXONERATIONS") ?? [];
  if (exemptions.length > 0) {
    const value = aggregateRubric(exemptions);
    drawRow(page, { label: "EXONÉRATIONS ET ALLÈGEMENTS DE COTISATIONS", amount: value.amount ? money(-value.amount) : "", employerAmount: value.employerAmount ? money(value.employerAmount) : "", style: "total" });
  }

  // Cotisations et contributions sociales facultatives : prévoyance et retraite supplémentaire, détail par tranche admis
  const optional = optionalRubrics(rubrics);
  if (optional.length > 0) {
    openSection(page, "COTISATIONS ET CONTRIBUTIONS SOCIALES FACULTATIVES", columns);
    zebra = false;
    for (const rubric of optional) {
      drawRow(page, { label: rubric.label, ...contributionCells(aggregateRubric(rubric.parts)) }, zebra);
      zebra = !zebra;
    }
    page.header = null;
  }

  drawRow(page, { label: "MONTANT NET SOCIAL", amount: money(totals.netSocial), style: "total" });

  // Remboursements et déductions diverses
  const netItems = result.lines.filter((line) => line.section === "NET_ITEMS");
  const netItemsTotal = round2(netItems.reduce((total, line) => total + (line.amount ?? 0), 0));
  if (Math.abs(round2(totals.grossTotal - totals.employeeContributions + netItemsTotal) - totals.netBeforeTax) > 0.011) {
    throw new BulletinLayoutError("Le net à payer avant impôt ne se retrouve pas à partir des rubriques du bulletin : édition bloquée.");
  }
  if (netItems.length > 0) {
    openSection(page, "REMBOURSEMENTS ET DÉDUCTIONS DIVERSES", { base: "Base", amount: "Salarié" });
    zebra = false;
    for (const category of NET_CATEGORIES) {
      const items = netItems.filter((line) => netCategory(line) === category.key);
      if (items.length === 0) continue;
      if (items.length === 1 && category.key !== "AUTRES") {
        drawRow(page, { label: category.label, base: items[0].quantity !== undefined ? quantity(items[0]) : "", amount: money(items[0].amount ?? 0) }, zebra);
        zebra = !zebra;
        continue;
      }
      drawRow(page, { label: category.label, style: "group" });
      for (const item of items) {
        drawRow(page, { label: netItemLabel(item, category.key), base: item.quantity !== undefined ? quantity(item) : "", amount: money(item.amount ?? 0), indent: true }, zebra);
        zebra = !zebra;
      }
    }
    page.header = null;
  }

  drawRow(page, { label: "MONTANT NET À PAYER AVANT IMPÔT SUR LE REVENU", amount: money(totals.netBeforeTax), style: "total" });

  // Impôt sur le revenu : les trois lignes et leurs cumuls figurent même à zéro (BOSS).
  const w = result.withholding;
  const ytd = result.yearToDate;
  const legacy = totals.overtimeTaxExemptNet === undefined || ytd.overtimeTaxExemptNet === undefined ? legacyOvertimeNet(result) : null;
  openSection(page, "IMPÔT SUR LE REVENU", { base: "Base", rate: "Taux", amount: "Montant", employerAmount: "Cumul annuel" }, 40);
  drawRow(page, { label: "Montant net imposable", amount: money(totals.netTaxable), employerAmount: money(ytd.netTaxable) });
  drawRow(page, { label: "Montant net des HC/HS/RTT exonérées", amount: money(totals.overtimeTaxExemptNet ?? legacy!.month), employerAmount: money(ytd.overtimeTaxExemptNet ?? legacy!.year) }, true);
  drawRow(page, { label: "IMPÔT SUR LE REVENU PRÉLEVÉ À LA SOURCE", base: money(w.base), rate: rate(w.rate), amount: money(-totals.withholdingTax), employerAmount: money(-ytd.withholdingTax), style: "group" });
  const rateLabel = w.mode === "PERSONALIZED" ? `Taux personnalisé transmis par l'administration fiscale${w.rateIdentifier ? ` (réf. ${w.rateIdentifier})` : ""}` : "Taux non personnalisé (grille par défaut)";
  drawRow(page, { label: w.shortContractAllowance > 0 ? `${rateLabel}, après abattement contrat court de ${money(w.shortContractAllowance)} €` : rateLabel, style: "muted", indent: true });
  page.header = null;

  // Montant net à payer, mis en évidence
  page.ensure(44);
  page.y += 5;
  doc.rect(MARGIN, page.y, WIDTH, 30).fill(INK);
  doc.rect(MARGIN, page.y, 4, 30).fill(ACCENT);
  doc.font("Helvetica-Bold").fontSize(10.5).fillColor("white").text("MONTANT NET À PAYER", MARGIN + 14, page.y + 9.5, { lineBreak: false });
  doc.font("Helvetica").fontSize(6.6).fillColor("#D9D7D3").text(`en euros, versé le ${frDate(input.paymentDate)}`, MARGIN + 146, page.y + 12, { lineBreak: false });
  doc.font("Helvetica-Bold").fontSize(12.5).fillColor("white").text(`${money(totals.netPaid)} €`, MARGIN, page.y + 8.5, { width: WIDTH - 12, align: "right", lineBreak: false });
  page.y += 35;

  drawRow(page, { label: "TOTAL VERSÉ PAR L'EMPLOYEUR", employerAmount: money(totals.employerCost), style: "total" });
  page.y += 8;

  // Congés payés et cumuls, côte à côte
  page.ensure(62);
  const boxTop = page.y;
  const boxHeight = 56;
  const leftWidth = 262;
  const rightX = MARGIN + leftWidth + 8;
  const rightWidth = WIDTH - leftWidth - 8;
  const leave = result.paidLeave;
  doc.roundedRect(MARGIN, boxTop, leftWidth, boxHeight, 3).lineWidth(0.6).strokeColor(BORDER).stroke();
  doc.font("Helvetica-Bold").fontSize(6.4).fillColor(INK).text("Congés payés (jours)", MARGIN + 8, boxTop + 7);
  if (leave) {
    const b = leave.balancesAfter;
    const days = (value: number) => value.toFixed(2).replace(".", ",");
    const widths = [104, 46, 46, 46];
    const rows: string[][] = [
      ["", "Acquis", "Pris", "Solde"],
      ["Période N-1", days(b.previousAcquired), days(b.previousTaken), days(Math.max(0, b.previousAcquired - b.previousTaken))],
      ["Période N", days(b.currentAcquired), days(b.currentTaken), days(Math.max(0, b.currentAcquired - b.currentTaken))],
    ];
    rows.forEach((row, r) => {
      let x = MARGIN + 8;
      row.forEach((value, i) => {
        doc.font(r === 0 ? "Helvetica" : i ? "Helvetica-Bold" : "Helvetica").fontSize(r === 0 ? 5.8 : 6.3).fillColor(r === 0 ? FAINT : INK).text(value, x, boxTop + 17 + r * 9, { width: widths[i], align: i ? "right" : "left", lineBreak: false });
        x += widths[i];
      });
    });
    const notes = [
      leave.daysTaken > 0 ? `${days(leave.daysTaken)} j pris ce mois` : "",
      `${days(leave.acquiredThisMonth)} j acquis ce mois`,
      leave.compensatedDays ? `${days(leave.compensatedDays)} j soldés en indemnité compensatrice` : "",
    ].filter(Boolean).join("  ·  ");
    doc.font("Helvetica").fontSize(5.8).fillColor(SOFT);
    doc.text(fit(doc, notes, leftWidth - 16), MARGIN + 8, boxTop + 45, { width: leftWidth - 16, lineBreak: false });
  } else {
    doc.font("Helvetica").fontSize(6).fillColor(SOFT).text("Compteurs non suivis pour ce salarié.", MARGIN + 8, boxTop + 20);
  }

  doc.roundedRect(rightX, boxTop, rightWidth, boxHeight, 3).lineWidth(0.6).strokeColor(BORDER).stroke();
  doc.font("Helvetica-Bold").fontSize(6.4).fillColor(INK).text(`Cumuls ${result.period.year}`, rightX + 8, boxTop + 7);
  const cumuls: Array<[string, string]> = [
    ["Montant brut", money(ytd.grossTotal)], ["Montant net social", money(ytd.netSocial)], ["Net payé", money(ytd.netPaid)],
    ["Plafond SS", money(ytd.ceiling)], ["Heures rémunérées", ytd.hoursPaid.toFixed(2).replace(".", ",")], ["Total versé employeur", money(ytd.employerCost)],
  ];
  const cumulCell = (rightWidth - 16) / 3;
  cumuls.forEach(([label, value], i) => {
    const x = rightX + 8 + (i % 3) * cumulCell;
    const y = boxTop + 17 + Math.floor(i / 3) * 19;
    doc.font("Helvetica").fontSize(5.6).fillColor(FAINT).text(label, x, y, { width: cumulCell - 4, lineBreak: false });
    doc.font("Helvetica-Bold").fontSize(6.6).fillColor(INK).text(value, x, y + 7.5, { width: cumulCell - 4, lineBreak: false });
  });
  page.y = boxTop + boxHeight + 8;

  drawAnnex(page, rubrics, `${MONTHS[result.period.month - 1]} ${result.period.year}`, input.employee.name, input.employer.name);
}

/**
 * Annexe : ventilation des lignes regroupées (BOSS : le détail des rubriques
 * agrégées peut figurer au verso ou sur un document annexe), sur la page qui
 * suit le bulletin, comme un verso.
 */
function drawAnnex(page: Page, rubrics: Map<RubricKey, RubricPart[]>, period: string, employeeName: string, employerName: string) {
  const groups = annexGroups(rubrics);
  if (groups.length === 0) return;

  const { doc } = page;
  page.header = null;
  // Le bulletin tient sur la première page : l'annexe prend la suivante. S'il a déjà débordé,
  // elle suit sur la même page plutôt que d'en ouvrir une de plus.
  const overflowed = doc.bufferedPageRange().count > 1;
  if (overflowed && page.y + 120 <= page.bottom()) {
    page.y += 14;
  } else {
    doc.addPage();
    page.y = MARGIN;
  }
  doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text("Annexe au bulletin de paie", MARGIN, page.y, { lineBreak: false });
  doc.font("Helvetica").fontSize(6.8).fillColor(SOFT).text(fit(doc, `${period}  ·  ${employeeName}  ·  ${employerName}`, WIDTH / 2), MARGIN, page.y + 1.5, { width: WIDTH, align: "right", lineBreak: false });
  page.y += 16;
  openSection(page, "DÉTAIL DES LIGNES REGROUPÉES", { base: "Base", rate: "Taux", amount: "Salarié", employerRate: "Taux", employerAmount: "Employeur" }, 30);
  drawRow(page, { label: "Ventilation des rubriques du bulletin, sans incidence sur ses montants.", style: "muted" });
  for (const group of groups) {
    drawRow(page, { label: group.label, style: "group" });
    let zebra = false;
    for (const part of group.parts) {
      const perHour = part.perHour ? `${quantity({ quantity: part.perHour.quantity, unit: part.perHour.unit })} × ${money(part.perHour.amount)} €` : undefined;
      drawRow(page, {
        label: part.label,
        base: perHour ?? (part.base !== undefined ? money(part.base) : ""),
        rate: part.amount ? rate(part.rate) : "",
        amount: part.amount ? money(-part.amount) : "",
        employerRate: part.employerAmount && !part.perHour ? rate(part.employerRate) : "",
        employerAmount: part.employerAmount ? money(part.employerAmount) : "",
        indent: true,
      }, zebra);
      zebra = !zebra;
    }
  }
  page.header = null;
}

function drawFooter(doc: PDFKit.PDFDocument, pageNumber: number, count: number, engineVersion: string) {
  // Le pied de page est écrit sous la marge basse : on la neutralise pour que pdfkit n'ajoute pas de page.
  doc.page.margins.bottom = 0;
  const y = doc.page.height - 38;
  doc.moveTo(MARGIN, y - 5).lineTo(MARGIN + WIDTH, y - 5).lineWidth(0.5).strokeColor(BORDER).stroke();
  doc.font("Helvetica").fontSize(5.4).fillColor(FAINT);
  doc.text("Dans votre intérêt et pour vous aider à faire valoir vos droits, conservez ce bulletin de paie sans limitation de durée. Pour en savoir plus, consultez la rubrique dédiée au bulletin de paie sur le portail www.service-public.fr.", MARGIN, y, { width: WIDTH - 60 });
  doc.text(`Page ${pageNumber}/${count}`, MARGIN, y, { width: WIDTH, align: "right", lineBreak: false });
  doc.text(`Établi avec RH Pilot (${engineVersion})`, MARGIN, y + 15, { width: WIDTH, align: "right", lineBreak: false });
}

/**
 * Date de création figée sur la date de paiement : deux rendus du même
 * bulletin donnent le même fichier (même empreinte), ce qui évite de
 * republier comme « corrigé » un bulletin identique.
 */
function documentDate(paymentDate: string): Date {
  const date = new Date(`${paymentDate.slice(0, 10)}T12:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? new Date(0) : date;
}

export function renderBulletinPdf(input: BulletinPdfInput): Promise<Buffer> {
  const missing = missingFields(input);
  if (missing.length > 0) throw new BulletinPdfPrerequisiteError(missing);
  // Classement vérifié avant d'ouvrir le document : une rubrique inconnue est une erreur franche, pas un PDF partiel.
  classifyContributions(input.result);
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: MARGIN, bufferPages: true, info: { Title: `Bulletin de paie ${String(input.result.period.month).padStart(2, "0")}/${input.result.period.year}`, Author: input.employer.name, Creator: "RH Pilot", CreationDate: documentDate(input.paymentDate) } });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    try {
      drawBulletin(doc, input);
      const range = doc.bufferedPageRange();
      for (let index = 0; index < range.count; index += 1) {
        doc.switchToPage(range.start + index);
        drawFooter(doc, index + 1, range.count, input.result.engineVersion);
      }
      doc.end();
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}
