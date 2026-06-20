import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { registerHeartbeat } from '@/lib/sessions';

const COOLDOWN_MS = 2000; // 2 seconds

export async function POST(request) {
  try {
    const { submissionId, channelId, viewerId, voteType } = await request.json(); // voteType: 'upvote' or 'downvote'

    if (!submissionId || !channelId || !viewerId || !['upvote', 'downvote'].includes(voteType)) {
      return NextResponse.json({ success: false, error: 'Missing or invalid parameters' }, { status: 400 });
    }

    // Refresh presence
    registerHeartbeat(viewerId, 'viewer', channelId);

    const castVote = db.transaction(() => {
      // Check cooldown
      const lastVote = db.prepare('SELECT voted_at FROM votes WHERE user_id = ? ORDER BY voted_at DESC LIMIT 1').get(viewerId);
      if (lastVote && (Date.now() - lastVote.voted_at < COOLDOWN_MS)) {
        throw new Error('Rate limit: Please wait 2 seconds between votes.');
      }

      // Upsert into unified votes table
      const existing = db.prepare('SELECT vote_type FROM votes WHERE user_id = ? AND submission_id = ?').get(viewerId, submissionId);
      const now = Date.now();

      if (existing) {
        if (existing.vote_type === voteType) {
          db.prepare('DELETE FROM votes WHERE user_id = ? AND submission_id = ?').run(viewerId, submissionId);
        } else {
          db.prepare('UPDATE votes SET vote_type = ?, voted_at = ? WHERE user_id = ? AND submission_id = ?')
            .run(voteType, now, viewerId, submissionId);
        }
      } else {
        db.prepare('INSERT INTO votes (submission_id, user_id, vote_type, voted_at) VALUES (?, ?, ?, ?)')
          .run(submissionId, viewerId, voteType, now);
      }

      // Count tallies for viewer votes (prefixed with 'viewer_')
      const upvotes = db.prepare('SELECT COUNT(*) as count FROM votes WHERE submission_id = ? AND vote_type = \'upvote\' AND user_id LIKE \'viewer_%\'').get(submissionId).count;
      const downvotes = db.prepare('SELECT COUNT(*) as count FROM votes WHERE submission_id = ? AND vote_type = \'downvote\' AND user_id LIKE \'viewer_%\'').get(submissionId).count;

      return { upvotes, downvotes };
    });

    const result = castVote();
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}
