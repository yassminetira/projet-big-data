import { AsyncLocalStorage } from 'async_hooks';

export interface TenantCtx {
  schoolId: string | null;
  bypass: boolean;
}

export const tenantStorage = new AsyncLocalStorage<TenantCtx>();

/**
 * Login / me : recherche d'un compte avant de connaitre l'ecole.
 * Le `await` DANS le callback est indispensable : les requetes Prisma sont paresseuses
 * et ne lisent le contexte qu'au moment du await.
 */
export const runAsSystem = <T>(fn: () => PromiseLike<T>): Promise<T> =>
  tenantStorage.run({ schoolId: null, bypass: true }, async () => await fn());
