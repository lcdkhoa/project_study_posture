import { defaultSettingsRepo } from '../../../modules/storage/repositories/settings-repo.ts';
import type { SystemSettings } from '../../../modules/storage/types/storage.types.ts';

export async function GET() {
  try {
    const settings = await defaultSettingsRepo.getSettings();
    return Response.json(settings);
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as Partial<SystemSettings>;
    const updated = await defaultSettingsRepo.updateSettings(body);
    return Response.json(updated);
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 400 });
  }
}
