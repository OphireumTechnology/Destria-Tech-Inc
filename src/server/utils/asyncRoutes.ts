import type { NextFunction, Request, Response, RequestHandler } from 'express';

/** Express 4 does not forward rejected route promises automatically. */
export function asyncRoute(handler: RequestHandler): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      Promise.resolve(handler(req, res, next)).catch(next);
    } catch (error) {
      next(error);
    }
  };
}

/** Wrap async callbacks at registration, retaining Express route overloads,
 * synchronous middleware and four-argument error handlers. */
export function protectAsyncRoutes<T extends object>(router: T): T {
  const methods = ['get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'all', 'use'] as const;
  const target = router as Record<string, unknown>;
  const wrap = (handler: unknown): unknown => {
    if (Array.isArray(handler)) return handler.map(wrap);
    if (typeof handler === 'function' && handler.length < 4 && handler.constructor.name === 'AsyncFunction') {
      return asyncRoute(handler as RequestHandler);
    }
    return handler;
  };
  for (const method of methods) {
    const original = target[method];
    if (typeof original !== 'function') continue;
    target[method] = function (this: T, ...args: unknown[]) {
      return Reflect.apply(original, this, args.map(wrap));
    };
  }
  return router;
}
