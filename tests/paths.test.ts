import * as fs from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readJson, RENAME_RETRY_MS, writeJson } from '../src/core/paths.ts';
import { tempDir } from './helpers.ts';

vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  return { ...real, rename: vi.fn(real.rename) };
});

const rename = vi.mocked(fs.rename);
const busy = (code: string) => Object.assign(new Error(code), { code });

// back to the real rename, also when a test fails halfway
afterEach(() => rename.mockReset());

describe('writeJson', () => {
  it('tries the rename again while another process has the file open', async () => {
    const dir = await tempDir();
    const file = join(dir, 'settings.json');
    await writeJson(file, { a: 1 });
    rename.mockRejectedValueOnce(busy('EPERM')).mockRejectedValueOnce(busy('EBUSY'));
    await writeJson(file, { a: 2 });
    expect(rename).toHaveBeenCalledTimes(4);
    expect(await readJson(file)).toEqual({ a: 2 });
    expect(await fs.readdir(dir)).toEqual(['settings.json']);
  });

  it('gives up after the last pause or at once on other errors, without leaving the temporary file', async () => {
    const dir = await tempDir();
    const file = join(dir, 'settings.json');
    await writeJson(file, { a: 1 });
    rename.mockClear();
    rename.mockRejectedValue(busy('EACCES'));
    await expect(writeJson(file, { a: 2 })).rejects.toThrow('EACCES');
    expect(rename).toHaveBeenCalledTimes(RENAME_RETRY_MS.length + 1);
    rename.mockClear();
    rename.mockRejectedValue(busy('EXDEV'));
    await expect(writeJson(file, { a: 3 })).rejects.toThrow('EXDEV');
    expect(rename).toHaveBeenCalledTimes(1);
    expect(await readJson(file)).toEqual({ a: 1 });
    expect(await fs.readdir(dir)).toEqual(['settings.json']);
  });
});
