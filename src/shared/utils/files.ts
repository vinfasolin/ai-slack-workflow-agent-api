import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";

export function resolveProjectPath(...segments: string[]) {
  return path.resolve(process.cwd(), ...segments);
}

export async function pathExists(targetPath: string) {
  try {
    await access(targetPath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export async function ensureDirectory(directoryPath: string) {
  await mkdir(directoryPath, { recursive: true });
  return directoryPath;
}

export async function ensureParentDirectory(filePath: string) {
  const directoryPath = path.dirname(filePath);
  await ensureDirectory(directoryPath);
  return directoryPath;
}

export async function readTextFile(filePath: string) {
  if (!(await pathExists(filePath))) {
    return null;
  }

  return readFile(filePath, "utf8");
}

export async function writeTextFile(filePath: string, content: string) {
  await ensureParentDirectory(filePath);
  await writeFile(filePath, content, "utf8");
  return filePath;
}

export async function readJsonFile<T>(filePath: string) {
  const content = await readTextFile(filePath);

  if (!content) {
    return null;
  }

  return JSON.parse(content) as T;
}

export async function writeJsonFile(filePath: string, content: unknown) {
  await writeTextFile(filePath, `${JSON.stringify(content, null, 2)}\n`);
  return filePath;
}

export async function deleteFileIfExists(filePath: string) {
  if (!(await pathExists(filePath))) {
    return false;
  }

  await rm(filePath, { force: true });
  return true;
}

export function normalizeFileExtension(extension: string) {
  const normalized = extension.trim().toLowerCase().replace(/^\.+/, "");

  if (!normalized) {
    return "";
  }

  return `.${normalized}`;
}

export function createSafeFilename(input: string, extension = "") {
  const baseName =
    input
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 120) || "file";

  return `${baseName}${normalizeFileExtension(extension)}`;
}

export function createTimestampedFilename(prefix: string, extension = "") {
  const timestamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-");

  return createSafeFilename(`${prefix}-${timestamp}`, extension);
}