import { mockDelay, newId } from './delay.js';
import type { NotificationDraft, NotificationScope, SentNotificationRecord } from './types.js';
import { notificationScopeEquals } from './types.js';

export class NotifyServiceError extends Error {
  constructor(public readonly code: 'emptyMessage') {
    super('Enter a subject and message before sending.');
    this.name = 'NotifyServiceError';
  }
}

class MockNotifyServiceImpl {
  private records: SentNotificationRecord[] = [];

  async sentNotifications(scope: NotificationScope): Promise<SentNotificationRecord[]> {
    await mockDelay(140);
    return this.records
      .filter((record) => notificationScopeEquals(record.scope, scope))
      .sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime());
  }

  async send(
    draft: NotificationDraft,
    scope: NotificationScope,
    senderName: string,
  ): Promise<void> {
    await mockDelay(300);
    const subject = draft.subject.trim();
    const message = draft.message.trim();
    if (!subject || !message) {
      throw new NotifyServiceError('emptyMessage');
    }

    this.records.push({
      id: newId(),
      scope,
      subject,
      message,
      to: draft.to,
      cc: draft.cc,
      sentAt: new Date(),
      senderName,
    });
  }
}

export const mockNotifyService = new MockNotifyServiceImpl();

export const sentNotifications = mockNotifyService.sentNotifications.bind(mockNotifyService);
export const sendNotification = mockNotifyService.send.bind(mockNotifyService);
