import { withTransaction } from "../db/pool.js";
import { broadcastMessage, getMatchFor, insertMessage } from "../modules/matches/matches.service.js";
import { purgeExpiredRefreshTokens } from "../modules/auth/auth.service.js";
import { logger } from "../logger.js";
import type { JobData } from "./queue.js";

const AUTO_REPLIES = [
  "Haha, tell me more! 🐶",
  "That's pawsome.",
  "Wanna meet at the dog park?",
  "You're barking up the right tree.",
  "My tail is wagging so hard right now.",
  "Treats on me next time. 🦴",
];

export async function handleJob(data: JobData): Promise<void> {
  switch (data.kind) {
    case "demo-reply": {
      const result = await withTransaction(async (tx) => {
        const match = await getMatchFor(tx, data.matchId, data.demoDogId);
        if (!match) return null; // unmatched in the meantime
        const body = AUTO_REPLIES[data.inReplyTo % AUTO_REPLIES.length]!;
        return { ...(await insertMessage(tx, data.matchId, data.demoDogId, body)), match };
      });
      if (result) await broadcastMessage(result.message, [result.match.dog_a, result.match.dog_b]);
      return;
    }
    case "purge-refresh-tokens": {
      const n = await purgeExpiredRefreshTokens();
      logger.info({ purged: n }, "purged expired refresh tokens");
      return;
    }
  }
}
