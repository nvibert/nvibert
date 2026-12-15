import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

export const root = new URL('../../', import.meta.url);

const location = relative => new URL(relative, root);

export async function readText(relative) {
  return readFile(location(relative), 'utf8');
}

export async function readYaml(relative) {
  return YAML.parse(await readText(relative));
}

export async function readJson(relative, fallback) {
  try {
    return JSON.parse(await readText(relative));
  } catch (error) {
    if (error.code === 'ENOENT' && fallback !== undefined) return fallback;
    throw error;
  }
}

/** Writes a file, creating folders as needed. Returns true when the content changed. */
export async function writeText(relative, content) {
  const target = fileURLToPath(location(relative));
  let existing;
  try {
    existing = await readFile(target, 'utf8');
  } catch {
    existing = undefined;
  }
  if (existing === content) return false;
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content);
  return true;
}

export const writeJson = (relative, data) => writeText(relative, `${JSON.stringify(data, null, 2)}\n`);
