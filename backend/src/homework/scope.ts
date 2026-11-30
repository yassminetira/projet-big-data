import { Prisma } from '@prisma/client';
import { AuthUser } from '../common/decorators';

export const TZ = process.env.SCHOOL_TZ ?? 'Africa/Tunis';

/** Date et heure telles qu'elles s'affichent dans le fuseau de l'ecole. */
export function inTz(d: Date): { date: string; time: string } {
  const p: Record<string, string> = {};
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  for (const x of fmt.formatToParts(d)) p[x.type] = x.value;
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/** Classes que l'utilisateur a le droit de voir (en plus du filtre ecole). */
export function classScope(u: AuthUser): Prisma.SchoolClassWhereInput {
  switch (u.role) {
    case 'TEACHER': return { OR: [{ titularId: u.sub }, { assignments: { some: { teacherId: u.sub } } }] };
    case 'PARENT': return { students: { some: { deletedAt: null, parents: { some: { parentId: u.sub } } } } };
    case 'STUDENT': return { students: { some: { deletedAt: null, userId: u.sub } } };
    default: return {};
  }
}

/** Devoirs visibles : l'enseignant voit les siens, parents et eleves ceux de leurs classes. */
export function homeworkScope(u: AuthUser): Prisma.HomeworkWhereInput {
  switch (u.role) {
    case 'TEACHER': return { teacherId: u.sub };
    case 'PARENT':
    case 'STUDENT': return { class: classScope(u) };
    default: return {};
  }
}

/** Eleves d'une classe et leurs parents (destinataires des notifications). */
export async function classRecipients(db: any, classId: string): Promise<string[]> {
  const rows: any[] = await db.student.findMany({
    where: { classId, deletedAt: null },
    select: { userId: true, parents: { select: { parentId: true } } },
  });
  return rows.flatMap((s) => [s.userId, ...s.parents.map((p: any) => p.parentId)]).filter(Boolean) as string[];
}
