import { homedir } from 'node:os';
import { join } from 'node:path';

export const local = join(homedir(), '.cache', 'bell-city-agent');
export const socket = join(local, 'mcp.sock');
export const host = '127.0.0.1';
export const port = 41067;
export const gamePort = 41068;
