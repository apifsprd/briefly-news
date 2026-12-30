import {
  handleTakeawayRequest,
  TakeawayHandlerEnv,
} from '../../shared/api/takeawayHandler';

interface PagesContext<TEnv = TakeawayHandlerEnv> {
  request: Request;
  env: TEnv;
}

type PagesFunction<TEnv = TakeawayHandlerEnv> = (
  context: PagesContext<TEnv>
) => Promise<Response> | Response;

export const onRequestPost: PagesFunction<TakeawayHandlerEnv> = async (
  context
) => {
  return handleTakeawayRequest(context.request, context.env);
};

export const onRequestOptions: PagesFunction<TakeawayHandlerEnv> = async (
  context
) => {
  return handleTakeawayRequest(context.request, context.env);
};
