import { mockDelay } from './delay.js';
import type { StatusTarget, StatusUpdateEntry } from './types.js';
import { statusTargetEquals } from './types.js';

export class StatusUpdateServiceError extends Error {
  constructor(public readonly code: 'notFound' | 'aiUpdateIsReadOnly') {
    super(code);
    this.name = 'StatusUpdateServiceError';
  }
}

class MockStatusUpdateServiceImpl {
  private entries: StatusUpdateEntry[];

  constructor(entries: StatusUpdateEntry[] = []) {
    this.entries = [...entries];
  }

  async list(target: StatusTarget): Promise<StatusUpdateEntry[]> {
    await mockDelay(160);
    return this.entries
      .filter((entry) => statusTargetEquals(entry.target, target))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async create(entry: StatusUpdateEntry): Promise<void> {
    await mockDelay(160);
    this.entries.push(entry);
  }

  async update(entry: StatusUpdateEntry): Promise<void> {
    await mockDelay(160);
    if (entry.source !== 'MANUAL') {
      throw new StatusUpdateServiceError('aiUpdateIsReadOnly');
    }

    const index = this.entries.findIndex((item) => item.id === entry.id);
    if (index < 0) {
      throw new StatusUpdateServiceError('notFound');
    }
    this.entries[index] = entry;
  }

  async delete(id: string, target: StatusTarget): Promise<void> {
    await mockDelay(160);
    const entry = this.entries.find(
      (item) => item.id === id && statusTargetEquals(item.target, target),
    );
    if (!entry) {
      throw new StatusUpdateServiceError('notFound');
    }
    if (entry.source !== 'MANUAL') {
      throw new StatusUpdateServiceError('aiUpdateIsReadOnly');
    }
    this.entries = this.entries.filter((item) => item.id !== id);
  }
}

export const mockStatusUpdateService = new MockStatusUpdateServiceImpl();

export const listStatusUpdates = mockStatusUpdateService.list.bind(mockStatusUpdateService);
export const createStatusUpdate = mockStatusUpdateService.create.bind(mockStatusUpdateService);
export const updateStatusUpdate = mockStatusUpdateService.update.bind(mockStatusUpdateService);
export const deleteStatusUpdate = mockStatusUpdateService.delete.bind(mockStatusUpdateService);
