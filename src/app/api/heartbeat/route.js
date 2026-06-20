import { NextResponse } from 'next/server';
import { registerHeartbeat, getActiveCounts } from '@/lib/sessions';

export async function POST(request) {
  try {
    const { userId, role, channelId } = await request.json();

    if (!userId || !role) {
      return NextResponse.json({ success: false, error: 'User ID and Role are required' }, { status: 400 });
    }

    registerHeartbeat(userId, role, channelId);
    const counts = getActiveCounts(channelId);

    return NextResponse.json({
      success: true,
      activeModerators: counts.moderators,
      activeViewers: counts.viewers
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
