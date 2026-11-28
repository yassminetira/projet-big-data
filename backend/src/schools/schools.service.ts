import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../core/prisma.service';
import { CreateSchoolDto, UpdateSchoolDto } from './schools.controller';

@Injectable()
export class SchoolsService {
  constructor(private prisma: PrismaService) {}

  list() {
    return this.prisma.db.school.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { students: true, users: true } } },
    });
  }

  async create(dto: CreateSchoolDto) {
    const passwordHash = await bcrypt.hash(dto.adminPassword, 12);
    return this.prisma.db.school.create({
      data: {
        name: dto.name,
        slug: dto.slug,
        currentYear: dto.currentYear,
        users: {
          create: {
            email: dto.adminEmail.toLowerCase(), passwordHash,
            firstName: dto.adminFirstName, lastName: dto.adminLastName, role: 'ADMIN',
          },
        },
      },
      select: { id: true, name: true, slug: true, status: true },
    });
  }

  update(id: string, dto: UpdateSchoolDto) {
    return this.prisma.db.school.update({
      where: { id },
      data: { ...dto, subscriptionEnd: dto.subscriptionEnd ? new Date(dto.subscriptionEnd) : undefined },
    });
  }
}
