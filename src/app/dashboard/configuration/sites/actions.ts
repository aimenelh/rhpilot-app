"use server";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getCurrentMembership } from "@/lib/auth";
import { AUTH_CONTEXT_COOKIE } from "@/lib/authContext";
import { isOrganizationAdmin } from "@/lib/accessPolicy";
import { parseIsoDateOnly } from "@/lib/dateOnly";
import { dateKey } from "@/lib/pilotPlanning";
import { prisma } from "@/lib/prisma";
import { checkSiret, normalizeSiret } from "@/lib/siret";
import { cleanName, nameKey, locationOn } from "@/lib/workSites";
import { employeeSelection, staffItem, type SiteCommand } from "./data";

class Problem extends Error {}
const stale = "La situation a changé. Actualisez la page et vérifiez votre sélection.";
const denied = "Seuls les administrateurs de cette entreprise peuvent gérer les sites.";
function field(raw: unknown, n: number) {
  if (typeof raw !== "string" || raw.trim().length > n) throw new Problem("Vérifiez la longueur des champs.");
  return cleanName(raw) || null;
}
export async function changeSites(cmd: SiteCommand): Promise<{ error?: string; success?: string; id?: string }> {
  const m = await getCurrentMembership();
  if (!m || !isOrganizationAdmin(m) || cookies().get(AUTH_CONTEXT_COOKIE)?.value === "employee")
    return { error: denied };
  const { organizationId, userId: actorUserId } = m;
  let result;
  try {
    result = await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM organizations WHERE id=${organizationId} FOR UPDATE`;
        const actor = await tx.membership.findFirst({
          where: {
            id: m.id,
            userId: actorUserId,
            organizationId,
            deletedAt: null,
            accessRole: { in: ["OWNER", "ADMIN"] },
            organization: { deletedAt: null },
            user: { deletedAt: null },
          },
          select: { organization: { select: { siret: true } } },
        });
        if (!actor) throw new Problem(denied);
        const today = dateKey(new Date());
        const sites = await tx.workSite.findMany({ where: { organizationId } });
        if (cmd.op === "assign" || cmd.op === "cancel") {
          const since = typeof cmd.date === "string" ? parseIsoDateOnly(cmd.date) : null;
          if (!since || !/^((19|20|21)\d\d)-\d\d-\d\d$/.test(cmd.date))
            throw new Problem("Choisissez une date valide.");
          if (
            !Array.isArray(cmd.people) ||
            !cmd.people.length ||
            cmd.people.some((p) => !p || typeof p.id !== "string" || !p.id)
          )
            throw new Problem("Sélectionnez au moins un salarié.");
          if (cmd.siteId !== null && !sites.some((s) => s.id === cmd.siteId && !s.archivedOn))
            throw new Problem("Ce site n’est plus disponible.");
          if (cmd.op === "cancel" && cmd.date <= today)
            throw new Problem("Seul un changement à venir peut être annulé.");
          const ids = cmd.people.map((p) => p.id);
          await tx.$queryRaw`SELECT id FROM employees WHERE "organizationId"=${organizationId} AND id=ANY(${ids}::text[]) ORDER BY id FOR UPDATE`;
          const staff = (
            await tx.employee.findMany({
              where: { organizationId, id: { in: ids }, deletedAt: null },
              select: employeeSelection,
            })
          ).map(staffItem);
          if (staff.length !== ids.length) throw new Problem(stale);
          const expected = new Map(cmd.people.map((p) => [p.id, p.stamp]));
          const changes = [];
          for (const p of staff) {
            if (expected.get(p.id) !== p.stamp) throw new Problem(stale);
            const entry = p.moves.find((a) => a.from === cmd.date);
            const before = locationOn(p.moves, cmd.date);
            if (cmd.op === "cancel") {
              if (!entry) throw new Problem(stale);
              const previous = p.moves.find((a) => a.from < cmd.date);
              if (previous?.closed)
                throw new Problem(
                  "Ce changement réactiverait un site archivé. Choisissez un autre site à cette date.",
                );
            } else {
              if (cmd.date < p.from || (p.until && cmd.date > p.until && cmd.siteId !== null))
                throw new Problem("La date choisie est hors contrat pour " + p.name + ".");
              if (before === (cmd.siteId ?? "none")) continue;
            }
            changes.push({ id: p.id, before, entry: !!entry });
          }
          if (!changes.length) throw new Problem("Ces salariés ont déjà ce rattachement à cette date.");
          const affected = { organizationId, since, employeeId: { in: changes.map((p) => p.id) } };
          // Remplacer uniquement la date choisie. Les mouvements antérieurs et ultérieurs restent en place.
          if (changes.some((p) => p.entry)) await tx.siteAssignment.deleteMany({ where: affected });
          if (cmd.op === "assign")
            await tx.siteAssignment.createMany({
              data: changes.map((p) => ({
                organizationId,
                employeeId: p.id,
                since,
                siteId: cmd.siteId,
                revision: randomUUID(),
              })),
            });
          await tx.auditLog.createMany({
            data: changes.map((p) => ({
              id: randomUUID(),
              organizationId,
              actorUserId,
              action: cmd.op === "cancel" ? "site.cancelled" : "site.assigned",
              entityType: "Employee",
              entityId: p.id,
              metadata: { from: cmd.date, previous: p.before, siteId: cmd.op === "cancel" ? null : cmd.siteId },
            })),
          });
          const n = changes.length;
          return {
            success:
              cmd.op === "cancel"
                ? "Changement annulé."
                : n + " rattachement" + (n === 1 ? " enregistré." : "s enregistrés."),
          };
        }
        if (cmd.op !== "save" && cmd.op !== "archive" && cmd.op !== "restore") throw new Problem(stale);
        const old = sites.find((s) => s.id === cmd.id);
        if (cmd.id !== undefined && (!old || old.revision !== cmd.revision)) throw new Problem(stale);
        const revision = randomUUID();
        let id: string, success: string;
        if (cmd.op === "save") {
          if (old?.archivedOn) throw new Problem("Restaurez le site pour le modifier.");
          const name = field(cmd.name, 100),
            address = field(cmd.address, 180),
            city = field(cmd.city, 90),
            postcode = field(cmd.postcode, 5);
          if (!name) throw new Problem("Donnez un nom au site.");
          if (postcode && !/^\d{5}$/.test(postcode)) throw new Problem("Le code postal doit contenir 5 chiffres.");
          const check = cmd.siret?.trim() ? checkSiret(cmd.siret) : null;
          if (check && !check.ok) throw new Problem(check.error);
          const siret = check?.siret ?? null;
          const company = normalizeSiret(actor.organization.siret);
          if (company && siret && siret.slice(0, 9) !== company.slice(0, 9))
            throw new Problem("Ce SIRET ne correspond pas au SIREN de cette entreprise.");
          const key = nameKey(name);
          if (sites.some((s) => s.id !== old?.id && (s.nameKey === key || (!!siret && s.siret === siret))))
            throw new Problem("Ce nom ou ce SIRET existe déjà. Vérifiez aussi les sites archivés.");
          const data = { name, nameKey: key, address, postcode, city, siret, revision };
          const saved = old
            ? await tx.workSite.update({ where: { id: old.id }, data })
            : await tx.workSite.create({ data: { ...data, organizationId } });
          id = saved.id;
          success = old ? "Site modifié." : "Site créé. Vous pouvez maintenant y rattacher des salariés.";
        } else {
          if (!old || !!old.archivedOn !== (cmd.op === "restore")) throw new Problem(stale);
          if (cmd.op === "archive") {
            const rows = await tx.employee.findMany({
              where: { organizationId, deletedAt: null, siteAssignments: { some: { siteId: old.id } } },
              select: employeeSelection,
            });
            if (
              rows
                .map(staffItem)
                .some(
                  (p) =>
                    locationOn(p.moves, today) === old.id ||
                    p.moves.some((a) => a.from > today && a.siteId === old.id),
                )
            )
              throw new Problem(
                "Transférez les salariés encore rattachés et annulez les arrivées prévues avant d’archiver ce site.",
              );
          }
          await tx.workSite.update({
            where: { id: old.id },
            data: { revision, archivedOn: cmd.op === "archive" ? new Date(today) : null },
          });
          id = old.id;
          success = cmd.op === "archive" ? "Site archivé. Son historique est conservé." : "Site restauré.";
        }
        await tx.auditLog.create({
          data: {
            id: randomUUID(),
            organizationId,
            actorUserId,
            action:
              "site." +
              (cmd.op === "save" ? (old ? "updated" : "created") : cmd.op === "archive" ? "archived" : "restored"),
            entityType: "WorkSite",
            entityId: id,
          },
        });
        return { success, id };
      },
      { maxWait: 10000, timeout: 20000 },
    );
  } catch (error) {
    return {
      error:
        error instanceof Problem
          ? error.message
          : "Impossible d’enregistrer ce changement. Actualisez la page et réessayez.",
    };
  }
  revalidatePath("/dashboard", "layout");
  return result;
}
