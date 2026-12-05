import { afterAll } from 'vitest';
import { pool } from './banco';

// Cada arquivo de teste tem o próprio pool: fechado no fim para o processo terminar sem conexão pendurada.
afterAll(() => pool.end());
