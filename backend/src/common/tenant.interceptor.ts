import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { AuthUser } from './decorators';
import { TenantCtx, tenantStorage } from './tenant-context';

@Injectable()
export class TenantInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<any> {
    const user = ctx.switchToHttp().getRequest().user as AuthUser | undefined;
    if (!user) return next.handle();
    // Le SUPER_ADMIN n'a pas d'école : il n'accède donc à aucune table métier.
    const store: TenantCtx = { schoolId: user.schoolId, bypass: false };
    return new Observable((sub) => tenantStorage.run(store, () => next.handle().subscribe(sub)));
  }
}
