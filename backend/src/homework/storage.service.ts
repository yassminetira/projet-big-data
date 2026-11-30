import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import * as path from 'path';

/**
 * Stockage des fichiers sur disque : <UPLOAD_DIR>/<ecole>/<uuid>.
 * C'est le seul endroit a changer pour passer a Cloudflare R2 ou S3 au deploiement
 * (le disque de Render gratuit est effacé à chaque redémarrage).
 */
@Injectable()
export class StorageService {
  private readonly root = path.resolve(process.env.UPLOAD_DIR ?? 'uploads');

  private full(key: string) {
    const p = path.resolve(this.root, key);
    if (!p.startsWith(this.root + path.sep)) throw new Error('Chemin de fichier invalide');
    return p;
  }
  async save(schoolId: string, data: Buffer): Promise<string> {
    const key = `${schoolId}/${randomUUID()}`;
    const p = this.full(key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, data);
    return key;
  }
  read(key: string): Promise<Buffer> { return fs.readFile(this.full(key)); }
  async remove(key: string): Promise<void> {
    try { await fs.unlink(this.full(key)); } catch { /* deja supprime */ }
  }
}
