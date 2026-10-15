import { defaultStudentRepo } from '../../../modules/storage/repositories/student-repo.ts';
import type { StudentProfile } from '../../../modules/storage/types/storage.types.ts';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const className = searchParams.get('className') || 'default';
    const students = await defaultStudentRepo.listStudents(className);
    return Response.json({ students });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as StudentProfile;
    if (!body.id || !body.name) {
      return Response.json({ error: 'id and name are required' }, { status: 400 });
    }
    const saved = await defaultStudentRepo.saveStudent(body);
    return Response.json(saved, { status: 201 });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 400 });
  }
}
