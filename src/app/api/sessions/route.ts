import { defaultSessionRepo } from '../../../modules/storage/repositories/session-repo.ts';
import type { SessionRecord } from '../../../modules/storage/types/storage.types.ts';

export async function GET() {
  try {
    const sessions = await defaultSessionRepo.listSessions();
    return Response.json({ sessions });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Omit<SessionRecord, 'id'>;
    if (!body.title || !body.startTime) {
      return Response.json({ error: 'title and startTime are required' }, { status: 400 });
    }
    const id = await defaultSessionRepo.saveSession(body);
    return Response.json({ success: true, id }, { status: 201 });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 400 });
  }
}
