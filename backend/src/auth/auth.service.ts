import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuthUser } from '../common/decorators';
import { runAsSystem } from '../common/tenant-context';
import { PrismaService } from '../core/prisma.service';

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService) {}

  async login(email: string, password: string) {
    const user = await runAsSystem(() =>
      this.prisma.db.user.findUnique({ where: { email: email.toLowerCase() }, include: { school: true } }),
    );
    if (!user || !user.isActive || !(await bcrypt.compare(password, user.passwordHash)))
      throw new UnauthorizedException('Identifiants invalides');
    if (user.school?.status === 'SUSPENDED') throw new ForbiddenException('École suspendue');
    if (user.school?.subscriptionEnd && user.school.subscriptionEnd < new Date())
      throw new ForbiddenException('Abonnement expiré');
    const payload: AuthUser = { sub: user.id, role: user.role, schoolId: user.schoolId };
    return {
      accessToken: await this.jwt.signAsync(payload),
      user: {
        id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName,
        role: user.role, schoolId: user.schoolId, schoolName: user.school?.name ?? null, avatar: user.avatar, phone: user.phone,
      },
    };
  }

  async me(u: AuthUser) {
    const user = await runAsSystem(() =>
      this.prisma.db.user.findUnique({ where: { id: u.sub }, include: { school: true } }),
    );
    if (!user) throw new UnauthorizedException();
    return {
      id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName,
      role: user.role, schoolId: user.schoolId, schoolName: user.school?.name ?? null, avatar: user.avatar, phone: user.phone,
    };
  }
}
