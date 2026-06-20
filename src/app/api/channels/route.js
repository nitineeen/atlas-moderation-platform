import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { registerHeartbeat, getActiveCounts } from '@/lib/sessions';

const MIN_SWITCH_VOTES = 10;
const VIEWER_SWITCH_PERCENT = 0.60;

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const channelIdStr = searchParams.get('channel_id');
    const viewerId = searchParams.get('viewer_id');

    if (!channelIdStr) {
      return NextResponse.json({ success: false, error: 'Channel ID is required' }, { status: 400 });
    }

    const channelId = parseInt(channelIdStr, 10);
    if (isNaN(channelId)) {
      return NextResponse.json({ success: false, error: 'Invalid Channel ID' }, { status: 400 });
    }

    // Refresh presence
    if (viewerId) {
      registerHeartbeat(viewerId, 'viewer', channelId);
    }

    const state = db.transaction(() => {
      // 1. Get channel metadata
      let chan = db.prepare('SELECT * FROM channels WHERE id = ?').get(channelId);
      if (!chan) {
        throw new Error('Channel not found');
      }

      const activeCounts = getActiveCounts(channelId);
      const currentLiveViewers = activeCounts.viewers;

      let active = null;
      let viewerUpvotes = 0;
      let viewerDownvotes = 0;

      // 2. If channel has active submission, load votes and evaluate switch rules
      if (chan.active_submission_id) {
        active = db.prepare('SELECT * FROM submissions WHERE id = ?').get(chan.active_submission_id);
        
        if (active) {
          // Count only viewer votes (prefixed with 'viewer_')
          viewerUpvotes = db.prepare('SELECT COUNT(*) as count FROM votes WHERE submission_id = ? AND vote_type = \'upvote\' AND user_id LIKE \'viewer_%\'').get(active.id).count;
          viewerDownvotes = db.prepare('SELECT COUNT(*) as count FROM votes WHERE submission_id = ? AND vote_type = \'downvote\' AND user_id LIKE \'viewer_%\'').get(active.id).count;

          // Switch check
          const snapshot = chan.viewer_snapshot || 1;
          const switchNeeded = viewerDownvotes >= MIN_SWITCH_VOTES && viewerDownvotes >= Math.floor(snapshot * VIEWER_SWITCH_PERCENT);

          if (switchNeeded) {
            // Deactivate
            db.prepare('UPDATE submissions SET is_active = 0 WHERE id = ?').run(active.id);
            db.prepare('UPDATE channels SET active_submission_id = NULL, viewer_snapshot = NULL WHERE id = ?').run(channelId);
            active = null;
            viewerUpvotes = 0;
            viewerDownvotes = 0;
          }
        }
      }

      // 3. Try loading next message if nothing is active
      if (!active) {
        let nextMsg = db.prepare(`
          SELECT s.*, 
                 COALESCE(SUM(CASE WHEN v.vote_type = 'upvote' THEN 1 ELSE 0 END), 0) AS upvotes
          FROM submissions s
          LEFT JOIN votes v ON s.id = v.submission_id
          WHERE s.channel_id = ? AND s.status = 'APPROVED' AND s.displayed = 0
          GROUP BY s.id
          ORDER BY upvotes DESC, s.created_at ASC
          LIMIT 1
        `).get(channelId);
        
        // Recycle older approved if no new ones exist
        if (!nextMsg) {
          nextMsg = db.prepare(`
            SELECT s.*, 
                   COALESCE(SUM(CASE WHEN v.vote_type = 'upvote' THEN 1 ELSE 0 END), 0) AS upvotes
            FROM submissions s
            LEFT JOIN votes v ON s.id = v.submission_id
            WHERE s.channel_id = ? AND s.status = 'APPROVED'
            GROUP BY s.id
            ORDER BY s.displayed ASC, upvotes DESC, s.created_at ASC
            LIMIT 1
          `).get(channelId);
        }

        if (nextMsg) {
          // Clean out old viewer votes for this submission to start fresh
          db.prepare('DELETE FROM votes WHERE submission_id = ? AND user_id LIKE \'viewer_%\'').run(nextMsg.id);

          // Mark active and displayed
          db.prepare('UPDATE submissions SET is_active = 1, displayed = 1 WHERE id = ?').run(nextMsg.id);
          
          // Freeze viewer snapshot count (minimum 1)
          const snapshotCount = Math.max(1, currentLiveViewers);
          db.prepare('UPDATE channels SET active_submission_id = ?, viewer_snapshot = ? WHERE id = ?')
            .run(nextMsg.id, snapshotCount, channelId);

          active = { ...nextMsg, is_active: 1, displayed: 1 };
          chan.viewer_snapshot = snapshotCount;
        }
      }

      // 4. Get upcoming queue
      const upcoming = db.prepare("SELECT * FROM submissions WHERE channel_id = ? AND status = 'APPROVED' AND is_active = 0 ORDER BY created_at ASC LIMIT 10").all(channelId);

      return {
        active,
        upcoming,
        viewerUpvotes,
        viewerDownvotes,
        viewerSnapshot: chan.viewer_snapshot || 0,
        activeViewers: currentLiveViewers
      };
    })();

    return NextResponse.json({ success: true, ...state });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
