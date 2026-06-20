import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { getActiveCounts } from '@/lib/sessions';

// Get submissions filtered by status or channel
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') || 'PENDING_MODERATION';
    const channelId = searchParams.get('channel_id');

    let query = `
      SELECT s.*, 
             CAST(s.moderator_snapshot * 0.6 AS INT) + 1 AS required_approvals,
             CAST(s.moderator_snapshot * 0.6 AS INT) + 1 AS required_rejections,
             COALESCE(SUM(CASE WHEN v.vote_type = 'upvote' THEN 1 ELSE 0 END), 0) AS upvotes,
             COALESCE(SUM(CASE WHEN v.vote_type = 'downvote' THEN 1 ELSE 0 END), 0) AS downvotes
      FROM submissions s
      LEFT JOIN votes v ON s.id = v.submission_id
      WHERE s.status = ?
    `;
    const params = [status];

    if (channelId) {
      query += ' AND s.channel_id = ?';
      params.push(channelId);
    }

    query += ' GROUP BY s.id ORDER BY s.created_at DESC';

    const submissions = db.prepare(query).all(...params);
    return NextResponse.json({ success: true, submissions });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// Create a new submission
export async function POST(request) {
  try {
    const { content, channelId } = await request.json();

    if (!content || !content.trim()) {
      return NextResponse.json({ success: false, error: 'Content cannot be empty' }, { status: 400 });
    }

    const channelNum = parseInt(channelId, 10);
    if (isNaN(channelNum)) {
      return NextResponse.json({ success: false, error: 'Invalid channel ID' }, { status: 400 });
    }

    // Prevent duplication
    const duplicate = db.prepare("SELECT id FROM submissions WHERE TRIM(content) = ? AND status IN ('PENDING_MODERATION', 'APPROVED') LIMIT 1").get(content.trim());
    if (duplicate) {
      return NextResponse.json({ success: false, error: 'Duplicate error: This message or link is already active or in the moderation queue.' }, { status: 400 });
    }

    // Get active moderator count
    const counts = getActiveCounts();
    const activeModerators = counts.moderators;

    let status = 'PENDING_MODERATION';
    let autoApproved = 0;
    let moderatorSnapshot = null;

    if (activeModerators >= 3) {
      status = 'PENDING_MODERATION';
      moderatorSnapshot = activeModerators;
    } else {
      status = 'APPROVED';
      autoApproved = 1;
    }

    // Insert submission
    const stmt = db.prepare(`
      INSERT INTO submissions (
        content, channel_id, status, auto_approved, 
        moderator_snapshot
      ) VALUES (?, ?, ?, ?, ?)
    `);
    
    const result = stmt.run(
      content, channelNum, status, autoApproved,
      moderatorSnapshot
    );

    // If approved (bypassed), assign immediately to vacant channel
    if (status === 'APPROVED') {
      const channelObj = db.prepare('SELECT active_submission_id FROM channels WHERE id = ?').get(channelNum);
      if (channelObj && !channelObj.active_submission_id) {
        db.prepare('UPDATE submissions SET is_active = 1, displayed = 1 WHERE id = ?').run(result.lastInsertRowid);
        db.prepare('UPDATE channels SET active_submission_id = ?, viewer_snapshot = 1 WHERE id = ?').run(result.lastInsertRowid, channelNum);
      }
    }

    const submission = db.prepare(`
      SELECT s.*, 
             CAST(s.moderator_snapshot * 0.6 AS INT) + 1 AS required_approvals,
             CAST(s.moderator_snapshot * 0.6 AS INT) + 1 AS required_rejections,
             0 AS upvotes, 
             0 AS downvotes 
      FROM submissions s 
      WHERE s.id = ?
    `).get(result.lastInsertRowid);

    return NextResponse.json({
      success: true,
      submission
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
