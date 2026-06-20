import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { registerHeartbeat } from '@/lib/sessions';

const COOLDOWN_MS = 2000; // 2 seconds

export async function POST(request) {
  try {
    const { submissionId, moderatorId, voteValue } = await request.json(); // voteValue: 'approve' or 'reject'

    if (!submissionId || !moderatorId || !['approve', 'reject'].includes(voteValue)) {
      return NextResponse.json({ success: false, error: 'Missing or invalid parameters' }, { status: 400 });
    }

    // Refresh presence
    registerHeartbeat(moderatorId, 'moderator');

    const executeVote = db.transaction(() => {
      const sub = db.prepare('SELECT * FROM submissions WHERE id = ?').get(submissionId);
      if (!sub) {
        throw new Error('Submission not found');
      }

      if (['APPROVED', 'REJECTED'].includes(sub.status)) {
        throw new Error('Voting is closed and locked for this submission');
      }

      if (sub.status !== 'PENDING_MODERATION') {
        throw new Error(`Submission is not in pending moderation state (current status: ${sub.status})`);
      }

      // Cooldown validation
      const lastVote = db.prepare('SELECT voted_at FROM votes WHERE user_id = ? ORDER BY voted_at DESC LIMIT 1').get(moderatorId);
      if (lastVote && (Date.now() - lastVote.voted_at < COOLDOWN_MS)) {
        throw new Error('Rate limit: Please wait 2 seconds between votes.');
      }

      const voteType = voteValue === 'approve' ? 'upvote' : 'downvote';

      // Upsert into unified votes table
      const existing = db.prepare('SELECT vote_type FROM votes WHERE user_id = ? AND submission_id = ?').get(moderatorId, submissionId);
      const now = Date.now();

      if (existing) {
        if (existing.vote_type === voteType) {
          db.prepare('DELETE FROM votes WHERE user_id = ? AND submission_id = ?').run(moderatorId, submissionId);
        } else {
          db.prepare('UPDATE votes SET vote_type = ?, voted_at = ? WHERE user_id = ? AND submission_id = ?')
            .run(voteType, now, moderatorId, submissionId);
        }
      } else {
        db.prepare('INSERT INTO votes (submission_id, user_id, vote_type, voted_at) VALUES (?, ?, ?, ?)')
          .run(submissionId, moderatorId, voteType, now);
      }

      // Count tallies from database
      const upvotes = db.prepare('SELECT COUNT(*) as count FROM votes WHERE submission_id = ? AND vote_type = \'upvote\'').get(submissionId).count;
      const downvotes = db.prepare('SELECT COUNT(*) as count FROM votes WHERE submission_id = ? AND vote_type = \'downvote\'').get(submissionId).count;

      // Update status using dynamic supermajority threshold derived from frozen snapshot count
      const requiredApprovals = Math.floor((sub.moderator_snapshot || 0) * 0.6) + 1;
      const requiredRejections = Math.floor((sub.moderator_snapshot || 0) * 0.6) + 1;

      let finalStatus = 'PENDING_MODERATION';
      if (upvotes >= requiredApprovals) {
        finalStatus = 'APPROVED';
      } else if (downvotes >= requiredRejections) {
        finalStatus = 'REJECTED';
      }

      if (finalStatus === 'APPROVED') {
        db.prepare('UPDATE submissions SET status = ? WHERE id = ?').run(finalStatus, submissionId);
        // Adjust vacant channel
        const channelObj = db.prepare('SELECT active_submission_id FROM channels WHERE id = ?').get(sub.channel_id);
        if (channelObj && !channelObj.active_submission_id) {
          db.prepare('UPDATE submissions SET is_active = 1, displayed = 1 WHERE id = ?').run(submissionId);
          db.prepare('UPDATE channels SET active_submission_id = ?, viewer_snapshot = 1 WHERE id = ?').run(submissionId, sub.channel_id);
        }
      } else if (finalStatus === 'REJECTED') {
        db.prepare('UPDATE submissions SET status = ? WHERE id = ?').run(finalStatus, submissionId);
      }

      return { upvotes, downvotes, status: finalStatus };
    });

    const result = executeVote();
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}
