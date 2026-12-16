import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { photoFiles, thumbnail } from '../components/trip-chat/chatPhotos.mjs';

// 첫 방문 시 변환을 기다리지 않도록 새 여행 예시와 기본 표지의 축소본을 함께 만든다.
const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
await mkdir(publicDir + '/landing/small', { recursive: true });
for (const [key, original] of Object.entries(photoFiles)) {
  await sharp(publicDir + original)
    .resize({ width: key === 'keepsake' ? 128 : 448, withoutEnlargement: true })
    .webp({ quality: 76 })
    .toFile(publicDir + thumbnail(original));
}
