import type { TaskStatus } from "@prisma/client";
import { Icon } from "@/components/atelier/Studio";
import { TaskStatusForm } from "../../events/TaskStatusForm";
import { CustomTaskActions } from "../../events/[id]/CustomTaskActions";
import { TaskAttachmentUploadForm } from "../../events/[id]/TaskAttachmentUploadForm";
import { deleteTaskAttachment } from "../../events/attachmentActions";
import { moveTask, updateStepInFile } from "../../events/actions";
import { sendManualReminder } from "../../notifications/actions";

type Member = { id: string; user: { firstName: string | null; lastName: string | null; email: string } };
type Item = {
  id: string;
  label: string;
  dueDate: Date;
  proofLabel: string | null;
  proofRequired: boolean;
  taskTemplateId: string | null;
  assignedMembershipId: string | null;
  status: TaskStatus;
  attachments: { id: string; fileName: string | null; sizeBytes: number; uploadedByMembershipId: string | null }[];
};
export function StageTools({
  task,
  admin,
  memberId,
  members,
  position,
  total,
}: {
  task: Item;
  admin: boolean;
  memberId: string;
  members: Member[];
  position: number;
  total: number;
}) {
  return (
    <div className="stageTools studioNative">
      {task.proofLabel || task.attachments.length ? (
        <section>
          <h3>{task.proofRequired ? "Justificatif requis" : "Pièces jointes"}</h3>
          {task.proofLabel ? <p>{task.proofLabel}</p> : null}
          {task.attachments.map((f) => (
            <div key={f.id} className="row stageDoc">
              <a target="_blank" rel="noreferrer" className="textAction" href={"/api/tasks/attachments/" + f.id}>
                <Icon name="file" />
                {f.fileName || "Pièce jointe"}
              </a>
              <small>{Math.ceil(f.sizeBytes / 1024)} Ko</small>
              {admin || f.uploadedByMembershipId === memberId ? (
                <form action={deleteTaskAttachment.bind(null, f.id)}>
                  <button type="submit" className="tool" aria-label={"Supprimer " + (f.fileName || "cette pièce")}>
                    <Icon name="bin" />
                  </button>
                </form>
              ) : null}
            </div>
          ))}
          {task.proofLabel && task.status !== "CANCELLED" ? <TaskAttachmentUploadForm taskId={task.id} /> : null}
        </section>
      ) : null}
      <section>
        <h3>État de l’étape</h3>
        <TaskStatusForm key={task.status} currentStatus={task.status} action={updateStepInFile.bind(null, task.id)} />
        {task.assignedMembershipId && task.status !== "DONE" && task.status !== "CANCELLED" ? (
          <form action={sendManualReminder.bind(null, task.id)}>
            <button className="textAction" type="submit">
              <Icon name="mail" />
              Envoyer un rappel au responsable
            </button>
          </form>
        ) : null}
      </section>
      {admin ? (
        <section>
          <h3>Organisation de l’étape</h3>
          <CustomTaskActions
            task={{
              id: task.id,
              label: task.label,
              dueDate: task.dueDate.toISOString().slice(0, 10),
              assignedMembershipId: task.assignedMembershipId,
              taskTemplateId: task.taskTemplateId,
            }}
            members={members}
          />
          {total > 1 ? (
            <div className="row stepOrder">
              <span>
                Position {position + 1} sur {total}
              </span>
              {(["up", "down"] as const).map((d) => (
                <form key={d} action={moveTask.bind(null, task.id, d)}>
                  <button
                    type="submit"
                    disabled={d === "up" ? position === 0 : position === total - 1}
                    aria-label={d === "up" ? "Monter dans le parcours" : "Descendre dans le parcours"}
                    className="tool"
                  >
                    <Icon name="down" className={d === "up" ? "rotate-180" : ""} />
                  </button>
                </form>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
