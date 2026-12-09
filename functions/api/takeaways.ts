import { getOrGenerateCategoryTakeaway } from '../../server/takeawayService';
import {
  TAKEAWAY_MAX_ARTICLES,
  TakeawayApiRequest,
} from '../../shared/takeaways';

interface Env {
  GEMINI_API_KEY?: string;
}

interface PagesContext<TEnv = Env> {
  request: Request;
  env: TEnv;
}

type PagesFunction<TEnv = Env> = (
  context: PagesContext<TEnv>
) => Promise<Response> | Response;

const jsonHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

export const onRequestOptions: PagesFunction<Env> = async () => {
  return new Response(null, { status: 204, headers: jsonHeaders });
};

export const onRequestPost: PagesFunction<Env> = async (context) => {
  let body: Partial<TakeawayApiRequest>;
  try {
    body = (await context.request.json()) as Partial<TakeawayApiRequest>;
  } catch {
    return new Response(
      JSON.stringify({
        status: 'error',
        code: 'INVALID_JSON',
        message: 'Invalid JSON request body.',
      }),
      { status: 400, headers: jsonHeaders }
    );
  }

  const region =
    body.region === 'GLOBAL' ? 'GLOBAL' : body.region === 'ID' ? 'ID' : null;
  const categoryId =
    typeof body.categoryId === 'string'
      ? body.categoryId.trim().slice(0, 64)
      : '';
  const categoryName =
    typeof body.categoryName === 'string'
      ? body.categoryName.trim().slice(0, 80)
      : '';
  const rawArticles = Array.isArray(body.articles)
    ? body.articles.slice(0, TAKEAWAY_MAX_ARTICLES)
    : [];
  const forceRefresh = Boolean(body.forceRefresh);

  if (!region || !categoryId || categoryId === 'all' || rawArticles.length === 0) {
    return new Response(
      JSON.stringify({
        status: 'error',
        code: 'INVALID_REQUEST',
        message:
          'A specific categoryId, region, and articles list are required for category takeaway generation.',
      }),
      { status: 400, headers: jsonHeaders }
    );
  }

  try {
    const takeaway = await getOrGenerateCategoryTakeaway({
      region,
      categoryId,
      categoryName: categoryName || categoryId,
      articles: rawArticles,
      forceRefresh,
      apiKey: context.env.GEMINI_API_KEY,
    });

    return new Response(
      JSON.stringify({
        status: 'ok',
        takeaway,
      }),
      { status: 200, headers: jsonHeaders }
    );
  } catch (error: unknown) {
    const errObj = error as {
      statusCode?: number;
      errorCode?: string;
      message?: string;
    };
    const statusCode =
      typeof errObj?.statusCode === 'number' ? errObj.statusCode : 502;
    const message =
      error instanceof Error
        ? error.message
        : 'Unable to generate category takeaway.';

    return new Response(
      JSON.stringify({
        status: 'error',
        code: errObj?.errorCode || 'TAKEAWAY_ERROR',
        message,
      }),
      { status: statusCode, headers: jsonHeaders }
    );
  }
};
