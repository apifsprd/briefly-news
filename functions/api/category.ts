import { handleCategoryRequest } from '../../shared/api/categoryHandler';

interface Env {}

interface PagesContext<TEnv = Env> {
  request: Request;
  env: TEnv;
}

type PagesFunction<TEnv = Env> = (
  context: PagesContext<TEnv>
) => Promise<Response> | Response;

export const onRequestGet: PagesFunction<Env> = async (context) => {
  return handleCategoryRequest(context.request);
};

export const onRequestOptions: PagesFunction<Env> = async (context) => {
  return handleCategoryRequest(context.request);
};
