import { type Employee, isDeleted, type NameStaffRequest, notNamed } from '@credo/shared';
import { STAFF_LIST } from './staff-list';
import { type Asking, change } from './whole';

/**
 * People named in one write of the list. A person is named where they are still unnamed (their name is
 * their code), or already hold this name, which is a press again after its answer was lost; one named
 * by somebody else meanwhile, one deleted and one the list does not hold are skipped and left as they
 * are. Each person named now comes back as the change to enter, their record before and after.
 */
export async function nameStaff(asking: Asking, { names }: NameStaffRequest) {
  const { answer, copy } = await change(asking, STAFF_LIST, ({ records }) => {
    const held = new Map(records.map(({ record }) => [record.id, record]));
    const changes: { id: string; before: Employee; after: Employee }[] = [];
    let named = 0;
    for (const { id, name } of names) {
      const person = held.get(id);
      if (!person || isDeleted(person)) continue;
      if (person.name === name) named += 1;
      else if (notNamed(person)) {
        named += 1;
        changes.push({ id, before: person, after: { ...person, name } });
      }
    }
    return {
      put: changes.map(({ after }) => after),
      answer: { named, skipped: names.length - named, changes },
    };
  });
  return { ...answer, copy };
}
