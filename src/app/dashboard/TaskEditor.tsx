"use client";
import { useEffect } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { saveWorkspaceTask } from "./events/actions";
import type { Choice } from "./WeekStrip";

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="add" disabled={pending}>
      {pending ? "Enregistrement…" : label}
    </button>
  );
}
export function TaskEditor({
  task,
  owner,
  journeys,
  day,
  members,
  onSaved,
}: {
  task?: { id: string; label: string };
  owner?: string | null;
  journeys: Choice[];
  day: string;
  members: Choice[];
  onSaved: (date?: string) => void;
}) {
  const [result, action] = useFormState(saveWorkspaceTask, undefined);
  useEffect(() => {
    if (result?.ok) onSaved(result.day);
  }, [result, onSaved]);
  return (
    <form className="studioForm" action={action}>
      {task ? (
        <>
          <p>{task.label}</p>
          <input type="hidden" name="task" value={task.id} />
        </>
      ) : (
        <>
          <label>
            Parcours
            <select name="event" required>
              {journeys.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Intitulé de la tâche
            <input name="label" required data-first maxLength={240} pattern=".*\S.*" />
          </label>
          <label>
            Échéance
            <input name="dueDate" type="date" required defaultValue={day} />
          </label>
        </>
      )}
      <label>
        Responsable
        <select name="assignedMembershipId" required defaultValue={owner || ""}>
          <option value="" disabled>
            Choisir
          </option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      {result && !result.ok ? (
        <p role="alert" className="studioAlert">
          {result.error}
        </p>
      ) : null}
      <Submit label={task ? "Enregistrer" : "Ajouter la tâche"} />
    </form>
  );
}
