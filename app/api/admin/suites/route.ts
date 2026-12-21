import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/server/auth/auth';
import { getAllSuites } from '@/games/alphabet/server/suites/get-suites.server';
import { importSuiteFromJson } from '@/games/alphabet/server/suites/import-suite.server';
import { suiteImportSchema } from '@/games/alphabet/validators/suite-import';
import { revalidateTag } from 'next/cache';
import { readJsonBody } from '@/server/http/read-json-body';

const MAX_SUITE_BODY_BYTES = 5 * 1024 * 1024;

async function requireAdmin() {
  const session = await auth();
  if (!session?.user || session.user.role !== 'admin') return null;
  return session;
}

export async function GET() {
  const session = await requireAdmin();
  if (!session) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const suites = await getAllSuites();
  return NextResponse.json(suites);
}

export async function POST(request: NextRequest) {
  const session = await requireAdmin();
  if (!session) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await readJsonBody(request, MAX_SUITE_BODY_BYTES);
  if (!body.ok) {
    return NextResponse.json(
      { error: body.status === 413 ? 'Request body too large' : 'Invalid JSON body' },
      { status: body.status },
    );
  }

  const parsed = suiteImportSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 422 }
    );
  }

  try {
    const result = await importSuiteFromJson(parsed.data, {
      createdById: session.user.id,
    });

    revalidateTag('suites', 'max');
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error('[POST /api/admin/suites]', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
