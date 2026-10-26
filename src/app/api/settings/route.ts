import { defaultSettingsRepo, sanitizeSettingsPatch } from '../../../modules/storage/repositories/settings-repo.ts';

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
    const body = await request.json();
    const updated = await defaultSettingsRepo.updateSettings(sanitizeSettingsPatch(body));
    return Response.json(updated);
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 400 });
  }
}
