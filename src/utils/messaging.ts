export type ReceiptStatus = 'sent' | 'delivered' | 'read';

export interface DirectChatMeta {
  dmId: string;
  participantA: string;
  participantB: string;
  participants: [string, string];
}

export function getDirectChatMeta(uid1: string, uid2: string): DirectChatMeta {
  const clean1 = uid1.trim();
  const clean2 = uid2.trim();
  if (!clean1 || !clean2 || clean1 === clean2) {
    throw new Error('Direct chat requires two distinct user IDs.');
  }
  const [participantA, participantB] = [clean1, clean2].sort();
  return {
    dmId: `dm_${participantA}_${participantB}`,
    participantA,
    participantB,
    participants: [participantA, participantB],
  };
}

export function getParticipantRole(
  uid: string,
  participantA: string,
  participantB: string
): 'A' | 'B' | null {
  if (uid === participantA) return 'A';
  if (uid === participantB) return 'B';
  return null;
}

export function canAdvanceReceiptStatus(
  currentStatus: ReceiptStatus | undefined,
  nextStatus: ReceiptStatus,
  senderUid: string,
  actorUid: string
): boolean {
  if (!senderUid || !actorUid || senderUid === actorUid) {
    return false;
  }
  if (currentStatus === 'read') {
    return false;
  }
  if (nextStatus === 'delivered') {
    return currentStatus === undefined || currentStatus === 'sent';
  }
  if (nextStatus === 'read') {
    return currentStatus === undefined || currentStatus === 'sent' || currentStatus === 'delivered';
  }
  return false;
}

export function computeSendUnreadCounts(
  senderRole: 'A' | 'B',
  currentUnreadA: number,
  currentUnreadB: number
): { unreadA: number; unreadB: number } {
  const safeA = Math.max(0, Math.min(9999, Math.floor(currentUnreadA || 0)));
  const safeB = Math.max(0, Math.min(9999, Math.floor(currentUnreadB || 0)));
  if (senderRole === 'A') {
    return {
      unreadA: 0,
      unreadB: Math.min(9999, safeB + 1),
    };
  }
  return {
    unreadA: Math.min(9999, safeA + 1),
    unreadB: 0,
  };
}

export function formatMessageDateDivider(timestampMs: number, nowMs: number = Date.now()): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) {
    return 'Today';
  }
  const msgDate = new Date(timestampMs);
  const nowDate = new Date(nowMs);

  const startOfMsg = new Date(msgDate.getFullYear(), msgDate.getMonth(), msgDate.getDate()).getTime();
  const startOfToday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfMsg) / 86_400_000);

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';

  return msgDate.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: msgDate.getFullYear() === nowDate.getFullYear() ? undefined : 'numeric',
  });
}

export function sortMessagesChronologically<T extends { createdAtMs: number; id: string }>(
  messages: T[]
): T[] {
  return [...messages].sort((a, b) => {
    if (a.createdAtMs !== b.createdAtMs) return a.createdAtMs - b.createdAtMs;
    return a.id.localeCompare(b.id);
  });
}
