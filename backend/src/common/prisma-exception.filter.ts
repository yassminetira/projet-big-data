import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import { Prisma } from '@prisma/client';

@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  catch(e: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const map: Record<string, [number, string]> = {
      P2002: [409, 'Valeur déjà utilisée (doublon)'],
      P2025: [404, 'Introuvable'],
      P2003: [409, 'Référence invalide ou élément encore utilisé'],
    };
    const [status, message] = map[e.code] ?? [500, 'Erreur base de données'];
    host.switchToHttp().getResponse().status(status).json({ statusCode: status, message });
  }
}
