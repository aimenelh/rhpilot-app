"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getCurrentMembership, getCurrentUser } from "@/lib/auth";
import { canUpdateTask, isOrganizationAdmin } from "@/lib/accessPolicy";
import { triggerEmployeeEvent } from "@/lib/eventEngine";
import type { TaskStatus, Prisma } from "@prisma/client";
import { ACTIVE_TASK_SCOPE } from "@/lib/activeTaskScope";
import { parseIsoDateOnly } from "@/lib/dateOnly";
import { userFacingError } from "@/lib/userFacingError";

export type TriggerEventFormState = { error: string } | undefined;

const ALLOWED_STATUSES: TaskStatus[] = [
  "TO_PREPARE",
  "TODO",
  "IN_PROGRESS",
  "WAITING_EXTERNAL",
  "DONE",
  "CANCELLED",
];

export async function triggerEvent(
  employeeId: string,
  _prevState: TriggerEventFormState,
  formData: FormData
): Promise<TriggerEventFormState> {
  const membership = await getCurrentMembership();
  const user = await getCurrentUser();
  if (!membership || !user) {
    return { error: "Session expirée, veuillez recharger la page." };
  }
  if (!isOrganizationAdmin(membership)) {
    return { error: "Seuls les propriétaires et administrateurs peuvent générer un parcours." };
  }

  const eventTemplateKey = String(formData.get("eventTemplateKey") ?? "");
  const triggerDateRaw = String(formData.get("triggerDate") ?? "");

  if (!eventTemplateKey) return { error: "Choisissez un type d'événement." };
  const triggerDate = parseIsoDateOnly(triggerDateRaw);
  if (!triggerDate) {
    return { error: "La date de l'événement n'est pas valide. Utilisez le format AAAA-MM-JJ." };
  }

  let employeeEventId: string;
  try {
    const employeeEvent = await triggerEmployeeEvent({
      organizationId: membership.organizationId,
      employeeId,
      eventTemplateKey,
      triggerDate,
      actorUserId: user.id,
    });
    employeeEventId = employeeEvent.id;
  } catch (err) {
    return { error: userFacingError(err, "Une erreur est survenue.") };
  }

  redirect(
    `/dashboard/events/${employeeEventId}?flash=${encodeURIComponent("Plan d'action généré")}`
  );
}

export async function triggerEventQuick(formData: FormData) {
  const membership = await getCurrentMembership();
  const user = await getCurrentUser();
  if (!membership || !user) {
    throw new Error("Non authentifié ou aucune organisation active");
  }
  if (!isOrganizationAdmin(membership)) {
    throw new Error("Seuls les propriétaires et administrateurs peuvent modifier la structure des parcours.");
  }

  const employeeId = String(formData.get("employeeId") ?? "");
  const eventTemplateKey = String(formData.get("eventTemplateKey") ?? "");
  const triggerDateRaw = String(formData.get("triggerDate") ?? "");

  if (!employeeId || !eventTemplateKey || !triggerDateRaw) {
    throw new Error("Suggestion invalide : données manquantes.");
  }
  const triggerDate = parseIsoDateOnly(triggerDateRaw);
  if (!triggerDate) {
    throw new Error("La date de l'événement n'est pas valide. Utilisez le format AAAA-MM-JJ.");
  }

  const employeeEvent = await triggerEmployeeEvent({
    organizationId: membership.organizationId,
    employeeId,
    eventTemplateKey,
    triggerDate,
    actorUserId: user.id,
  });

  redirect(
    `/dashboard/events/${employeeEvent.id}?flash=${encodeURIComponent("Plan d'action généré")}`
  );
}

async function persistTaskStatus(taskId: string, formData: FormData, quick = false) {
  const membership = await getCurrentMembership();
  const user = await getCurrentUser();
  if (!membership || !user) {
    throw new Error("Non authentifié ou aucune organisation active");
  }

  // Isolation multi-tenant : vérification explicite en plus des clés
  // composites du schéma, comme partout ailleurs dans l'application.
  const task = await prisma.task.findFirst({
    where: { id: taskId, organizationId: membership.organizationId, ...ACTIVE_TASK_SCOPE },
    include: { employeeEvent: { include: { employee: true } } },
  });
  if (!task) throw new Error("Tâche introuvable dans cette organisation");
  if (!canUpdateTask(membership, task)) {
    throw new Error("Vous n'êtes pas autorisé à modifier cette tâche.");
  }
  if(quick && (task.status==="CANCELLED" || ((task.status==="DONE") !== (formData.get("status")==="TODO")))){
    throw new Error("Cette étape a changé. Actualisez le dossier.");
  }
  if (quick && task.proofRequired) {
    throw new Error("Ouvrez le parcours pour vérifier la pièce attendue avant de terminer cette étape.");
  }

  const statusRaw = String(formData.get("status") ?? "");
  if (!ALLOWED_STATUSES.includes(statusRaw as TaskStatus)) {
    throw new Error("Statut invalide");
  }
  const status = statusRaw as TaskStatus;

  await prisma.$transaction([
    prisma.task.update({
      where: { id: taskId },
      data: {
        status,
        completedAt: status === "DONE" ? new Date() : null,
      },
    }),
    prisma.auditLog.create({
      data: {
        id: randomUUID(),
        organizationId: membership.organizationId,
        actorUserId: user.id,
        action: "task.status_updated",
        entityType: "Task",
        entityId: taskId,
        metadata: { status },
      },
    }),
  ]);

  return task.employeeEventId;
}

export async function updateStepInFile(taskId:string,formData:FormData){
  await persistTaskStatus(taskId,formData);
  revalidatePath("/dashboard","layout");
}

export async function updateTaskStatus(taskId: string, formData: FormData) {
  const employeeEventId = await persistTaskStatus(taskId, formData);
  redirect(
    `/dashboard/events/${employeeEventId}?flash=${encodeURIComponent("Statut mis à jour")}`
  );
}

export async function completeDashboardTask(
  taskId: string,
  _previous: { error: string } | undefined,
  _formData: FormData
): Promise<{ error: string } | undefined> {
  try {
    // Même validation de session, d'organisation et de droits que dans le parcours.
    const data = new FormData();
    data.set("status", "DONE");
    const eventId = await persistTaskStatus(taskId, data, true);
    revalidatePath("/dashboard", "layout");
    revalidatePath(`/dashboard/events/${eventId}`);
    return undefined;
  } catch (error) {
    return { error: userFacingError(error, "Cette action n'a pas pu être enregistrée. Réessayez.") };
  }
}

/**
 * Assignation manuelle d'une tâche restée "À assigner" — par exemple
 * parce qu'aucun manager n'était renseigné, ou qu'aucune/plusieurs
 * personnes étaient marquées "RH" au moment de la génération du
 * parcours. RH Pilot ne recalcule jamais automatiquement après coup
 * (voir resolveAssignedMembershipId) — c'est une vraie personne qui
 * choisit explicitement, jamais une déduction silencieuse.
 */
async function persistAssignment(taskId: string, formData: FormData) {
  const membership = await getCurrentMembership();
  const user = await getCurrentUser();
  if (!membership || !user) {
    throw new Error("Non authentifié ou aucune organisation active");
  }
  if (!isOrganizationAdmin(membership)) {
    throw new Error("Seuls les propriétaires et administrateurs peuvent modifier la structure des parcours.");
  }

  const task = await prisma.task.findFirst({
    where: { id: taskId, organizationId: membership.organizationId, ...ACTIVE_TASK_SCOPE },
  });
  if (!task) throw new Error("Tâche introuvable dans cette organisation");

  const assignedMembershipId = String(formData.get("assignedMembershipId") ?? "").trim();
  if (!assignedMembershipId) throw new Error("Veuillez choisir une personne.");

  // Vérifie que la personne choisie appartient bien à cette organisation.
  const targetMembership = await prisma.membership.findFirst({
    where: { id: assignedMembershipId, organizationId: membership.organizationId, deletedAt: null },
  });
  if (!targetMembership) throw new Error("Cette personne ne fait pas partie de votre organisation.");

  await prisma.$transaction([
    prisma.task.update({
      where: { id: taskId },
      data: { assignedMembershipId },
    }),
    prisma.auditLog.create({
      data: {
        id: randomUUID(),
        organizationId: membership.organizationId,
        actorUserId: user.id,
        action: "task.assigned_manually",
        entityType: "Task",
        entityId: taskId,
        metadata: { assignedMembershipId },
      },
    }),
  ]);

  return task.employeeEventId;
}

export async function assignTask(taskId: string, formData: FormData) {
  const eventId = await persistAssignment(taskId,formData);
  redirect(
    `/dashboard/events/${eventId}?flash=${encodeURIComponent("Tâche assignée")}`
  );
}

/**
 * Archive un parcours (par exemple un doublon créé par erreur) —
 * jamais de suppression définitive, cohérent avec le reste du
 * produit. Ses tâches restent en base pour l'historique, simplement
 * masquées de toutes les listes actives.
 */
export async function archiveEmployeeEvent(eventId: string) {
  const membership = await getCurrentMembership();
  const user = await getCurrentUser();
  if (!membership || !user) {
    throw new Error("Non authentifié ou aucune organisation active");
  }
  if (!isOrganizationAdmin(membership)) {
    throw new Error("Seuls les propriétaires et administrateurs peuvent modifier la structure des parcours.");
  }

  const event = await prisma.employeeEvent.findFirst({
    where: { id: eventId, organizationId: membership.organizationId, deletedAt: null },
  });
  if (!event) throw new Error("Parcours introuvable dans cette organisation");

  await prisma.$transaction([
    prisma.employeeEvent.update({
      where: { id: eventId },
      data: { deletedAt: new Date() },
    }),
    prisma.auditLog.create({
      data: {
        id: randomUUID(),
        organizationId: membership.organizationId,
        actorUserId: user.id,
        action: "employeeEvent.archived",
        entityType: "EmployeeEvent",
        entityId: eventId,
      },
    }),
  ]);

  redirect(
    `/dashboard/employees/${event.employeeId}?flash=${encodeURIComponent("Parcours archivé")}`
  );
}

/**
 * Ajoute une tâche manuelle à un parcours déjà généré — parce que le
 * fonctionnement de chaque entreprise diffère, un gabarit ne peut
 * jamais tout prévoir. Toujours assignée dès la création (l'assignant
 * choisit directement qui), donc jamais "À assigner" comme les tâches
 * de gabarit peuvent l'être.
 */
async function persistNewTask(employeeEventId: string, formData: FormData) {
  const membership = await getCurrentMembership();
  const user = await getCurrentUser();
  if (!membership || !user) {
    throw new Error("Non authentifié ou aucune organisation active");
  }
  if (!isOrganizationAdmin(membership)) {
    throw new Error("Seuls les propriétaires et administrateurs peuvent modifier la structure des parcours.");
  }

  const event = await prisma.employeeEvent.findFirst({
    where: { id: employeeEventId, organizationId: membership.organizationId, deletedAt: null, employee: { deletedAt: null } },
  });
  if (!event) throw new Error("Parcours introuvable dans cette organisation");

  const label = String(formData.get("label") ?? "").trim();
  const dueDateRaw = String(formData.get("dueDate") ?? "");
  const assignedMembershipId = String(formData.get("assignedMembershipId") ?? "").trim();

  if (!label) throw new Error("Le libellé de la tâche est obligatoire.");
  const dueDate = parseIsoDateOnly(dueDateRaw);
  if (!dueDate) {
    throw new Error("L'échéance n'est pas valide. Utilisez le format AAAA-MM-JJ.");
  }
  if (!assignedMembershipId) throw new Error("Veuillez choisir un responsable.");

  const assignedMember = await prisma.membership.findFirst({
    where: { id: assignedMembershipId, organizationId: membership.organizationId, deletedAt: null },
  });
  if (!assignedMember) throw new Error("Cette personne ne fait pas partie de votre organisation.");

  const lastTask = await prisma.task.findFirst({
    where: { employeeEventId, organizationId: membership.organizationId },
    orderBy: { stepOrder: "desc" },
  });
  const nextStepOrder = (lastTask?.stepOrder ?? 0) + 1;

  await prisma.$transaction([
    prisma.task.create({
      data: {
        organizationId: membership.organizationId,
        employeeEventId,
        taskTemplateId: null,
        label,
        stepOrder: nextStepOrder,
        dueDate,
        deadlineType: "USER_DEFINED",
        resolutionRole: "MANAGER_DIRECT", // jamais affiché : la tâche est toujours déjà assignée
        assignedMembershipId,
      },
    }),
    prisma.auditLog.create({
      data: {
        id: randomUUID(),
        organizationId: membership.organizationId,
        actorUserId: user.id,
        action: "task.added_manually",
        entityType: "EmployeeEvent",
        entityId: employeeEventId,
        metadata: { label },
      },
    }),
  ]);

}

export async function addCustomTask(employeeEventId: string, formData: FormData) {
  await persistNewTask(employeeEventId,formData);
  redirect(`/dashboard/events/${employeeEventId}?flash=${encodeURIComponent("Tâche ajoutée")}`);
}

/**
 * Réordonnancement par échange avec la tâche voisine (flèches
 * monter/descendre) plutôt qu'un vrai glisser-déposer — plus simple,
 * plus sûr, sans nouvelle dépendance, largement suffisant pour un
 * parcours qui compte rarement plus de 10 étapes.
 */
export async function moveTask(taskId: string, direction: "up" | "down") {
  const membership = await getCurrentMembership();
  if (!membership || !isOrganizationAdmin(membership) || !["up", "down"].includes(direction)) {
    throw new Error("Action non autorisée.");
  }

  const task = await prisma.task.findFirst({
    where: { id: taskId, organizationId: membership.organizationId, ...ACTIVE_TASK_SCOPE },
  });
  if (!task) throw new Error("Tâche introuvable dans cette organisation");

  const siblings = await prisma.task.findMany({
    where: { employeeEventId: task.employeeEventId, organizationId: membership.organizationId },
    orderBy: { stepOrder: "asc" },
  });

  const currentIndex = siblings.findIndex((t) => t.id === taskId);
  const swapIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
  if (swapIndex < 0 || swapIndex >= siblings.length) return; // déjà en haut/bas, rien à faire

  const swapWith = siblings[swapIndex];

  await prisma.$transaction([
    prisma.task.update({ where: { id: task.id }, data: { stepOrder: swapWith.stepOrder } }),
    prisma.task.update({ where: { id: swapWith.id }, data: { stepOrder: task.stepOrder } }),
  ]);

  revalidatePath("/dashboard/employees/[id]","page");
  revalidatePath(`/dashboard/events/${task.employeeEventId}`);
}

/**
 * Modifier une étape, qu'elle vienne d'un gabarit standard ou d'un
 * ajout manuel — l'esprit copilote signifie qu'aucun parcours n'est
 * figé : si "Entretien d'intégration +30j" ne correspond pas à la
 * façon de faire d'une entreprise, le RH garde toujours la main pour
 * l'ajuster. Ne modifie jamais le gabarit lui-même, seulement cette
 * tâche précise, pour ce salarié précis.
 */
export async function updateCustomTask(taskId: string, formData: FormData) {
  const membership = await getCurrentMembership();
  const user = await getCurrentUser();
  if (!membership || !user) throw new Error("Non authentifié ou aucune organisation active");
  if (!isOrganizationAdmin(membership)) {
    throw new Error("Seuls les propriétaires et administrateurs peuvent modifier la structure des parcours.");
  }
  if (!isOrganizationAdmin(membership)) {
    throw new Error("Seuls les propriétaires et administrateurs peuvent modifier la structure des parcours.");
  }

  const task = await prisma.task.findFirst({
    where: { id: taskId, organizationId: membership.organizationId, ...ACTIVE_TASK_SCOPE },
    include: { employeeEvent: true },
  });
  if (!task) throw new Error("Tâche introuvable dans cette organisation");

  const label = String(formData.get("label") ?? "").trim();
  const dueDateRaw = String(formData.get("dueDate") ?? "");
  const assignedMembershipId = String(formData.get("assignedMembershipId") ?? "").trim();
  const rememberForFuture = formData.get("rememberForFuture") === "on";

  if (!label) throw new Error("Le libellé de la tâche est obligatoire.");
  const newDueDate = parseIsoDateOnly(dueDateRaw);
  if (!newDueDate) {
    throw new Error("L'échéance n'est pas valide. Utilisez le format AAAA-MM-JJ.");
  }
  if (!assignedMembershipId) throw new Error("Veuillez choisir un responsable.");

  const assignedMember = await prisma.membership.findFirst({
    where: { id: assignedMembershipId, organizationId: membership.organizationId, deletedAt: null },
  });
  if (!assignedMember) throw new Error("Cette personne ne fait pas partie de votre organisation.");


  const operations: Prisma.PrismaPromise<unknown>[] = [
    prisma.task.update({
      where: { id: taskId },
      data: { label, dueDate: newDueDate, assignedMembershipId },
    }),
    prisma.auditLog.create({
      data: {
        id: randomUUID(),
        organizationId: membership.organizationId,
        actorUserId: user.id,
        action: "task.edited_manually",
        entityType: "Task",
        entityId: taskId,
        metadata: { newLabel: label },
      },
    }),
  ];

  // Mémoriser cette personnalisation pour les futurs parcours de ce
  // type — uniquement possible pour une étape issue d'un vrai gabarit
  // (une étape déjà manuelle n'a aucun gabarit à personnaliser), et
  // uniquement si le RH l'a explicitement demandé.
  if (rememberForFuture && task.taskTemplateId) {
    const offsetDays = Math.round(
      (newDueDate.getTime() - task.employeeEvent.triggerDate.getTime()) / (1000 * 60 * 60 * 24)
    );
    operations.push(
      prisma.taskTemplateOverride.upsert({
        where: {
          organizationId_taskTemplateId: {
            organizationId: membership.organizationId,
            taskTemplateId: task.taskTemplateId,
          },
        },
        create: {
          organizationId: membership.organizationId,
          taskTemplateId: task.taskTemplateId,
          action: "MODIFIED",
          label,
          dueOffsetDays: offsetDays,
        },
        update: { action: "MODIFIED", label, dueOffsetDays: offsetDays },
      })
    );
  }

  await prisma.$transaction(operations);

  revalidatePath("/dashboard/employees/[id]","page");
  revalidatePath(`/dashboard/events/${task.employeeEventId}`);
  revalidatePath("/dashboard/configuration");
}

/**
 * Supprimer une étape, gabarit ou personnalisée — un vrai retrait,
 * pas juste un statut "Annulée" (toujours disponible séparément si un
 * RH préfère garder la trace qu'une étape existait sans être faite).
 * Le journal d'audit garde le libellé supprimé, pour ne jamais perdre
 * complètement la trace de ce qui a été retiré.
 */
export async function deleteCustomTask(taskId: string, rememberForFuture: boolean) {
  const membership = await getCurrentMembership();
  const user = await getCurrentUser();
  if (!membership || !user) throw new Error("Non authentifié ou aucune organisation active");
  if (!isOrganizationAdmin(membership)) {
    throw new Error("Seuls les propriétaires et administrateurs peuvent modifier la structure des parcours.");
  }

  const task = await prisma.task.findFirst({
    where: { id: taskId, organizationId: membership.organizationId, ...ACTIVE_TASK_SCOPE },
  });
  if (!task) throw new Error("Tâche introuvable dans cette organisation");

  const operations: Prisma.PrismaPromise<unknown>[] = [
    prisma.task.delete({ where: { id: taskId } }),
    prisma.auditLog.create({
      data: {
        id: randomUUID(),
        organizationId: membership.organizationId,
        actorUserId: user.id,
        action: "task.deleted_manually",
        entityType: "EmployeeEvent",
        entityId: task.employeeEventId,
        metadata: { deletedLabel: task.label },
      },
    }),
  ];

  // Ne plus jamais générer cette étape pour les futurs parcours de ce
  // type — uniquement pour une étape issue d'un vrai gabarit, et
  // uniquement si le RH l'a explicitement demandé.
  if (rememberForFuture && task.taskTemplateId) {
    operations.push(
      prisma.taskTemplateOverride.upsert({
        where: {
          organizationId_taskTemplateId: {
            organizationId: membership.organizationId,
            taskTemplateId: task.taskTemplateId,
          },
        },
        create: {
          organizationId: membership.organizationId,
          taskTemplateId: task.taskTemplateId,
          action: "REMOVED",
        },
        update: { action: "REMOVED", label: null, dueOffsetDays: null },
      })
    );
  }

  await prisma.$transaction(operations);

  revalidatePath("/dashboard/employees/[id]","page");
  revalidatePath(`/dashboard/events/${task.employeeEventId}`);
  revalidatePath("/dashboard/configuration");
}

type WorkspaceSave = {ok:true;day?:string}|{ok:false;error:string}|undefined;

/** The in-place editors use the same permission checks and audit trail as the full journey. */
export async function saveWorkspaceTask(_previous:WorkspaceSave,data:FormData):Promise<WorkspaceSave>{
 try {
  const taskId=String(data.get("task")??"");
  if(taskId)await persistAssignment(taskId,data);
  else {
    const eventId=String(data.get("event")??"");
    const label=String(data.get("label")??"").trim();
    if(!eventId||!label||label.length>240)return {ok:false,error:"Vérifiez le parcours et l’intitulé de la tâche."};
    await persistNewTask(eventId,data);
  }
  revalidatePath("/dashboard","layout");
  return taskId?{ok:true}:{ok:true,day:String(data.get("dueDate"))};
 } catch(error) {
  return {ok:false,error:userFacingError(error,"Enregistrement impossible. Actualisez le dossier puis réessayez.")};
 }
}

export async function reopenWorkspaceTask(taskId:string){
 try{
  const data=new FormData();
  data.set("status","TODO");
  await persistTaskStatus(taskId,data,true);
  revalidatePath("/dashboard","layout");
  return {ok:true};
 }catch(error){return {ok:false,error:userFacingError(error,"Impossible de rouvrir cette étape.")}}
}
