import { defaultSessionRepo } from '../../../../modules/storage/repositories/session-repo.ts';
import { isSafeId } from '../../../../modules/storage/data-dir.ts';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!isSafeId(id)) {
      return Response.json({ error: 'Invalid session id' }, { status: 400 });
    }
    const session = await defaultSessionRepo.getSession(id);
    if (!session) {
      return Response.json({ error: 'Session not found' }, { status: 404 });
    }
    return Response.json(session);
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!isSafeId(id)) {
      return Response.json({ error: 'Invalid session id' }, { status: 400 });
    }
    const success = await defaultSessionRepo.deleteSession(id);
    if (!success) {
      return Response.json({ error: 'Session not found or delete failed' }, { status: 404 });
    }
    return Response.json({ success: true });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
