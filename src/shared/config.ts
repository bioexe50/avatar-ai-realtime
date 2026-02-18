import { readFileSync } from 'fs';
import { resolve } from 'path';
import dotenv from 'dotenv';
import type { HostProfile, ProductInfo, PhaseConfig, TurnPolicy } from './types.js';

dotenv.config();

function loadJson<T>(filename: string): T {
  const filePath = resolve(process.cwd(), 'config', filename);
  const raw = readFileSync(filePath, 'utf-8');
  return JSON.parse(raw) as T;
}

export function loadHosts(): HostProfile[] {
  return loadJson<HostProfile[]>('hosts.json');
}

export function loadProduct(): ProductInfo {
  return loadJson<ProductInfo>('product.json');
}

export function loadShowPhases(): PhaseConfig[] {
  return loadJson<PhaseConfig[]>('show-phases.json');
}

export function loadTurnPolicy(): TurnPolicy {
  return loadJson<TurnPolicy>('turn-policy.json');
}

export function getEnv(key: string, fallback?: string): string {
  const value = process.env[key] ?? fallback;
  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

export function getEnvOptional(key: string): string | undefined {
  return process.env[key];
}
