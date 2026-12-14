import { describe, expect, it } from 'vitest';
import { decryptText, encryptText, readEncryptedSecrets } from '../crypto';

describe('crypto', () => {
  it('cifra e decifra texto com a mesma senha', async () => {
    const secret = JSON.stringify({ openai: 'sk-test-123' });
    const box = await encryptText(secret, 'senha-forte-123');

    expect(box.v).toBe(1);
    expect(box.algo).toBe('AES-GCM');
    expect(box.data).not.toContain('sk-test-123');

    const plain = await decryptText(box, 'senha-forte-123');
    expect(plain).toBe(secret);
  });

  it('falha ao decifrar com senha incorreta', async () => {
    const box = await encryptText('conteudo', 'correta');
    await expect(decryptText(box, 'errada')).rejects.toThrow();
  });

  it('extrai encryptedSecrets de um backup JSON quando presente', () => {
    const raw = JSON.stringify({
      encryptedSecrets: { v: 1, algo: 'AES-GCM', kdf: 'PBKDF2-SHA256', iterations: 1, salt: 'a', iv: 'b', data: 'c' },
    });
    expect(readEncryptedSecrets(raw)?.data).toBe('c');
    expect(readEncryptedSecrets('{}')).toBeNull();
    expect(readEncryptedSecrets('invalido')).toBeNull();
  });
});
